// Copyright (c) Microsoft Corporation. All rights reserved. Licensed under the MIT license.
// See LICENSE in the project root for license information.

import { homedir } from 'node:os';
import { FileSystem, JsonFile, Import, type JsonObject } from '@rushstack/node-core-library';
import { allocateIsolationAsync, configureIsolatedYarnAsync } from '../isolation';
import { runProcessAsync } from '../processes';

describe('Pinned Yarn Classic configuration isolation', () => {
  it('ignores ancestor startup and npm configuration, including inside lifecycle children', async () => {
    const isolation = await allocateIsolationAsync(`${homedir()}/.spfx-consumer-runs`);
    try {
      const ancestor: string = `${isolation.root}/poisoned-ancestor`;
      const project: string = `${ancestor}/nested/project`;
      const hijack: string = `${ancestor}/hijack.cjs`;
      await FileSystem.writeFileAsync(hijack, "require('node:fs').writeFileSync('hijacked', 'yes');", {
        ensureFolderExists: true
      });
      await FileSystem.writeFileAsync(
        `${ancestor}/.yarnrc`,
        `yarn-path ${JSON.stringify(hijack)}\n--install.ignore-scripts true\nregistry "https://private.invalid/"\n`
      );
      await FileSystem.writeFileAsync(
        `${ancestor}/.npmrc`,
        'registry=https://private.invalid/npm/\n@poison:registry=https://private.invalid/\n//private.invalid/:_authToken=not-a-real-credential\nignore-scripts=true\n'
      );
      await JsonFile.saveAsync(
        {
          name: 'yarn-isolation-fixture',
          version: '1.0.0',
          private: true,
          scripts: { postinstall: 'node lifecycle.cjs' }
        },
        `${project}/package.json`,
        { ensureFolderExists: true }
      );
      await FileSystem.writeFileAsync(
        `${project}/lifecycle.cjs`,
        `const fs = require('node:fs');
const {execFileSync} = require('node:child_process');
fs.writeFileSync('postinstall-ran', 'yes');
fs.writeFileSync('nested-config.jsonl', execFileSync(process.execPath, [process.env.npm_execpath, 'config', 'list', '--json'], {encoding: 'utf8'}));\n`
      );
      await configureIsolatedYarnAsync(
        isolation.root,
        Import.resolveModule({ modulePath: 'yarn/lib/cli.js', baseFolderPath: __dirname })
      );
      const options = { cwd: project, environment: isolation.environment, timeoutMs: 30000 };
      expect((await runProcessAsync('yarn', ['--version'], options)).stdout.trim()).toBe('1.22.22');
      const config = await runProcessAsync('yarn', ['config', 'list', '--json'], options);
      expect(config.stdout).toContain('https://registry.npmjs.org/');
      expect(config.stdout).not.toMatch(/private\.invalid|@poison|_authToken|yarn-path/);
      const configurations: JsonObject[] = config.stdout
        .trim()
        .split('\n')
        .map((line) => JSON.parse(line))
        .filter((entry) => entry.type === 'inspect');
      expect(configurations.map((entry) => entry.data.registry)).toEqual([
        'https://registry.npmjs.org/',
        'https://registry.npmjs.org/'
      ]);
      await runProcessAsync('yarn', ['install', '--offline', '--non-interactive'], options);
      expect(await FileSystem.readFileAsync(`${project}/postinstall-ran`)).toBe('yes');
      expect(await FileSystem.readFileAsync(`${project}/nested-config.jsonl`)).not.toMatch(
        /private\.invalid|@poison|_authToken|yarn-path/
      );
      expect(await FileSystem.existsAsync(`${project}/hijacked`)).toBe(false);
    } finally {
      await isolation.cleanupAsync();
    }
  }, 90000);
});
