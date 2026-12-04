// Copyright (c) Microsoft Corporation. All rights reserved. Licensed under the MIT license.
// See LICENSE in the project root for license information.

import { spawn, type ChildProcess } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { FileSystem, Executable } from '@rushstack/node-core-library';
import { runProcessAsync, waitForOwnedProcessAsync, terminateTreeAsync } from '../processes';
import { windowsJobInvocation } from '../windowsJob';

describe('Owned process completion', () => {
  const root: string = `${__dirname}/../../temp/owned-process-${randomUUID()}`;
  const script: string = `const {spawn} = require('node:child_process');
const fs = require('node:fs');
const child = spawn(process.execPath, ['-e', "const fs=require('node:fs'); fs.appendFileSync('heartbeat','x'); setInterval(()=>fs.appendFileSync('heartbeat','x'),30)"], {stdio:'inherit'});
fs.writeFileSync('grandchild.pid', String(child.pid));
child.unref();
process.exit(0);`;
  beforeAll(async () => {
    await FileSystem.ensureFolderAsync(root);
  });
  afterAll(async () => {
    await FileSystem.deleteFolderAsync(root);
  });
  it('terminates descendants and inherited pipes after the immediate parent has already exited', async () => {
    const cwd: string = `${root}/orphan`;
    await FileSystem.ensureFolderAsync(cwd);
    await expect(
      runProcessAsync(process.execPath, ['-e', script], {
        cwd,
        environment: process.env,
        timeoutMs: process.platform === 'win32' ? 15000 : 4000
      })
    ).rejects.toThrow('timed out');
    const before: string = await FileSystem.readFileAsync(`${cwd}/heartbeat`);
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(await FileSystem.readFileAsync(`${cwd}/heartbeat`)).toBe(before);
  }, 30000);
  it('does not silently accept a failed Windows owner termination', async () => {
    const child = { pid: 12345, kill: jest.fn(() => false) } as unknown as ChildProcess;
    await expect(terminateTreeAsync(child, 'win32')).rejects.toThrow('Failed to terminate Windows job owner');
  });
  it('executes the Windows bootstrap with exact arguments, exit status and no internal environment leakage', async () => {
    const invocation = windowsJobInvocation(
      process.execPath,
      [
        '-e',
        'console.log(JSON.stringify({argument:process.argv[1],internal:!!process.env.SPFX_OWNED_JOB,temp:process.env.TEMP}));process.exitCode=23',
        'space argument'
      ],
      {
        ...process.env,
        TEMP: `${root}/consumer-temp`,
        TMP: `${root}/consumer-temp`,
        TMPDIR: `${root}/consumer-temp`
      },
      30000,
      root
    );
    // eslint-disable-next-line dot-notation -- ProcessEnv requires index access in the shared strict tsconfig.
    const spec = JSON.parse(invocation.environment['SPFX_OWNED_JOB']!);
    const child: ChildProcess = Executable.spawn(process.execPath, spec.arguments, {
      currentWorkingDirectory: root,
      environment: invocation.environment,
      stdio: ['ignore', 'pipe', 'pipe']
    });
    await expect(
      waitForOwnedProcessAsync(
        'bootstrap',
        child,
        { cwd: root, environment: invocation.environment, timeoutMs: 30000 },
        async () => {
          if (!child.kill('SIGKILL')) throw new Error('Bootstrap termination failed');
        }
      )
    ).rejects.toMatchObject({
      result: {
        exitCode: 23,
        stdout:
          JSON.stringify({ argument: 'space argument', internal: false, temp: `${root}/consumer-temp` }) +
          '\n'
      }
    });
  }, 40000);
  (process.platform === 'win32' ? it.skip : it).each(['reject', 'never-settles'])(
    'bounds inherited-pipe waiting when the termination operation %s',
    async (mode) => {
      const cwd: string = `${root}/${mode}`;
      await FileSystem.ensureFolderAsync(cwd);
      const child: ChildProcess = spawn(process.execPath, ['-e', script], {
        cwd,
        env: process.env,
        detached: true,
        stdio: ['ignore', 'pipe', 'pipe']
      });
      await new Promise<void>((resolve, reject) => {
        child.once('error', reject);
        child.once('exit', () => resolve());
      });
      try {
        const started: number = Date.now();
        await expect(
          waitForOwnedProcessAsync(
            'fixture',
            child,
            { cwd, environment: process.env, timeoutMs: 100 },
            async () => {
              if (mode === 'reject') throw new Error('injected termination exit 128');
              await new Promise<void>(() => undefined);
            },
            100
          )
        ).rejects.toThrow(mode === 'reject' ? 'exit 128' : 'cleanup failed');
        expect(Date.now() - started).toBeLessThan(3000);
        process.kill(Number(await FileSystem.readFileAsync(`${cwd}/grandchild.pid`)), 0);
      } finally {
        process.kill(-child.pid!, 'SIGKILL');
        child.stdout?.destroy();
        child.stderr?.destroy();
      }
    },
    15000
  );
});
