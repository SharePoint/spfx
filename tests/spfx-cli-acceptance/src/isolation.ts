// Copyright (c) Microsoft Corporation. All rights reserved. Licensed under the MIT license.
// See LICENSE in the project root for license information.

import * as path from 'node:path';
/* eslint-disable dot-notation -- ProcessEnv index access is required by the shared strict tsconfig. */
import { randomUUID } from 'node:crypto';

import { FileSystem, PosixModeBits } from '@rushstack/node-core-library';
import { REGISTRY } from '@microsoft/spfx-test-contracts';

export interface IIsolation {
  root: string;
  neutral: string;
  tools: string;
  environment: NodeJS.ProcessEnv;
  cleanupAsync(): Promise<void>;
}
const TRANSPORT_VARIABLES: readonly string[] = [
  'HTTP_PROXY',
  'HTTPS_PROXY',
  'NO_PROXY',
  'http_proxy',
  'https_proxy',
  'no_proxy',
  'NODE_EXTRA_CA_CERTS',
  'SSL_CERT_FILE',
  'SSL_CERT_DIR',
  'SystemRoot',
  'SYSTEMROOT',
  'WINDIR',
  'COMSPEC',
  'PATHEXT'
];

export function isolatedEnvironment(
  root: string,
  nodeExecutable: string,
  parent: NodeJS.ProcessEnv
): NodeJS.ProcessEnv {
  const environment: NodeJS.ProcessEnv = {};
  for (const key of TRANSPORT_VARIABLES) if (parent[key]) environment[key] = parent[key];
  const home: string = `${root}/home`;
  const system: string = parent['SystemRoot'] || 'C:/Windows';
  const tools: string = `${root}/tools/node_modules/.bin`;
  // Use only the selected runtime, owned tool shims and OS utilities; never the caller's PATH.
  environment['PATH'] = [
    tools,
    path.dirname(nodeExecutable),
    ...(process.platform === 'win32'
      ? [`${system}/System32`, system]
      : ['/usr/bin', '/bin', '/usr/sbin', '/sbin'])
  ].join(path.delimiter);
  Object.assign(environment, {
    HOME: home,
    USERPROFILE: home,
    APPDATA: `${home}/appdata`,
    LOCALAPPDATA: `${home}/localappdata`,
    XDG_CONFIG_HOME: `${home}/config`,
    XDG_CACHE_HOME: `${root}/cache`,
    XDG_DATA_HOME: `${home}/data`,
    TMPDIR: `${root}/scratch`,
    TMP: `${root}/scratch`,
    TEMP: `${root}/scratch`,
    YARN_CACHE_FOLDER: `${root}/cache/yarn`,
    YARN_GLOBAL_FOLDER: `${root}/global/yarn`,
    YARN_IGNORE_PATH: '1',
    YARN_REGISTRY: REGISTRY,
    SPFX_ISOLATED_NODE: nodeExecutable,
    PNPM_HOME: `${root}/global/pnpm`,
    COREPACK_ENABLE_AUTO_PIN: '0',
    CI: 'true',
    NO_COLOR: '1'
  });
  environment['npm_config_registry'] = REGISTRY;
  environment['npm_config_userconfig'] = `${root}/npmrc`;
  environment['npm_config_globalconfig'] = `${root}/global-npmrc`;
  environment['npm_config_cache'] = `${root}/cache/npm`;
  environment['npm_config_prefix'] = `${root}/global`;
  return environment;
}

export async function configureIsolatedYarnAsync(root: string, cli: string): Promise<void> {
  const launcher: string = `${root}/tools/yarn-isolated.cjs`;
  const rc: string = `${root}/home/.yarnrc`;
  // Yarn's lifecycle proxies reuse argv[1], so nested Yarn invocations retain this launcher too.
  await FileSystem.writeFileAsync(
    launcher,
    `const args = process.argv.slice(2);
if (args.includes('--default-rc') || args.includes('--use-yarnrc')) throw new Error('Isolated Yarn configuration overrides are forbidden');
process.argv.splice(2, 0, '--no-default-rc', '--use-yarnrc', ${JSON.stringify(rc)});
process.env.YARN_IGNORE_PATH = '1';
require(${JSON.stringify(cli)});
`,
    { ensureFolderExists: true }
  );
  for (const name of ['yarn', 'yarnpkg']) {
    const shim: string = `${root}/tools/node_modules/.bin/${name}`;
    await FileSystem.deleteFileAsync(shim);
    const quote = (value: string): string => `'${value.replace(/'/g, `'\\''`)}'`;
    await FileSystem.writeFileAsync(
      shim,
      `#!/bin/sh\nexec ${quote(process.execPath)} ${quote(launcher)} "$@"\n`,
      { ensureFolderExists: true }
    );
    if (process.platform !== 'win32')
      await FileSystem.changePosixModeBitsAsync(
        shim,
        PosixModeBits.AllRead + PosixModeBits.UserWrite + PosixModeBits.AllExecute
      );
    await FileSystem.writeFileAsync(
      `${shim}.cmd`,
      '@echo off\r\n"%SPFX_ISOLATED_NODE%" "%~dp0..\\..\\yarn-isolated.cjs" %*\r\n'
    );
    await FileSystem.deleteFileAsync(`${shim}.ps1`);
  }
}

export async function assertNeutralRootAsync(folder: string): Promise<void> {
  let existing: string = path.resolve(folder);
  const suffix: string[] = [];
  while (!(await FileSystem.existsAsync(existing))) {
    suffix.unshift(path.basename(existing));
    const parent: string = path.dirname(existing);
    if (parent === existing) throw new Error('No accessible filesystem ancestor for consumer root');
    existing = parent;
  }
  let current: string = path.resolve(await FileSystem.getRealPathAsync(existing), ...suffix);
  while (true) {
    for (const marker of ['node_modules', '.git', 'rush.json', 'pnpm-workspace.yaml', 'package.json']) {
      if (await FileSystem.existsAsync(`${current}/${marker}`)) {
        throw new Error(
          `Consumer root is inside a repository/workspace or dependency tree: ${current}/${marker}`
        );
      }
    }
    const parent: string = path.dirname(current);
    if (parent === current) break;
    current = parent;
  }
}

export async function allocateIsolationAsync(
  base: string,
  nodeExecutable: string = process.execPath
): Promise<IIsolation> {
  await assertNeutralRootAsync(base);
  await FileSystem.ensureFolderAsync(base);
  const root: string = path.resolve(await FileSystem.getRealPathAsync(base), `run-${randomUUID()}`);
  const token: string = randomUUID();
  await FileSystem.ensureFolderAsync(root);
  await FileSystem.writeFileAsync(`${root}/.owner`, token);
  for (const folder of ['home', 'scratch', 'neutral', 'tools'])
    await FileSystem.ensureFolderAsync(`${root}/${folder}`);
  await FileSystem.writeFileAsync(`${root}/npmrc`, `registry=${REGISTRY}\naudit=false\nfund=false\n`);
  await FileSystem.writeFileAsync(`${root}/global-npmrc`, '');
  await FileSystem.writeFileAsync(`${root}/home/.yarnrc`, `registry "${REGISTRY}"\n`);
  return {
    root,
    neutral: `${root}/neutral`,
    tools: `${root}/tools`,
    environment: isolatedEnvironment(root, nodeExecutable, process.env),
    async cleanupAsync(): Promise<void> {
      if ((await FileSystem.readFileAsync(`${root}/.owner`)) !== token)
        throw new Error('Refusing cleanup of unowned directory');
      await FileSystem.deleteFolderAsync(root);
    }
  };
}
