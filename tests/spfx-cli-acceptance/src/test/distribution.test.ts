// Copyright (c) Microsoft Corporation. All rights reserved. Licensed under the MIT license.
// See LICENSE in the project root for license information.

import { randomUUID } from 'node:crypto';
import { FileSystem, JsonFile } from '@rushstack/node-core-library';
import { checkResolutionAsync } from '../distribution';
import { runProcessAsync, type IProcessResult } from '../processes';

// Account for cold PowerShell/Add-Type startup around multiple bounded commands.
if (process.platform === 'win32') jest.setTimeout(90000);

describe('Installed API boundary', () => {
  const root: string = `${__dirname}/../../temp/resolution-${randomUUID()}`;
  afterAll(async () => {
    await FileSystem.deleteFolderAsync(root);
  });
  async function fixture(folder: string, name: string): Promise<void> {
    await JsonFile.saveAsync({ name, version: '1.0.0', main: 'index.js' }, `${folder}/package.json`, {
      ensureFolderExists: true
    });
    await FileSystem.writeFileAsync(`${folder}/index.js`, 'module.exports = {};');
  }
  it('fails a real nested registry-copy resolution instead of accepting a same-version substitute', async () => {
    const cli: string = `${root}/node_modules/@microsoft/spfx-cli`;
    await fixture(cli, '@microsoft/spfx-cli');
    await JsonFile.saveAsync(
      { name: '@microsoft/spfx-cli', version: '1.0.0', main: 'absent.js' },
      `${cli}/package.json`
    );
    await fixture(`${root}/node_modules/@microsoft/spfx-template-api`, '@microsoft/spfx-template-api');
    const run = async (
      command: string,
      args: string[],
      cwd: string,
      timeoutMs: number
    ): Promise<IProcessResult> =>
      runProcessAsync(command, args, { cwd, timeoutMs, environment: process.env });
    await expect(checkResolutionAsync(root, run)).resolves.toBeUndefined();
    await fixture(`${cli}/node_modules/@microsoft/spfx-template-api`, '@microsoft/spfx-template-api');
    await expect(checkResolutionAsync(root, run)).rejects.toThrow('escaped the exact consumer');
  });
});
