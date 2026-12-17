// Copyright (c) Microsoft Corporation. All rights reserved. Licensed under the MIT license.
// See LICENSE in the project root for license information.

import type { ChildProcess } from 'node:child_process';

jest.mock('../../utilities/PackageTgzUtilities');

import {
  Async,
  Executable,
  FileSystem,
  type FolderItem,
  type IWaitForExitResult
} from '@rushstack/node-core-library';
import { StringBufferTerminalProvider, Terminal } from '@rushstack/terminal';
import { CommandLineParser } from '@rushstack/ts-command-line';

import { VerifyNpmTagAction } from '../actions/VerifyNpmTagAction';
import { readPackageInfoFromTgzAsync } from '../../utilities/PackageTgzUtilities';

function registryExitResult(stdout: string, stderr: string, exitCode: number): IWaitForExitResult<string> {
  return { stdout, stderr, exitCode, signal: null };
}

describe(VerifyNpmTagAction.name, () => {
  let parser: CommandLineParser;
  let terminalProvider: StringBufferTerminalProvider;

  beforeEach(() => {
    terminalProvider = new StringBufferTerminalProvider(true);
    parser = new CommandLineParser({ toolFilename: 'test', toolDescription: 'test' });
    parser.addAction(new VerifyNpmTagAction(new Terminal(terminalProvider)));
    jest
      .spyOn(FileSystem, 'readFolderItemsAsync')
      .mockResolvedValue([{ name: 'package.tgz', isFile: () => true } as FolderItem]);
    jest.mocked(readPackageInfoFromTgzAsync).mockResolvedValue({
      name: '@microsoft/test',
      version: '1.2.3'
    });
    jest.spyOn(Executable, 'spawn').mockReturnValue({} as ChildProcess);
    jest.spyOn(Async, 'sleepAsync').mockResolvedValue();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  async function executeAsync(): Promise<void> {
    await parser.executeWithoutErrorHandlingAsync([
      'verify-npm-tag',
      '--packages-path',
      '/packages',
      '--npm-tag',
      'latest'
    ]);
  }

  it('reports HTTP failures after exhausting retries', async () => {
    const waitForExit = jest
      .spyOn(Executable, 'waitForExitAsync')
      .mockResolvedValue(
        registryExitResult(
          '{"code":"MethodNotAllowedError","message":"GET is not allowed"}\n',
          'curl: (22) The requested URL returned error: 405\n',
          22
        )
      );

    await expect(executeAsync()).rejects.toThrow('One or more packages failed npm tag verification.');
    expect(waitForExit).toHaveBeenCalledTimes(11);
    expect(terminalProvider.getErrorOutput()).toMatchInlineSnapshot(
      `"[red]Failed to verify npm tag for @microsoft/test@latest: Error: Registry request to https://registry.npmjs.org/@microsoft/test/latest exited with code 22: curl: (22) The requested URL returned error: 405[n]{\\"code\\":\\"MethodNotAllowedError\\",\\"message\\":\\"GET is not allowed\\"}[default][n]"`
    );
  });

  it('retries a failed query and accepts a matching version', async () => {
    const waitForExit = jest
      .spyOn(Executable, 'waitForExitAsync')
      .mockResolvedValueOnce(registryExitResult('', 'curl: (56) Connection reset by peer', 56))
      .mockResolvedValueOnce(registryExitResult('{"name":"@microsoft/test","version":"1.2.3"}', '', 0));

    await expect(executeAsync()).resolves.toBeUndefined();
    expect(waitForExit).toHaveBeenCalledTimes(2);
    expect(Executable.spawn).toHaveBeenCalledWith(
      'curl',
      expect.arrayContaining(['--url', 'https://registry.npmjs.org/@microsoft/test/latest'])
    );
    expect(terminalProvider.getErrorOutput()).toBe('');
  });

  it('still rejects a mismatched tag version', async () => {
    const waitForExit = jest
      .spyOn(Executable, 'waitForExitAsync')
      .mockResolvedValue(registryExitResult('{"name":"@microsoft/test","version":"1.2.2"}', '', 0));

    await expect(executeAsync()).rejects.toThrow('One or more packages failed npm tag verification.');
    expect(waitForExit).toHaveBeenCalledTimes(11);
    expect(jest.mocked(Async.sleepAsync).mock.calls).toEqual(Array.from({ length: 10 }, () => [30000]));
    expect(terminalProvider.getErrorOutput()).toMatchInlineSnapshot(
      `"[red]Failed to verify npm tag for @microsoft/test@latest: Error: Version mismatch for @microsoft/test: expected 1.2.3 at tag \\"latest\\", found \\"1.2.2\\".[default][n]"`
    );
  });

  it('accepts a tag that catches up after five minutes of retry delays', async () => {
    let attempts: number = 0;
    jest.spyOn(Executable, 'waitForExitAsync').mockImplementation(async () => {
      attempts++;
      const version: string = attempts === 11 ? '1.2.3' : '1.2.2';
      return registryExitResult(`{"name":"@microsoft/test","version":"${version}"}`, '', 0);
    });

    await expect(executeAsync()).resolves.toBeUndefined();
    expect(attempts).toBe(11);
    expect(jest.mocked(Async.sleepAsync).mock.calls).toEqual(Array.from({ length: 10 }, () => [30000]));
    expect(terminalProvider.getErrorOutput()).toBe('');
  });

  it.each([
    'null',
    '{"name":"@microsoft/other","version":"1.2.3"}',
    '{"name":"@microsoft/test"}',
    '{"name":"@microsoft/test","version":123}'
  ])('rejects invalid registry metadata: %s', async (metadata: string) => {
    jest.spyOn(Executable, 'waitForExitAsync').mockResolvedValue(registryExitResult(metadata, '', 0));

    await expect(executeAsync()).rejects.toThrow('One or more packages failed npm tag verification.');
    expect(terminalProvider.getErrorOutput()).toContain('Invalid package metadata');
  });
});
