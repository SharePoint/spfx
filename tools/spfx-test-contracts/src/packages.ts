// Copyright (c) Microsoft Corporation. All rights reserved. Licensed under the MIT license.
// See LICENSE in the project root for license information.

import { createHash } from 'node:crypto';

import { Parser } from 'tar';

import { FileSystem, JsonFile, type IPackageJson } from '@rushstack/node-core-library';

export interface IArchive {
  file: string;
  name: string;
  version: string;
  sha256: string;
}
export async function digestFileAsync(file: string): Promise<string> {
  return createHash('sha256')
    .update(await FileSystem.readFileToBufferAsync(file))
    .digest('hex');
}

export async function inspectPackagesAsync(folder: string): Promise<IArchive[]> {
  const files: string[] = (await FileSystem.readFolderItemsAsync(folder))
    .filter((f) => f.isFile() && f.name.endsWith('.tgz'))
    .map((f) => f.name)
    .sort();
  if (files.length !== 2) throw new Error('Expected exactly two archives (CLI and API), no stale archives');
  const archives: IArchive[] = [];
  for (const file of files) {
    let metadata: string = '';
    let total: number = 0;
    let entries: number = 0;
    const names: Set<string> = new Set();
    const archivePath: string = `${folder}/${file}`;
    if ((await FileSystem.getStatisticsAsync(archivePath)).size > 100 * 1024 * 1024)
      throw new Error('Archive too large');
    const buffer: Buffer = await FileSystem.readFileToBufferAsync(archivePath);
    await new Promise<void>((resolve, reject) => {
      const parser: Parser = new Parser({
        strict: true,
        onReadEntry: (entry) => {
          entries++;
          total += entry.size;
          if (entries > 10000 || total > 100 * 1024 * 1024 || entry.size > 20 * 1024 * 1024) {
            parser.abort(new Error('Archive exceeds metadata inspection limits'));
            return;
          }
          if (
            !entry.path.startsWith('package/') ||
            entry.path.split('/').includes('..') ||
            !['File', 'Directory'].includes(entry.type) ||
            names.has(entry.path)
          ) {
            parser.abort(new Error(`Unsafe or duplicate archive entry: ${entry.path}`));
            return;
          }
          names.add(entry.path);
          if (entry.path === 'package/package.json') {
            if (entry.size > 1024 * 1024) {
              parser.abort(new Error('Package metadata too large'));
              return;
            }
            entry.on('data', (data: Buffer) => {
              metadata += data.toString('utf8');
            });
          }
          entry.resume();
        }
      });
      parser.on('error', reject);
      parser.on('end', resolve);
      parser.end(buffer);
    });
    const pkg: IPackageJson = JsonFile.parseString(metadata);
    if (!['@microsoft/spfx-cli', '@microsoft/spfx-template-api'].includes(pkg.name) || !pkg.version) {
      throw new Error(`Unexpected package in ${file}`);
    }
    if (archives.some((a) => a.name === pkg.name)) throw new Error(`Duplicate package: ${pkg.name}`);
    for (const dependencies of [
      pkg.dependencies,
      pkg.devDependencies,
      pkg.peerDependencies,
      pkg.optionalDependencies
    ]) {
      for (const version of Object.values(dependencies || {})) {
        if (version.startsWith('workspace:') || version.startsWith('file:') || version.startsWith('link:')) {
          throw new Error(`Unresolved local dependency in ${pkg.name}`);
        }
      }
    }
    const required: string[] = ['package.json', 'README.md', 'LICENSE'];
    if (pkg.name === '@microsoft/spfx-template-api') {
      const declarations: string = pkg.types || pkg.typings || 'lib/index.d.ts';
      if (pkg.main !== 'lib/index.js' || declarations !== 'lib/index.d.ts')
        throw new Error(`Invalid API runtime/type entry in ${pkg.name}`);
      required.push(pkg.main, declarations);
    }
    if (pkg.name === '@microsoft/spfx-cli') {
      const bin: unknown = pkg.bin;
      if (!bin || typeof bin !== 'object' || !('spfx' in bin) || typeof bin.spfx !== 'string')
        throw new Error('Missing spfx executable');
      required.push(bin.spfx.replace(/^\.\//, ''));
    }
    for (const requiredFile of required) {
      if (!names.has(`package/${requiredFile}`)) throw new Error(`Missing ${requiredFile} in ${pkg.name}`);
    }
    archives.push({
      file,
      name: pkg.name,
      version: pkg.version,
      sha256: createHash('sha256').update(buffer).digest('hex')
    });
  }
  if (archives[0]?.version !== archives[1]?.version) throw new Error('CLI/API lockstep version mismatch');
  return archives;
}

export function assertArchivesEqual(expected: readonly IArchive[], actual: readonly IArchive[]): void {
  if (expected.length !== 2 || actual.length !== 2) throw new Error('Archive set mismatch');
  for (const archive of actual) {
    if (
      !expected.some(
        (e) =>
          e.file === archive.file &&
          e.name === archive.name &&
          e.version === archive.version &&
          e.sha256 === archive.sha256
      )
    )
      throw new Error(`Archive mismatch: ${archive.file}`);
  }
}
