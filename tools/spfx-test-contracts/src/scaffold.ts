// Copyright (c) Microsoft Corporation. All rights reserved. Licensed under the MIT license.
// See LICENSE in the project root for license information.

import * as path from 'node:path';

import { FileSystem, JsonFile, type JsonObject } from '@rushstack/node-core-library';

import { TEMPLATE_CASES, type ITemplateCase } from './templateCases';

export const SDK_VERSION: string = '1.24.1';
export const SDK_PACKAGES: readonly string[] = [
  '@microsoft/sp-application-base',
  '@microsoft/sp-adaptive-card-extension-base',
  '@microsoft/sp-component-base',
  '@microsoft/sp-core-library',
  '@microsoft/sp-dialog',
  '@microsoft/sp-extension-base',
  '@microsoft/sp-field-customizer',
  '@microsoft/sp-form-customizer',
  '@microsoft/sp-http',
  '@microsoft/sp-listview-extensibility',
  '@microsoft/sp-loader',
  '@microsoft/sp-lodash-subset',
  '@microsoft/sp-module-interfaces',
  '@microsoft/sp-office-ui-fabric-core',
  '@microsoft/sp-property-pane',
  '@microsoft/sp-search-extensibility',
  '@microsoft/sp-webpart-base',
  '@microsoft/sp-copilot-component-base',
  '@microsoft/spfx-web-build-rig',
  '@microsoft/eslint-config-spfx',
  '@microsoft/eslint-plugin-spfx'
];
export const GUID: RegExp = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export interface IScaffoldIdentity {
  solutionId: string;
  featureIds: string[];
  components: { id: string; manifest: string; entrypoint: string; bundle: string }[];
  packagePath: string;
}
export function requireContract(value: unknown, message: string): asserts value {
  if (!value) throw new Error(message);
}
export async function listFilesAsync(folder: string, prefix: string = ''): Promise<string[]> {
  const result: string[] = [];
  for (const item of await FileSystem.readFolderItemsAsync(`${folder}/${prefix}`)) {
    const relative: string = prefix ? `${prefix}/${item.name}` : item.name;
    if (item.isDirectory()) result.push(...(await listFilesAsync(folder, relative)));
    else if (item.isFile()) result.push(relative);
    else throw new Error(`Unexpected link in generated sources: ${relative}`);
  }
  return result;
}
export function ownedPath(root: string, relative: string): string {
  const resolved: string = path.resolve(root, relative);
  requireContract(resolved.startsWith(path.resolve(root) + path.sep), `Path escapes project: ${relative}`);
  return resolved;
}
export async function assertScaffoldAsync(
  root: string,
  templates: readonly string[],
  manager?: string
): Promise<IScaffoldIdentity> {
  const pkg: JsonObject = await JsonFile.loadAsync(`${root}/package.json`);
  requireContract(pkg.scripts && typeof pkg.scripts.build === 'string', 'Missing composite build');
  requireContract(
    !Object.keys(pkg.scripts).some((key) => key.startsWith('_phase:')),
    'Rush scripts leaked into consumer output'
  );
  if (manager) requireContract(pkg.engines?.[manager], 'CLI did not record the effective package manager');
  for (const group of [pkg.dependencies, pkg.devDependencies])
    for (const [name, version] of Object.entries(group || {})) {
      if (SDK_PACKAGES.includes(name))
        requireContract(version === SDK_VERSION, `Incompatible SDK dependency: ${name}@${version}`);
    }
  const config: JsonObject = await JsonFile.loadAsync(`${root}/config/config.json`);
  const solution: JsonObject = await JsonFile.loadAsync(`${root}/config/package-solution.json`);
  const solutionId: string = solution.solution?.id;
  const featureIds: string[] = (solution.solution?.features || []).map((feature: JsonObject) => feature.id);
  requireContract(GUID.test(solutionId), 'Invalid solution ID');
  requireContract(/^\d+\.\d+\.\d+\.\d+$/.test(solution.solution.version), 'Invalid solution version');
  requireContract(
    featureIds.length > 0 && featureIds.every((id) => GUID.test(id)),
    'Invalid feature metadata'
  );
  const expected: ITemplateCase[] = templates.map((name) => {
    const template: ITemplateCase | undefined = TEMPLATE_CASES.find((t) => t.templateName === name);
    requireContract(template, `Missing explicit category contract: ${name}`);
    return template;
  });
  const components: IScaffoldIdentity['components'] = [];
  const unmatched: ITemplateCase[] = [...expected];
  for (const [bundle, value] of Object.entries<JsonObject>(config.bundles || {})) {
    for (const component of value.components || []) {
      const manifest: JsonObject = await JsonFile.loadAsync(ownedPath(root, component.manifest));
      const index: number = unmatched.findIndex(
        (e) =>
          e.componentType === manifest.componentType &&
          (!e.extensionType || e.extensionType === manifest.extensionType)
      );
      requireContract(
        index >= 0,
        `Unexpected category/subtype: ${manifest.componentType}/${manifest.extensionType}`
      );
      unmatched.splice(index, 1);
      requireContract(
        GUID.test(manifest.id) && manifest.manifestVersion === 2,
        'Invalid component ID/manifest version'
      );
      requireContract(
        typeof manifest.alias === 'string' && !manifest.alias.includes('undefined'),
        'Invalid alias'
      );
      requireContract(
        manifest.version === '*' || /^\d+\.\d+\.\d+/.test(manifest.version),
        'Invalid manifest target version'
      );
      if (manifest.componentType === 'WebPart')
        requireContract(manifest.preconfiguredEntries?.length > 0, 'Missing web part defaults');
      if (manifest.componentType === 'CopilotComponent')
        requireContract(
          manifest.copilotType === 'Ux' && manifest.tools?.length > 0,
          'Missing Copilot contract'
        );
      if (manifest.componentType === 'CopilotComponent') {
        const agents: JsonObject = await JsonFile.loadAsync(`${root}/config/copilot-agent.json`);
        requireContract(
          agents.agents?.some((agent: JsonObject) => agent.components?.includes(manifest.id)),
          'Copilot agent/component reference mismatch'
        );
      }
      if (manifest.componentType === 'Extension') {
        const serve: JsonObject = await JsonFile.loadAsync(`${root}/config/serve.json`);
        const configurations: JsonObject[] = Object.values(serve.serveConfigurations || {});
        requireContract(
          configurations.some(
            (configuration) =>
              configuration.customActions?.[manifest.id] ||
              configuration.formCustomizer?.componentId === manifest.id ||
              Object.values<JsonObject>(configuration.fieldCustomizers || {}).some(
                (field) => field.id === manifest.id
              )
          ),
          'Extension serve/component reference mismatch'
        );
      }
      const source: string = component.entrypoint.replace(/^\.\/lib\//, './src/').replace(/\.js$/, '.ts');
      requireContract(
        (await FileSystem.existsAsync(ownedPath(root, source))) ||
          (await FileSystem.existsAsync(ownedPath(root, source + 'x'))),
        `Entrypoint source missing: ${source}`
      );
      components.push({
        id: manifest.id,
        manifest: component.manifest,
        entrypoint: component.entrypoint,
        bundle
      });
    }
  }
  requireContract(unmatched.length === 0, 'Missing expected component bundles');
  const ids: string[] = [solutionId, ...featureIds, ...components.map((c) => c.id)];
  requireContract(new Set(ids).size === ids.length, 'Component/feature/solution IDs must be unique');
  for (const [name, resource] of Object.entries<string>(config.localizedResources || {})) {
    const source: string = resource.replace(/^lib\//, 'src/').replace('{locale}', 'en-us');
    requireContract(
      await FileSystem.existsAsync(ownedPath(root, source)),
      `Missing localized resource: ${name}`
    );
    const loc: string = path.dirname(ownedPath(root, source));
    const declaration: string = (
      await Promise.all(
        (await FileSystem.readFolderItemsAsync(loc))
          .filter((f) => f.isFile() && f.name.endsWith('.d.ts'))
          .map(async (f) => FileSystem.readFileAsync(`${loc}/${f.name}`))
      )
    ).join('\n');
    requireContract(
      declaration.includes(`declare module '${name}'`) || declaration.includes(`declare module "${name}"`),
      `Localization module mismatch: ${name}`
    );
  }
  for (const file of await listFilesAsync(`${root}/src`)) {
    requireContract(
      !/\{(?:component|solution|library)\w*(?:\.\w+)?\}/.test(file),
      `Unresolved filename: ${file}`
    );
    if (/\.(?:tsx?|json|js|scss)$/.test(file))
      requireContract(
        !(await FileSystem.readFileAsync(`${root}/src/${file}`)).includes('<%'),
        `Unresolved EJS: ${file}`
      );
  }
  const packagePath: string = ownedPath(`${root}/sharepoint`, solution.paths?.zippedPackage);
  return { solutionId, featureIds, components, packagePath };
}
