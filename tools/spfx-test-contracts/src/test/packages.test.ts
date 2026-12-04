// Copyright (c) Microsoft Corporation. All rights reserved. Licensed under the MIT license.
// See LICENSE in the project root for license information.

import { randomUUID } from 'node:crypto';
import { FileSystem, JsonFile } from '@rushstack/node-core-library';
import { c } from 'tar';
import { inspectPackagesAsync, assertArchivesEqual } from '../packages';

describe(inspectPackagesAsync.name, () => {
  const root: string = `${__dirname}/../../temp/archives-${randomUUID()}`;
  beforeAll(async () => {
    await FileSystem.ensureFolderAsync(root);
  });
  afterAll(async () => {
    await FileSystem.deleteFolderAsync(root);
  });
  async function pack(name: string, version: string, file: string, missing?: string): Promise<void> {
    const staging: string = `${root}/${file}-source`;
    await FileSystem.deleteFolderAsync(staging);
    const cli: boolean = name === '@microsoft/spfx-cli';
    // The real CLI's legacy main is absent; its public contract is the executable, not an import.
    const main: string = 'lib/index.js';
    const entries: string[] = [
      'README.md',
      'LICENSE',
      ...(cli ? ['lib/start.js', 'bin/spfx'] : [main, 'lib/index.d.ts'])
    ];
    for (const entry of entries.filter((candidate) => candidate !== missing)) {
      await FileSystem.writeFileAsync(`${staging}/package/${entry}`, 'fixture', { ensureFolderExists: true });
    }
    await JsonFile.saveAsync(
      { name, version, main, bin: { spfx: './bin/spfx' } },
      `${staging}/package/package.json`
    );
    await c({ cwd: staging, file: `${root}/${file}.tgz`, gzip: true }, ['package']);
  }
  it('identifies contents rather than filenames and rejects missing, stale, mismatched and corrupt archives', async () => {
    await pack('@microsoft/spfx-cli', '1.0.0', 'unrelated-a');
    await expect(inspectPackagesAsync(root)).rejects.toThrow('exactly two');
    await pack('@microsoft/spfx-template-api', '1.0.0', 'unrelated-b');
    const original = await inspectPackagesAsync(root);
    expect(original.map((a) => a.name)).toEqual(['@microsoft/spfx-cli', '@microsoft/spfx-template-api']);
    await pack('@microsoft/spfx-template-api', '2.0.0', 'unrelated-b');
    await expect(inspectPackagesAsync(root)).rejects.toThrow('lockstep');
    await pack('@microsoft/spfx-template-api', '1.0.0', 'unrelated-b');
    const changed = await inspectPackagesAsync(root);
    expect(() =>
      assertArchivesEqual(
        original.map((a) => ({ ...a, sha256: 'bad' })),
        changed
      )
    ).toThrow('mismatch');
    await FileSystem.writeFileAsync(`${root}/unrelated-b.tgz`, 'not a tarball');
    await expect(inspectPackagesAsync(root)).rejects.toThrow();
  });
  it('requires API declarations and CLI bin without inventing CLI library declarations or a valid CLI main', async () => {
    await pack('@microsoft/spfx-cli', '1.0.0', 'unrelated-a');
    await pack('@microsoft/spfx-template-api', '1.0.0', 'unrelated-b', 'lib/index.d.ts');
    await expect(inspectPackagesAsync(root)).rejects.toThrow('Missing lib/index.d.ts');
    await pack('@microsoft/spfx-template-api', '1.0.0', 'unrelated-b');
    await expect(inspectPackagesAsync(root)).resolves.toHaveLength(2);
    await pack('@microsoft/spfx-cli', '1.0.0', 'unrelated-a', 'bin/spfx');
    await expect(inspectPackagesAsync(root)).rejects.toThrow('Missing bin/spfx');
  });
});
