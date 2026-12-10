// Copyright (c) Microsoft Corporation. All rights reserved. Licensed under the MIT license.
// See LICENSE in the project root for license information.

import { randomUUID } from 'node:crypto';
import { FileSystem, JsonFile } from '@rushstack/node-core-library';
import AdmZip from 'adm-zip';
import type { IScaffoldIdentity } from '@microsoft/spfx-test-contracts';
import { assertArtifactsAsync } from '../assertArtifacts';
import { xmlEscape } from '../reporting';

describe(assertArtifactsAsync.name, () => {
  const root: string = `${__dirname}/../../temp/artifacts-${randomUUID()}`;
  const componentId: string = '11111111-1111-4111-8111-111111111111';
  const solutionId: string = '22222222-2222-4222-8222-222222222222';
  const featureId: string = '33333333-3333-4333-8333-333333333333';
  const identity: IScaffoldIdentity = {
    solutionId,
    featureIds: [featureId],
    packagePath: `${root}/package.sppkg`,
    components: [
      { id: componentId, bundle: 'sample', entrypoint: 'lib/sample.js', manifest: 'src/sample.manifest.json' }
    ]
  };
  const manifest = {
    id: componentId,
    alias: 'Sample',
    componentType: 'WebPart',
    loaderConfig: { scriptResources: { sample: { type: 'path', path: 'sample_123.js' } } }
  };
  beforeAll(async () => {
    await FileSystem.writeFileAsync(`${root}/lib/sample.js`, 'export {};', { ensureFolderExists: true });
    await FileSystem.writeFileAsync(`${root}/dist/sample_123.js`, 'bundle', { ensureFolderExists: true });
    await JsonFile.saveAsync(manifest, `${root}/dist/${componentId}.manifest.json`);
    await JsonFile.saveAsync(manifest, `${root}/src/sample.manifest.json`, { ensureFolderExists: true });
  });
  afterAll(async () => {
    await FileSystem.deleteFolderAsync(root);
  });
  async function zip(missingAsset: boolean = false, wrongNamespace: boolean = false): Promise<void> {
    const archive: AdmZip = new AdmZip();
    archive.addFile(
      '_rels/.rels',
      Buffer.from('<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"/>')
    );
    archive.addFile(
      '[Content_Types].xml',
      Buffer.from('<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>')
    );
    archive.addFile(
      'AppManifest.xml',
      Buffer.from(
        `<a:App xmlns:a="${wrongNamespace ? 'wrong' : 'http://schemas.microsoft.com/sharepoint/2012/app/manifest'}" ProductID="${solutionId}"/>`
      )
    );
    archive.addFile(
      'feature.xml',
      Buffer.from(`<s:Feature xmlns:s="http://schemas.microsoft.com/sharepoint/" Id="${featureId}"/>`)
    );
    archive.addFile(
      'components/component.xml',
      Buffer.from(
        `<s:Elements xmlns:s="http://schemas.microsoft.com/sharepoint/"><s:ClientSideComponent Id="${componentId}" ComponentManifest="${xmlEscape(JSON.stringify(manifest))}"/></s:Elements>`
      )
    );
    if (!missingAsset) archive.addFile('ClientSideAssets/sample_123.js', Buffer.from('bundle'));
    await FileSystem.writeFileAsync(identity.packagePath, archive.toBuffer());
  }
  it('reads real OPC XML namespaces and embedded component manifests, not fixed flat JSON entries', async () => {
    await zip();
    await expect(assertArtifactsAsync(root, identity)).resolves.toBeUndefined();
  });
  it('rejects missing assets, wrong namespaces and corrupt package archives', async () => {
    await zip(true);
    await expect(assertArtifactsAsync(root, identity)).rejects.toThrow('Missing packaged script');
    await zip(false, true);
    await expect(assertArtifactsAsync(root, identity)).rejects.toThrow('identity mismatch');
    await FileSystem.writeFileAsync(identity.packagePath, 'corrupt');
    await expect(assertArtifactsAsync(root, identity)).rejects.toThrow();
  });
  it('rejects packaged bytes that differ from the actual production build', async () => {
    await zip();
    const archive: AdmZip = new AdmZip(await FileSystem.readFileToBufferAsync(identity.packagePath));
    archive.updateFile('ClientSideAssets/sample_123.js', Buffer.from('tampered'));
    await FileSystem.writeFileAsync(identity.packagePath, archive.toBuffer());
    await expect(assertArtifactsAsync(root, identity)).rejects.toThrow('differs from production output');
  });
});
