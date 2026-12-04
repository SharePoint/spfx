// Copyright (c) Microsoft Corporation. All rights reserved. Licensed under the MIT license.
// See LICENSE in the project root for license information.

import { DOMParser, type Document, type Element } from '@xmldom/xmldom';
import AdmZip from 'adm-zip';

import { FileSystem, JsonFile, type JsonObject, type FolderItem } from '@rushstack/node-core-library';
import { requireContract, ownedPath, type IScaffoldIdentity } from '@microsoft/spfx-test-contracts';

export async function assertArtifactsAsync(root: string, identity: IScaffoldIdentity): Promise<void> {
  for (const component of identity.components) {
    requireContract(
      await FileSystem.existsAsync(ownedPath(root, component.entrypoint)),
      `Missing built entrypoint: ${component.entrypoint}`
    );
    const deployFiles: FolderItem[] = await FileSystem.readFolderItemsAsync(`${root}/dist`);
    requireContract(
      deployFiles.some(
        (f) => f.isFile() && f.name.startsWith(component.bundle + '_') && f.name.endsWith('.js')
      ),
      `Missing production bundle: ${component.bundle}`
    );
    const manifestFile: FolderItem | undefined = deployFiles.find(
      (f) => f.name.toLowerCase().startsWith(component.id.toLowerCase()) && f.name.endsWith('.manifest.json')
    );
    requireContract(manifestFile, `Missing emitted manifest: ${component.id}`);
    const manifest: JsonObject = await JsonFile.loadAsync(`${root}/dist/${manifestFile.name}`);
    requireContract(
      manifest.id === component.id && manifest.loaderConfig?.scriptResources,
      'Emitted manifest identity/resources mismatch'
    );
  }
  requireContract(
    (await FileSystem.getStatisticsAsync(identity.packagePath)).size <= 100 * 1024 * 1024,
    'Oversized compressed .sppkg'
  );
  const buffer: Buffer = await FileSystem.readFileToBufferAsync(identity.packagePath);
  requireContract(buffer.length > 0, 'Empty .sppkg');
  const zip: AdmZip = new AdmZip(buffer);
  const entries: AdmZip.IZipEntry[] = zip.getEntries();
  requireContract(entries.length > 0 && entries.length < 10000, 'Invalid package parts');
  let total: number = 0;
  for (const entry of entries) {
    total += entry.header.size;
    requireContract(
      total < 100 * 1024 * 1024 && !entry.entryName.split('/').includes('..'),
      'Invalid/oversized package'
    );
  }
  requireContract(zip.getEntry('[Content_Types].xml'), 'Missing OPC content types');
  requireContract(zip.getEntry('_rels/.rels'), 'Missing OPC root relationships');
  const solutionXml: AdmZip.IZipEntry | undefined = entries.find((e) =>
    /(?:^|\/)AppManifest\.xml$/i.test(e.entryName)
  );
  requireContract(solutionXml, 'Missing SharePoint AppManifest.xml');
  function parseXml(text: string): Document {
    requireContract(!/<!DOCTYPE|<!ENTITY/i.test(text), 'DTD/entity not allowed in package XML');
    return new DOMParser({
      onError: (level, message) => {
        throw new Error(`Package XML ${level}: ${message}`);
      }
    }).parseFromString(text, 'application/xml');
  }
  const app: Element | undefined = parseXml(solutionXml.getData().toString('utf8')).getElementsByTagNameNS(
    'http://schemas.microsoft.com/sharepoint/2012/app/manifest',
    'App'
  )[0];
  requireContract(
    app &&
      app.getAttribute('ProductID')?.replace(/[{}]/g, '').toLowerCase() === identity.solutionId.toLowerCase(),
    'App solution identity mismatch'
  );
  const features: Set<string> = new Set();
  const packagedComponents: Map<string, JsonObject> = new Map();
  for (const entry of entries) {
    if (/\.xml$/i.test(entry.entryName)) {
      const document: Document = parseXml(entry.getData().toString('utf8'));
      for (const feature of Array.from(
        document.getElementsByTagNameNS('http://schemas.microsoft.com/sharepoint/', 'Feature')
      )) {
        features.add((feature.getAttribute('Id') || '').replace(/[{}]/g, '').toLowerCase());
      }
      for (const component of Array.from(
        document.getElementsByTagNameNS('http://schemas.microsoft.com/sharepoint/', 'ClientSideComponent')
      )) {
        const manifest: JsonObject = JsonFile.parseString(component.getAttribute('ComponentManifest') || '');
        requireContract(
          manifest.id === component.getAttribute('Id') && !packagedComponents.has(manifest.id),
          'Invalid/duplicate packaged component'
        );
        packagedComponents.set(manifest.id, manifest);
      }
    }
  }
  for (const id of identity.featureIds)
    requireContract(features.has(id.toLowerCase()), `Missing package feature: ${id}`);
  for (const component of identity.components) {
    const packaged: JsonObject | undefined = packagedComponents.get(component.id);
    requireContract(packaged, `Missing packaged component: ${component.id}`);
    const source: JsonObject = await JsonFile.loadAsync(ownedPath(root, component.manifest));
    requireContract(
      packaged.componentType === source.componentType && packaged.alias === source.alias,
      'Packaged category/alias mismatch'
    );
    for (const resource of Object.values<JsonObject>(packaged.loaderConfig?.scriptResources || {})) {
      if (resource.type === 'path') {
        requireContract(
          entries.some((entry) => entry.entryName === `ClientSideAssets/${resource.path}`),
          `Missing packaged script: ${resource.path}`
        );
        requireContract(
          zip
            .getEntry(`ClientSideAssets/${resource.path}`)!
            .getData()
            .equals(await FileSystem.readFileToBufferAsync(ownedPath(root, `dist/${resource.path}`))),
          `Packaged script differs from production output: ${resource.path}`
        );
      }
      if (resource.type === 'localizedPath')
        for (const asset of Object.values<string>(resource.paths || {})) {
          requireContract(
            entries.some((entry) => entry.entryName === `ClientSideAssets/${asset}`),
            `Missing packaged localized script: ${asset}`
          );
          requireContract(
            zip
              .getEntry(`ClientSideAssets/${asset}`)!
              .getData()
              .equals(await FileSystem.readFileToBufferAsync(ownedPath(root, `dist/${asset}`))),
            `Packaged localized script differs from production output: ${asset}`
          );
        }
    }
    requireContract(
      entries.some((e) => e.entryName.includes(component.bundle) && e.entryName.endsWith('.js')),
      `Missing packaged assets: ${component.bundle}`
    );
  }
}
