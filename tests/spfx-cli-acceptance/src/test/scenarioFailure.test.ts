// Copyright (c) Microsoft Corporation. All rights reserved. Licensed under the MIT license.
// See LICENSE in the project root for license information.

jest.mock('../processes', () => ({ ...jest.requireActual('../processes'), runProcessAsync: jest.fn() }));
jest.mock('../isolation', () => ({
  ...jest.requireActual('../isolation'),
  allocateIsolationAsync: jest.fn()
}));
jest.mock('@microsoft/spfx-test-contracts', () => ({
  ...jest.requireActual('@microsoft/spfx-test-contracts'),
  inspectPackagesAsync: jest.fn()
}));

import { randomUUID } from 'node:crypto';
import { FileSystem, JsonFile } from '@rushstack/node-core-library';
import { createScenarios, inspectPackagesAsync, SDK_VERSION } from '@microsoft/spfx-test-contracts';
import { runScenarioAsync } from '../runScenarios';
import { runProcessAsync } from '../processes';
import { allocateIsolationAsync } from '../isolation';

describe('Failure propagation and cleanup', () => {
  const root: string = `${__dirname}/../../temp/scenario-${randomUUID()}`;
  beforeEach(() => jest.clearAllMocks());
  afterAll(async () => {
    await FileSystem.deleteFolderAsync(root);
  });
  it('reports setup failure, blocks all remaining selected stages and still cleans the owned root', async () => {
    const cleanupAsync = jest.fn(async () => {});
    jest.mocked(allocateIsolationAsync).mockResolvedValue({
      root,
      neutral: root,
      tools: root,
      environment: {},
      cleanupAsync
    });
    jest
      .mocked(runProcessAsync)
      .mockRejectedValue(new Error('controlled public registry failure token=secret'));
    const scenario = createScenarios(
      'source',
      process.platform as 'linux' | 'win32' | 'darwin',
      Number(process.versions.node.split('.')[0])
    )[0]!;
    for (const folder of ['apps/spfx-cli', 'api/spfx-template-api'])
      await JsonFile.saveAsync({ version: '0.1.0' }, `${root}/${folder}/package.json`, {
        ensureFolderExists: true
      });
    for (const template of scenario.templates)
      await JsonFile.saveAsync({ spfxVersion: SDK_VERSION }, `${root}/templates/${template}/template.json`, {
        ensureFolderExists: true
      });
    const report = await runScenarioAsync(scenario, {
      repo: root,
      consumerRoot: root,
      output: root,
      sourceSha: 'a'.repeat(40),
      sourceDirty: false,
      dryRun: false
    });
    expect(report.stages[0]?.status).toBe('fail');
    expect(report.stages[0]?.error).toContain('controlled public registry failure');
    expect(report.stages.slice(1, -1).every((s) => s.status === 'blocked')).toBe(true);
    expect(report.stages.at(-1)?.name).toBe('cleanup');
    expect(cleanupAsync).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(report)).not.toContain('secret');
  });
  it.each(['webpart-minimal', 'webpart-react'])(
    'rejects a stale archive pair before provisioning %s and reports only its authored stages',
    async (templateName) => {
      for (const folder of ['apps/spfx-cli', 'api/spfx-template-api'])
        await JsonFile.saveAsync({ version: '0.1.0' }, `${root}/${folder}/package.json`, {
          ensureFolderExists: true
        });
      const inspection = jest.mocked(inspectPackagesAsync).mockResolvedValue(
        ['@microsoft/spfx-cli', '@microsoft/spfx-template-api'].map((name, i) => ({
          name,
          version: '0.0.0-stale',
          file: `${i}.tgz`,
          sha256: 'a'.repeat(64)
        }))
      );
      try {
        const scenario = createScenarios(
          'distribution',
          process.platform as 'linux' | 'win32' | 'darwin',
          Number(process.versions.node.split('.')[0])
        ).find((row) => row.name === templateName && row.manager === 'npm')!;
        const report = await runScenarioAsync(scenario, {
          repo: root,
          consumerRoot: root,
          output: root,
          sourceSha: 'a'.repeat(40),
          sourceDirty: false,
          dryRun: false,
          packagesPath: root
        });
        expect(report.stages[0]?.error).toContain('do not match candidate source');
        expect(report.stages.map((stage) => stage.name)).toEqual(scenario.stages);
        expect(allocateIsolationAsync).not.toHaveBeenCalled();
        expect(runProcessAsync).not.toHaveBeenCalled();
      } finally {
        inspection.mockReset();
      }
    }
  );
});
