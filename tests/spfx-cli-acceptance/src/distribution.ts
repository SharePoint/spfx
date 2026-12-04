// Copyright (c) Microsoft Corporation. All rights reserved. Licensed under the MIT license.
// See LICENSE in the project root for license information.

import * as path from 'node:path';

import { FileSystem, JsonFile, type JsonObject } from '@rushstack/node-core-library';
import { requireContract, type IArchive } from '@microsoft/spfx-test-contracts';

import type { IIsolation } from './isolation';
import type { IProcessResult } from './processes';

export interface IInvocation {
  command: string;
  args: string[];
}
export type IRun = (
  command: string,
  args: string[],
  cwd: string,
  timeoutMs: number
) => Promise<IProcessResult>;
export async function installConsumerAsync(
  packagesPath: string,
  isolation: IIsolation,
  archives: IArchive[],
  run: IRun
): Promise<string> {
  const consumer: string = `${isolation.root}/consumer`;
  await JsonFile.saveAsync(
    {
      name: 'exact-artifact-consumer',
      private: true,
      version: '1.0.0',
      dependencies: Object.fromEntries(
        archives.map((a) => [a.name, `file:${path.resolve(packagesPath, a.file)}`])
      )
    },
    `${consumer}/package.json`,
    { ensureFolderExists: true }
  );
  await run('npm', ['install'], consumer, 12 * 60 * 1000);
  return consumer;
}
export async function checkResolutionAsync(consumer: string, run: IRun): Promise<void> {
  const script: string = `${consumer}/resolution.mjs`;
  await FileSystem.writeFileAsync(
    script,
    `
import { createRequire } from 'node:module';
import { realpathSync } from 'node:fs';
import { dirname, sep } from 'node:path';
const resolve = createRequire(import.meta.url);
const cli = resolve.resolve('@microsoft/spfx-cli/package.json');
const api = resolve.resolve('@microsoft/spfx-template-api');
const fromCli = createRequire(cli).resolve('@microsoft/spfx-template-api');
const root = realpathSync('./node_modules') + sep;
if (realpathSync(api) !== realpathSync(fromCli) || !realpathSync(cli).startsWith(root) || !realpathSync(api).startsWith(root)) {
  throw new Error('CLI API resolution escaped the exact consumer archive installation');
}
console.log('Exact CLI/API consumer resolution verified');
`
  );
  await run(process.execPath, [script], consumer, 120000);
}
export async function exerciseApiAsync(consumer: string, templates: string, run: IRun): Promise<void> {
  const script: string = `${consumer}/api-consumer.mjs`;
  await FileSystem.writeFileAsync(
    script,
    `
import { SPFxTemplate, SPFxTemplateWriter, buildBuiltInContext } from '@microsoft/spfx-template-api';
const template = await SPFxTemplate.fromFolderAsync(process.argv[2]);
const context = buildBuiltInContext({ componentName: 'Consumer Example', libraryName: 'api-consumer', spfxVersion: template.spfxVersion });
const output = await template.renderAsync(context);
await new SPFxTemplateWriter().writeAsync(output, process.argv[3]);
`
  );
  await run(
    process.execPath,
    [script, `${templates}/webpart-minimal`, `${consumer}/api-output`],
    consumer,
    120000
  );
  const pkg: JsonObject = await JsonFile.loadAsync(`${consumer}/api-output/package.json`);
  requireContract(
    pkg.name === 'api-consumer' && !Object.keys(pkg.scripts).some((s) => s.startsWith('_phase:')),
    'Installed API failed normal-mode render/write'
  );
}
