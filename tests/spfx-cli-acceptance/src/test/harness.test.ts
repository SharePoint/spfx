// Copyright (c) Microsoft Corporation. All rights reserved. Licensed under the MIT license.
// See LICENSE in the project root for license information.

import { randomUUID } from 'node:crypto';
import { homedir } from 'node:os';
/* eslint-disable dot-notation -- ProcessEnv index access is required by the shared strict tsconfig. */
import { FileSystem, PosixModeBits, JsonFile } from '@rushstack/node-core-library';
import { isolatedEnvironment, allocateIsolationAsync, assertNeutralRootAsync } from '../isolation';
import { runProcessAsync } from '../processes';
import { junit, redact } from '../reporting';
import { parseOptions, matrix } from '../cli';
import {
  campaignScenarios,
  MANAGER_VERSIONS,
  POLICY_DIGEST,
  REGISTRY,
  SCHEMA_VERSION,
  SDK_VERSION,
  type IScenarioReport,
  type ISuite
} from '@microsoft/spfx-test-contracts';

// Account for cold PowerShell/Add-Type startup around multiple bounded commands.
if (process.platform === 'win32') jest.setTimeout(90000);

describe('Harness boundaries', () => {
  const root: string = `${__dirname}/../../temp/unit-${randomUUID()}`;
  beforeAll(async () => {
    await FileSystem.ensureFolderAsync(root);
  });
  afterAll(async () => {
    await FileSystem.deleteFolderAsync(root);
  });
  it('does not inherit workspace tools, CI mode, loader hooks or parent-home manager configuration', async () => {
    const parent: NodeJS.ProcessEnv = {
      PATH: '/fake/repo/node_modules/.bin',
      HOME: `${root}/poisoned`,
      NODE_OPTIONS: '--require evil',
      NODE_PATH: '/repo/modules',
      SPFX_CI_MODE: '1',
      HTTPS_PROXY: 'https://proxy.invalid'
    };
    parent['npm_config_registry'] = 'https://token@private.invalid';
    const fakeBin: string = `${root}/fake-repo/node_modules/.bin`;
    const fakeHeft: string = `${fakeBin}/heft${process.platform === 'win32' ? '.cmd' : ''}`;
    await FileSystem.writeFileAsync(
      fakeHeft,
      process.platform === 'win32'
        ? '@echo off\r\necho FAKE_HEFT_EXECUTED\r\n'
        : '#!/bin/sh\necho FAKE_HEFT_EXECUTED\n',
      { ensureFolderExists: true }
    );
    if (process.platform !== 'win32')
      await FileSystem.changePosixModeBitsAsync(
        fakeHeft,
        PosixModeBits.AllRead + PosixModeBits.UserWrite + PosixModeBits.AllExecute
      );
    parent['PATH'] = fakeBin;
    await FileSystem.writeFileAsync(
      `${root}/poisoned/.npmrc`,
      'registry=https://private.invalid\n_authToken=secret\n',
      { ensureFolderExists: true }
    );
    await FileSystem.writeFileAsync(`${root}/poisoned/.yarnrc`, 'registry "https://private.invalid"\n');
    const env = isolatedEnvironment(`${root}/isolated`, process.execPath, parent);
    expect(env['PATH']).not.toContain('/fake/repo');
    expect(env['PATH']).not.toContain(fakeBin);
    expect(env['HOME']).not.toBe(parent['HOME']);
    for (const key of ['NODE_OPTIONS', 'NODE_PATH', 'SPFX_CI_MODE']) expect(env[key]).toBeUndefined();
    expect(env['HTTPS_PROXY']).toBe(parent['HTTPS_PROXY']);
    for (const folder of ['home', 'scratch'])
      await FileSystem.ensureFolderAsync(`${root}/isolated/${folder}`);
    for (const file of ['npmrc', 'global-npmrc'])
      await FileSystem.writeFileAsync(`${root}/isolated/${file}`, '');
    const result = await runProcessAsync('npm', ['config', 'get', 'registry'], {
      cwd: root,
      environment: env,
      timeoutMs: 30000
    });
    expect(result.stdout.trim()).toBe('https://registry.npmjs.org/');
    await expect(
      runProcessAsync('heft', ['--version'], { cwd: root, environment: env, timeoutMs: 30000 })
    ).rejects.toThrow();
  });
  it(
    'propagates failures and signals, bounds subprocesses and kills grandchildren',
    async () => {
      const options = { cwd: root, environment: process.env, timeoutMs: 30000 };
      await expect(runProcessAsync(process.execPath, ['-e', 'process.exit(17)'], options)).rejects.toThrow(
        '17'
      );
      if (process.platform !== 'win32') {
        await expect(
          runProcessAsync(process.execPath, ['-e', "process.kill(process.pid, 'SIGTERM')"], options)
        ).rejects.toThrow('SIGTERM');
      }
      const fixture: string = `${root}/tree.mjs`;
      await FileSystem.writeFileAsync(
        fixture,
        `
import { spawn } from 'node:child_process';
spawn(process.execPath, ['-e', "const fs = require('node:fs'); setInterval(() => fs.appendFileSync('heartbeat', 'x'), 50)"], { stdio: 'inherit' });
setInterval(() => {}, 1000);
`
      );
      await expect(
        runProcessAsync(process.execPath, [fixture], {
          ...options,
          timeoutMs: process.platform === 'win32' ? 15000 : 4000
        })
      ).rejects.toThrow('timed out');
      const before: string = await FileSystem.readFileAsync(`${root}/heartbeat`);
      await new Promise((resolve) => setTimeout(resolve, 200));
      expect(await FileSystem.readFileAsync(`${root}/heartbeat`)).toBe(before);
    },
    process.platform === 'win32' ? 45000 : 15000
  );
  it('rejects a workspace ancestor reached through a symlink or junction', async () => {
    const isolation = await allocateIsolationAsync(`${homedir()}/.spfx-consumer-runs`);
    try {
      await FileSystem.createSymbolicLinkJunctionAsync({
        linkTargetPath: root,
        newLinkPath: `${isolation.root}/workspace-link`
      });
      await expect(assertNeutralRootAsync(`${isolation.root}/workspace-link/new-consumer`)).rejects.toThrow(
        'workspace'
      );
    } finally {
      await isolation.cleanupAsync();
    }
  });
  it('redacts a credential even when a child splits it across writes', async () => {
    const result = await runProcessAsync(
      process.execPath,
      ['-e', 'process.stdout.write("token=super");setTimeout(()=>process.stdout.write("secret"),50)'],
      { cwd: root, environment: process.env, timeoutMs: 30000 }
    );
    expect(result.stdout).toBe('token=<redacted>');
  });
  it('fails a broken consumer runtime import instead of falling back to the installed repository API', async () => {
    expect(
      await FileSystem.existsAsync(
        `${__dirname}/../../node_modules/@microsoft/spfx-template-api/package.json`
      )
    ).toBe(true);
    const isolation = await allocateIsolationAsync(`${homedir()}/.spfx-consumer-runs`);
    try {
      const fixture: string = `${isolation.neutral}/broken-consumer.mjs`;
      await FileSystem.writeFileAsync(fixture, "import '@microsoft/spfx-template-api';\n");
      await expect(
        runProcessAsync(process.execPath, [fixture], {
          cwd: isolation.neutral,
          environment: isolation.environment,
          timeoutMs: 30000
        })
      ).rejects.toThrow("Cannot find package '@microsoft/spfx-template-api'");
    } finally {
      await isolation.cleanupAsync();
    }
  });
  it('rejects unknown flags and empty matrix and writes escaped, redacted failure reporting', () => {
    expect(() => parseOptions(['scaffolds', '--unknown'])).toThrow();
    expect(() => matrix([], 'github')).toThrow('Empty');
    expect(matrix(campaignScenarios('source', 'smoke'), 'github')).toMatchSnapshot();
    expect(junit([], 'a < b & token=secret')).toContain('a &lt; b &amp; token=&lt;redacted&gt;');
    expect(redact('https://user:pass@example.com/ npm_config__authToken=topsecret')).not.toContain(
      'topsecret'
    );
  });
  it('still writes JSON and JUnit when aggregate input is structurally malformed', async () => {
    const input: string = `${root}/malformed-input`;
    const output: string = `${root}/malformed-output`;
    await JsonFile.saveAsync({ scenario: { id: 'broken' } }, `${input}/report.json`, {
      ensureFolderExists: true
    });
    await expect(
      runProcessAsync(
        process.execPath,
        [
          `${__dirname}/../start.js`,
          'aggregate',
          '--mode',
          'source',
          '--suite',
          'full',
          '--packages-path',
          root,
          '--reports-path',
          input,
          '--source-sha',
          'a'.repeat(40),
          '--bundle-digest',
          'b'.repeat(64),
          '--output-folder',
          output
        ],
        { cwd: root, environment: process.env, timeoutMs: 30000 }
      )
    ).rejects.toThrow('Malformed scenario report');
    expect((await JsonFile.loadAsync(`${output}/summary.json`)).error).toContain('Malformed scenario report');
    expect(await FileSystem.readFileAsync(`${output}/junit.xml`)).toContain('Malformed scenario report');
  });
  it.each<{ reportsSuite: ISuite; options: string[] }>([
    { reportsSuite: 'smoke', options: [] },
    { reportsSuite: 'smoke', options: ['--suite', 'smoke'] },
    { reportsSuite: 'full', options: [] }
  ])(
    'requires the full source campaign when aggregating $reportsSuite reports with $options',
    async ({ reportsSuite, options }) => {
      const folder: string = `${root}/aggregate-${randomUUID()}`;
      const output: string = `${folder}/output`;
      const sourceSha: string = 'a'.repeat(40);
      const reports: IScenarioReport[] = campaignScenarios('source', reportsSuite).map((scenario) => ({
        schema: SCHEMA_VERSION,
        policyDigest: POLICY_DIGEST,
        registry: REGISTRY,
        scenario,
        sourceSha,
        sourceDirty: false,
        dryRun: false,
        archives: [],
        nodeVersion: `v${scenario.node}.14.0`,
        managerVersion: scenario.manager === 'npm' ? '10.15.1' : MANAGER_VERSIONS[scenario.manager],
        npmVersion: '10.15.1',
        packageVersions: { cli: '0.1.0', api: '0.1.0' },
        templateVersions: Object.fromEntries(scenario.templates.map((name) => [name, SDK_VERSION])),
        stages: scenario.stages.map((name) => ({ name, status: 'pass', durationMs: 1 }))
      }));
      for (const report of reports)
        await JsonFile.saveAsync(report, `${folder}/input/${report.scenario.id}/report.json`, {
          ensureFolderExists: true
        });
      const result = runProcessAsync(
        process.execPath,
        [
          `${__dirname}/../start.js`,
          'aggregate',
          '--mode',
          'source',
          '--reports-path',
          `${folder}/input`,
          '--source-sha',
          sourceSha,
          '--output-folder',
          output,
          ...options
        ],
        { cwd: root, environment: process.env, timeoutMs: 30000 }
      );
      if (reportsSuite === 'full') {
        await expect(result).resolves.toMatchObject({ exitCode: 0 });
        expect((await JsonFile.loadAsync(`${output}/campaign.json`)).reports).toEqual(
          expect.arrayContaining(reports)
        );
      } else {
        await expect(result).rejects.toThrow('Incomplete campaign');
        expect(await FileSystem.existsAsync(`${output}/campaign.json`)).toBe(false);
        expect((await JsonFile.loadAsync(`${output}/summary.json`)).error).toContain('Incomplete campaign');
      }
    }
  );
});
