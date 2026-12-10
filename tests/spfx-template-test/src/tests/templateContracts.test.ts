// Copyright (c) Microsoft Corporation. All rights reserved. Licensed under the MIT license.
// See LICENSE in the project root for license information.

import { randomUUID } from 'node:crypto';
import type { ChildProcess } from 'node:child_process';
import { Script } from 'node:vm';
import { FileSystem, JsonFile, Executable, type JsonObject } from '@rushstack/node-core-library';
import { SPFxTemplate, SPFxTemplateWriter, buildBuiltInContext } from '@microsoft/spfx-template-api';
import { TEMPLATE_CASES, assertScaffoldAsync, listFilesAsync } from '@microsoft/spfx-test-contracts';
import { REPO_ROOT, TEMPLATES_DIR, CLI_PATH, PROJECT_ROOT } from './constants';

describe('Independent template contracts', () => {
  const root: string = `${PROJECT_ROOT}/temp/contracts-${randomUUID()}`;
  beforeAll(async () => {
    await FileSystem.ensureFolderAsync(root);
  });
  afterAll(async () => {
    await FileSystem.deleteFolderAsync(root);
  });
  it('has a bijective real-template/catalog/example/Rush inventory, excluding the synthetic test fixture', async () => {
    const folders = (await FileSystem.readFolderItemsAsync(TEMPLATES_DIR)).filter((f) => f.isDirectory());
    const names: string[] = [];
    for (const folder of folders) {
      const definition: JsonObject = await JsonFile.loadAsync(
        `${TEMPLATES_DIR}/${folder.name}/template.json`
      );
      expect(definition.name).toBe(folder.name);
      names.push(definition.name);
    }
    expect(names.sort()).toEqual(TEMPLATE_CASES.map((t) => t.templateName).sort());
    expect(new Set(names).size).toBe(names.length);
    const rush = await JsonFile.loadAsync(`${REPO_ROOT}/rush.json`);
    for (const name of names) {
      const pkg = await JsonFile.loadAsync(`${REPO_ROOT}/examples/${name}/package.json`);
      expect(
        rush.projects.filter(
          (p: JsonObject) => p.packageName === pkg.name && p.projectFolder === `examples/${name}`
        )
      ).toHaveLength(1);
    }
  });
  it.each(TEMPLATE_CASES)(
    'validates normal-mode $templateName independent category, IDs, paths and SDK',
    async (entry) => {
      const target: string = `${root}/${entry.templateName}`;
      const template: SPFxTemplate = await SPFxTemplate.fromFolderAsync(
        `${TEMPLATES_DIR}/${entry.templateName}`
      );
      const context = buildBuiltInContext({
        componentName: 'Contract Example',
        libraryName: 'contract-example',
        spfxVersion: template.spfxVersion
      });
      await new SPFxTemplateWriter().writeAsync(await template.renderAsync({ ...context }), target);
      const identity = await assertScaffoldAsync(target, [entry.templateName]);
      expect(identity.components[0]?.id).toBe(context.componentId);
      expect(identity.solutionId).toBe(context.solutionId);
      expect(identity.featureIds).toContain(context.featureId);
    }
  );
  it('preserves quotes, newlines and markup as data and emits parseable localization JavaScript', async () => {
    const template = await SPFxTemplate.fromFolderAsync(`${TEMPLATES_DIR}/ace-generic-card`);
    const description: string = 'Quoted "text" and apostrophe\'s\n<markup>& more';
    const context = buildBuiltInContext({
      componentName: 'Several Words',
      libraryName: '@example/scoped-library',
      solutionName: 'explicit-solution',
      componentDescription: description,
      spfxVersion: template.spfxVersion
    });
    const target: string = `${root}/variant with spaces`;
    await new SPFxTemplateWriter().writeAsync(await template.renderAsync({ ...context }), target);
    await assertScaffoldAsync(target, ['ace-generic-card']);
    const solution = await JsonFile.loadAsync(`${target}/config/package-solution.json`);
    expect(solution.solution.metadata.shortDescription.default).toBe(description);
    const scripts = (await listFilesAsync(`${target}/src`)).filter((f) => f.endsWith('/loc/en-us.js'));
    expect(scripts).toHaveLength(1);
    const script = await FileSystem.readFileAsync(`${target}/src/${scripts[0]}`);
    const define = jest.fn();
    new Script(script).runInNewContext({ define });
    const localized = define.mock.calls[0]!.at(-1)();
    expect(localized.PropertyPaneDescription).toBe(description);
  });
  it('exercises CLI defaults, invalid arguments, reversed categories, re-scaffold and user edit preservation', async () => {
    const target: string = `${root}/cli-defaults`;
    await FileSystem.ensureFolderAsync(target);
    const environment: NodeJS.ProcessEnv = { ...process.env, SPFX_CI_MODE: '' };
    async function cli(args: string[], success: boolean = true): Promise<string> {
      const child: ChildProcess = Executable.spawn(process.execPath, [CLI_PATH, ...args], {
        currentWorkingDirectory: target,
        environment,
        stdio: ['ignore', 'pipe', 'pipe']
      });
      let timedOut: boolean = false;
      const timer: NodeJS.Timeout = setTimeout(() => {
        timedOut = true;
        child.kill('SIGKILL');
      }, 15000);
      try {
        const result = await Executable.waitForExitAsync(child, { encoding: 'utf8' });
        expect(timedOut).toBe(false);
        expect(result.exitCode === 0).toBe(success);
        return result.stdout + result.stderr;
      } finally {
        clearTimeout(timer);
      }
    }
    expect(
      await cli(
        [
          'create',
          '--template',
          'unknown',
          '--local-source',
          TEMPLATES_DIR,
          '--component-name',
          'Unknown Template',
          '--package-manager',
          'none'
        ],
        false
      )
    ).toContain('Template not found: unknown');
    await cli(['--unknown-flag'], false);
    await cli([
      'create',
      '--template',
      'extension-application-customizer',
      '--local-source',
      TEMPLATES_DIR,
      '--library-name',
      'workflow-example',
      '--component-name',
      'First Example',
      '--package-manager',
      'none'
    ]);
    const project: string = `${target}/first-example`;
    const first = await assertScaffoldAsync(project, ['extension-application-customizer']);
    const edit: string = `${project}/${first.components[0]!.entrypoint.replace(/^\.\/lib\//, 'src/').replace(/\.js$/, '.ts')}`;
    await FileSystem.appendToFileAsync(edit, '\n// user edit must survive\n');
    const config: string = `${project}/config/config.json`;
    await FileSystem.writeFileAsync(config, '// user comment\n' + (await FileSystem.readFileAsync(config)));
    for (const template of ['webpart-minimal', 'webpart-react'])
      await cli([
        'create',
        '--template',
        template,
        '--local-source',
        TEMPLATES_DIR,
        '--target-dir',
        project,
        '--component-name',
        template === 'webpart-minimal' ? 'Second' : 'Third',
        '--package-manager',
        'none'
      ]);
    const combined = await assertScaffoldAsync(project, [
      'extension-application-customizer',
      'webpart-minimal',
      'webpart-react'
    ]);
    expect(combined.solutionId).toBe(first.solutionId);
    expect(combined.components.some((c) => c.id === first.components[0]!.id)).toBe(true);
    expect(await FileSystem.readFileAsync(edit)).toContain('// user edit must survive');
    expect(await FileSystem.readFileAsync(config)).toContain('// user comment');
    const second = combined.components.find((component) => component.bundle.startsWith('second-'))!;
    const secondEdit: string = `${project}/${second.entrypoint.replace(/^\.\/lib\//, 'src/').replace(/\.js$/, '.ts')}`;
    await FileSystem.appendToFileAsync(secondEdit, '\n// re-scaffold edit must survive\n');
    await cli([
      'create',
      '--template',
      'webpart-minimal',
      '--local-source',
      TEMPLATES_DIR,
      '--target-dir',
      project,
      '--component-name',
      'Second',
      '--package-manager',
      'none'
    ]);
    const respecified = await JsonFile.loadAsync(`${project}/config/config.json`);
    expect(Object.keys(respecified.bundles)).toHaveLength(3);
    expect(await FileSystem.readFileAsync(edit)).toContain('// user edit must survive');
    expect(await FileSystem.readFileAsync(secondEdit)).toContain('// re-scaffold edit must survive');
    const after = await assertScaffoldAsync(project, [
      'extension-application-customizer',
      'webpart-minimal',
      'webpart-react'
    ]);
    expect(after.components.map((component) => component.id).sort()).toEqual(
      combined.components.map((component) => component.id).sort()
    );
    const packagePath: string = `${project}/package.json`;
    const conflicting: JsonObject = await JsonFile.loadAsync(packagePath);
    conflicting.dependencies['@microsoft/sp-core-library'] = '0.0.0-conflict';
    await JsonFile.saveAsync(conflicting, packagePath);
    const output: string = await cli(
      [
        'create',
        '--template',
        'webpart-minimal',
        '--local-source',
        TEMPLATES_DIR,
        '--target-dir',
        project,
        '--component-name',
        'Conflict Fixture',
        '--package-manager',
        'none'
      ],
      false
    );
    expect(output).toMatch(/SPFx version mismatch/);
    expect((await JsonFile.loadAsync(packagePath)).dependencies['@microsoft/sp-core-library']).toBe(
      '0.0.0-conflict'
    );
  }, 60000);
});
