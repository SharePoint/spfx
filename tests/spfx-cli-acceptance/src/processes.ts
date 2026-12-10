// Copyright (c) Microsoft Corporation. All rights reserved. Licensed under the MIT license.
// See LICENSE in the project root for license information.

import * as path from 'node:path';
import { spawn, type ChildProcess } from 'node:child_process';
import { randomUUID } from 'node:crypto';

import { Executable, FileSystem } from '@rushstack/node-core-library';

import { redact } from './reporting';
import { windowsJobInvocation } from './windowsJob';

export interface IProcessResult {
  stdout: string;
  stderr: string;
  exitCode: ChildProcess['exitCode'];
  signal: ChildProcess['signalCode'];
}
export interface IProcessOptions {
  cwd: string;
  environment: NodeJS.ProcessEnv;
  timeoutMs: number;
  signal?: AbortSignal;
}
export class ProcessFailure extends Error {
  public readonly result: IProcessResult;
  public constructor(message: string, result: IProcessResult) {
    super(message);
    this.result = result;
  }
}
export async function terminateTreeAsync(
  child: ChildProcess,
  platform: NodeJS.Platform = process.platform
): Promise<void> {
  if (!child.pid) return;
  if (platform === 'win32') {
    // This is the live job owner, not the potentially exited command's PID.
    if (!child.kill('SIGKILL')) throw new Error('Failed to terminate Windows job owner');
  } else {
    try {
      process.kill(-child.pid, 'SIGKILL');
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ESRCH') throw error;
    }
  }
}

export async function runProcessAsync(
  command: string,
  args: readonly string[],
  options: IProcessOptions
): Promise<IProcessResult> {
  if (options.timeoutMs <= 0 || options.signal?.aborted)
    throw new Error('Scenario deadline/cancellation reached');
  // The runtime's npm is required, not npm from a global JS tool directory.
  const actual: string =
    command === 'npm'
      ? `${path.dirname(process.execPath)}/npm${process.platform === 'win32' ? '.cmd' : ''}`
      : command;
  // Executable has no detached/process-group option. POSIX needs a new group so
  // timeout cleanup also kills grandchildren after their immediate parent exits.
  const scratch: string | undefined =
    process.platform === 'win32'
      ? path.resolve(__dirname, '../temp', `windows-job-${randomUUID()}`)
      : undefined;
  if (scratch) await FileSystem.ensureFolderAsync(scratch);
  let failure: unknown;
  let failed: boolean = false;
  let result: IProcessResult | undefined;
  let terminateAsync: (() => Promise<void>) | undefined;
  function recordCleanupFailure(error: unknown, context: string): void {
    failure = failed
      ? new AggregateError([failure, error], `${String(failure)}; ${context}: ${String(error)}`)
      : error;
    failed = true;
  }
  try {
    const owned: ReturnType<typeof windowsJobInvocation> | undefined =
      process.platform === 'win32'
        ? windowsJobInvocation(actual, args, options.environment, options.timeoutMs, scratch!)
        : undefined;
    const child: ChildProcess = owned
      ? Executable.spawn(owned.command, owned.args, {
          currentWorkingDirectory: options.cwd,
          environment: owned.environment,
          stdio: ['ignore', 'pipe', 'pipe']
        })
      : spawn(
          Executable.tryResolve(actual, {
            currentWorkingDirectory: options.cwd,
            environment: options.environment
          }) || actual,
          [...args],
          { cwd: options.cwd, env: options.environment, stdio: ['ignore', 'pipe', 'pipe'], detached: true }
        );
    let termination: Promise<void> | undefined;
    terminateAsync = () => (termination ??= terminateTreeAsync(child));
    result = await waitForOwnedProcessAsync(command, child, options, terminateAsync);
  } catch (error) {
    failed = true;
    failure = error;
  } finally {
    // Closed pipes do not imply that redirected descendants have exited.
    if (process.platform !== 'win32' && terminateAsync)
      try {
        await terminateAsync();
      } catch (error) {
        recordCleanupFailure(error, 'owned process-group cleanup failed');
      }
    if (scratch)
      try {
        await FileSystem.deleteFolderAsync(scratch);
      } catch (error) {
        recordCleanupFailure(error, 'owned compiler scratch cleanup failed');
      }
  }
  if (failed) throw failure;
  return result!;
}

export async function waitForOwnedProcessAsync(
  command: string,
  child: ChildProcess,
  options: IProcessOptions,
  terminateAsync: () => Promise<void>,
  cleanupGraceMs: number = 5000
): Promise<IProcessResult> {
  const limit: number = 2 * 1024 * 1024;
  let stdout: string = '';
  let stderr: string = '';
  child.stdout?.on('data', (data: Buffer) => {
    stdout = (stdout + data.toString('utf8')).slice(-limit);
  });
  child.stderr?.on('data', (data: Buffer) => {
    stderr = (stderr + data.toString('utf8')).slice(-limit);
  });
  let terminated: boolean = false;
  let terminationError: unknown;
  let termination: Promise<void> | undefined;
  let grace: NodeJS.Timeout | undefined;
  let rejectDeadline: (error: Error) => void = () => {};
  const deadline: Promise<never> = new Promise((resolve, reject) => {
    rejectDeadline = reject;
  });
  const snapshot = (): IProcessResult => ({
    stdout: redact(stdout),
    stderr: redact(stderr),
    exitCode: child.exitCode,
    signal: child.signalCode
  });
  function terminate(): void {
    if (terminated) return;
    terminated = true;
    grace = setTimeout(() => {
      child.stdout?.destroy();
      child.stderr?.destroy();
      child.unref();
      rejectDeadline(
        new ProcessFailure(
          `Process-tree cleanup failed: ${String(terminationError || 'owned process/pipes did not close within cleanup deadline')}`,
          snapshot()
        )
      );
    }, cleanupGraceMs);
    termination = Promise.resolve()
      .then(terminateAsync)
      .catch((error: unknown) => {
        terminationError = error;
      });
  }
  const timer: NodeJS.Timeout = setTimeout(terminate, options.timeoutMs);
  options.signal?.addEventListener('abort', terminate, { once: true });
  if (options.signal?.aborted) terminate();
  try {
    const closed: Promise<IProcessResult> = new Promise((resolve, reject) => {
      child.once('error', reject);
      // Join writes before redaction so credentials split across chunks are removed.
      child.once('close', (exitCode, signal) =>
        resolve({ stdout: redact(stdout), stderr: redact(stderr), exitCode, signal })
      );
    });
    const result: IProcessResult = await Promise.race([closed, deadline]);
    if (termination) await Promise.race([termination, deadline]);
    if (terminationError)
      throw new ProcessFailure(`Process-tree cleanup failed: ${String(terminationError)}`, result);
    if (terminated || result.exitCode !== 0 || result.signal) {
      throw new ProcessFailure(
        `${path.basename(command)} ${terminated ? 'timed out/cancelled' : `failed (${result.exitCode ?? result.signal})`}\n${result.stderr}\n${result.stdout}`,
        result
      );
    }
    return result;
  } finally {
    clearTimeout(timer);
    if (grace) clearTimeout(grace);
    options.signal?.removeEventListener('abort', terminate);
  }
}
