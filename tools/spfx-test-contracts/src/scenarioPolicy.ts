// Copyright (c) Microsoft Corporation. All rights reserved. Licensed under the MIT license.
// See LICENSE in the project root for license information.

import { createHash } from 'node:crypto';

import { TEMPLATE_CASES, type ITemplateCase } from './templateCases';
import { SDK_PACKAGES, SDK_VERSION } from './scaffold';

export type IMode = 'source' | 'distribution';
export type ISuite = 'smoke' | 'full';
export type IManager = 'npm' | 'pnpm' | 'yarn';
export interface IScenario {
  id: string;
  mode: IMode;
  name: string;
  templates: readonly string[];
  manager: IManager;
  platform: 'linux' | 'win32' | 'darwin';
  node: number;
  smoke: boolean;
  boundary: boolean;
  stages: readonly string[];
  commands: readonly string[];
}
export const SCHEMA_VERSION: number = 1;
export const REGISTRY: string = 'https://registry.npmjs.org/';
export const NODE_MINIMUMS: Readonly<Record<string, number>> = { node22: 14, node24: 12, node26: 0 };
export function isSupportedRuntime(version: string): boolean {
  const parsed: ReturnType<RegExp['exec']> = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(version);
  if (!parsed) return false;
  const minimum: number | undefined = NODE_MINIMUMS[`node${Number(parsed[1])}`];
  return minimum !== undefined && Number(parsed[2]) >= minimum;
}
export const MANAGER_VERSIONS: Readonly<{ pnpm: string; yarn: string }> = {
  pnpm: '10.15.1',
  yarn: '1.22.22'
};
export const COMPOSITIONS: readonly { name: string; templates: readonly string[]; smoke: boolean }[] = [
  {
    name: 'minimal-then-app-customizer',
    templates: ['webpart-minimal', 'extension-application-customizer'],
    smoke: true
  },
  { name: 'two-react-webparts', templates: ['webpart-react', 'webpart-react'], smoke: false }
] as const;

export function createScenarios(mode: IMode, platform: IScenario['platform'], node: number): IScenario[] {
  const rows: IScenario[] = [];
  function add(name: string, templates: readonly string[], manager: IManager, smoke: boolean): void {
    const boundary: boolean = mode === 'distribution' && name === 'webpart-minimal' && manager === 'npm';
    rows.push({
      id: [mode, name, manager, platform, `node${node}`].join('__'),
      mode,
      name,
      templates,
      manager,
      platform,
      node,
      smoke,
      boundary,
      commands: ['build'],
      stages: [
        ...(mode === 'distribution' ? ['archives'] : []),
        'toolchain',
        ...(mode === 'distribution' ? ['install-consumer', 'resolution'] : []),
        ...(boundary ? ['shim', 'api-consumer'] : []),
        ...[...templates.keys()].flatMap((i) => [
          `create-${i + 1}`,
          `contracts-${i + 1}`,
          `build-${i + 1}`,
          `artifacts-${i + 1}`
        ]),
        ...(templates.length > 1 ? ['preservation'] : []),
        ...(mode === 'distribution' ? ['archive-integrity'] : []),
        'cleanup'
      ]
    });
  }
  const canonical: boolean = platform === 'linux' && node === 24;
  // macOS is an explicit portable local slice, never part of a release campaign.
  const portable: boolean = platform === 'darwin';
  for (const template of TEMPLATE_CASES) {
    if (canonical || portable || ['webpart-minimal', 'webpart-react'].includes(template.templateName)) {
      add(
        template.templateName,
        [template.templateName],
        'npm',
        ['webpart-minimal', 'webpart-react'].includes(template.templateName)
      );
    }
  }
  if (canonical || portable) {
    add('webpart-minimal', ['webpart-minimal'], 'pnpm', false);
    add('webpart-react', ['webpart-react'], 'yarn', false);
    for (const composition of COMPOSITIONS)
      add(composition.name, composition.templates, 'npm', composition.smoke);
  }
  return rows;
}

export function campaignScenarios(mode: IMode, suite: ISuite): IScenario[] {
  return [
    ...createScenarios(mode, 'linux', 24),
    ...createScenarios(mode, 'win32', 24),
    ...createScenarios(mode, 'linux', 22),
    ...createScenarios(mode, 'linux', 26)
  ].filter((s) => suite === 'full' || (s.platform === 'linux' && s.node === 24 && s.smoke));
}

export interface ISelection {
  mode: IMode;
  suite: ISuite;
  platform: IScenario['platform'];
  node: number;
  templates?: readonly string[];
  manager?: string;
  ids?: readonly string[];
}
export function selectScenarios(selection: ISelection): IScenario[] {
  const { mode, suite, platform, node, templates = [], manager, ids = [] } = selection;
  if (!['source', 'distribution'].includes(mode) || !['smoke', 'full'].includes(suite))
    throw new Error('Invalid mode or suite');
  if (manager && !['npm', 'pnpm', 'yarn'].includes(manager))
    throw new Error(`Unknown package manager: ${manager}`);
  for (const template of templates) {
    if (!TEMPLATE_CASES.some((t) => t.templateName === template))
      throw new Error(`Unknown template: ${template}`);
  }
  const local: IScenario[] = createScenarios(mode, platform, node);
  if (new Set(ids).size !== ids.length) throw new Error('Duplicate scenario selector');
  for (const id of ids) {
    if (!local.some((s) => s.id === id))
      throw new Error(`Unknown or incompatible scenario/environment: ${id}`);
  }
  const result: IScenario[] = local.filter(
    (s) =>
      (suite === 'full' || s.smoke) &&
      (!manager || s.manager === manager) &&
      (!templates.length || s.templates.some((t) => templates.includes(t))) &&
      (!ids.length || ids.includes(s.id))
  );
  if (!result.length) throw new Error('No scenarios selected');
  return result;
}

export interface IScenarioPolicy {
  schema: number;
  registry: string;
  sdkVersion: string;
  sdkPackages: readonly string[];
  templates: readonly ITemplateCase[];
  managerVersions: typeof MANAGER_VERSIONS;
  nodeMinimums: typeof NODE_MINIMUMS;
  scenarios: readonly IScenario[];
}
export const POLICY: IScenarioPolicy = {
  schema: SCHEMA_VERSION,
  registry: REGISTRY,
  sdkVersion: SDK_VERSION,
  sdkPackages: SDK_PACKAGES,
  templates: TEMPLATE_CASES,
  managerVersions: MANAGER_VERSIONS,
  nodeMinimums: NODE_MINIMUMS,
  scenarios: campaignScenarios('distribution', 'full')
};
export const POLICY_DIGEST: string = createHash('sha256').update(JSON.stringify(POLICY)).digest('hex');
