// Copyright (c) Microsoft Corporation. All rights reserved. Licensed under the MIT license.
// See LICENSE in the project root for license information.

import * as path from 'node:path';
import ignore from 'ignore';
import ts from 'typescript';

import {
  _isBinaryFile as isBinaryFile,
  buildBuiltInContext,
  SPFxTemplate,
  type ISPFxBuiltInContext,
  type TemplateOutput
} from '@microsoft/spfx-template-api';
import { Async, FileSystem, JsonFile, NewlineKind, Path } from '@rushstack/node-core-library';

import { PROJECT_ROOT, REPO_ROOT, TEMPLATES_DIR } from './constants';

import { scaffoldAsync } from './testUtilities';

const EXAMPLES_DIR: string = `${REPO_ROOT}/examples`;
const TEMP_OUTPUT_DIR: string = `${PROJECT_ROOT}/temp/examples`;

// Predefined template configuration
interface ITemplateConfig {
  libraryName: string;
  templateName: string;
  templatePath: string;
  localTemplatePath: string;
  componentName: string;
  componentAlias?: string;
  componentDescription?: string;
  solutionName?: string;
}

const TEMPLATE_CONFIGS: ITemplateConfig[] = [
  {
    libraryName: '@spfx-template/hello-world-test',
    templateName: 'test',
    templatePath: `${REPO_ROOT}/tests/spfx-template-test/test-template`,
    localTemplatePath: `${REPO_ROOT}/tests/spfx-template-test`,
    componentName: 'Hello World',
    componentAlias: 'HelloWorld',
    componentDescription: 'A hello world test component',
    solutionName: 'test-solution-name'
  },
  {
    libraryName: '@spfx-template/library',
    templateName: 'library',
    templatePath: `${REPO_ROOT}/templates/library`,
    localTemplatePath: TEMPLATES_DIR,
    componentName: 'Example',
    componentAlias: 'ExampleLibrary',
    componentDescription: 'Library Description'
  },
  {
    libraryName: '@spfx-template/webpart-minimal',
    templateName: 'webpart-minimal',
    templatePath: `${REPO_ROOT}/templates/webpart-minimal`,
    localTemplatePath: TEMPLATES_DIR,
    componentName: 'Minimal',
    componentAlias: 'Minimal',
    componentDescription: 'Minimal Web Part Description'
  },
  {
    libraryName: '@spfx-template/webpart-noframework',
    templateName: 'webpart-noframework',
    templatePath: `${REPO_ROOT}/templates/webpart-noframework`,
    localTemplatePath: TEMPLATES_DIR,
    componentName: 'NoFramework',
    componentAlias: 'NoFramework',
    componentDescription: 'No Framework Web Part Description'
  },
  {
    libraryName: '@spfx-template/ace-data-visualization',
    templateName: 'ace-data-visualization',
    templatePath: `${REPO_ROOT}/templates/ace-data-visualization`,
    localTemplatePath: TEMPLATES_DIR,
    componentName: 'DataVisualization',
    componentAlias: 'DataVisualizationCard',
    componentDescription: 'DataVisualizationCard Description'
  },
  {
    libraryName: '@spfx-template/ace-generic-card',
    templateName: 'ace-generic-card',
    templatePath: `${REPO_ROOT}/templates/ace-generic-card`,
    localTemplatePath: TEMPLATES_DIR,
    componentName: 'GenericCard',
    componentAlias: 'GenericCard',
    componentDescription: 'GenericCard Description'
  },
  {
    libraryName: '@spfx-template/ace-generic-image-card',
    templateName: 'ace-generic-image-card',
    templatePath: `${REPO_ROOT}/templates/ace-generic-image-card`,
    localTemplatePath: TEMPLATES_DIR,
    componentName: 'GenericImage',
    componentAlias: 'GenericImageCard',
    componentDescription: 'GenericImageCard Description'
  },
  {
    libraryName: '@spfx-template/ace-generic-primarytext-card',
    templateName: 'ace-generic-primarytext-card',
    templatePath: `${REPO_ROOT}/templates/ace-generic-primarytext-card`,
    localTemplatePath: TEMPLATES_DIR,
    componentName: 'GenericPrimaryText',
    componentAlias: 'GenericPrimaryTextCard',
    componentDescription: 'GenericPrimaryTextCard Description'
  },
  {
    libraryName: '@spfx-template/ace-search-card',
    templateName: 'ace-search-card',
    templatePath: `${REPO_ROOT}/templates/ace-search-card`,
    localTemplatePath: TEMPLATES_DIR,
    componentName: 'Minimal',
    componentAlias: 'SearchCard',
    componentDescription: 'SearchCard Description'
  },
  {
    libraryName: '@spfx-template/extension-application-customizer',
    templateName: 'extension-application-customizer',
    templatePath: `${REPO_ROOT}/templates/extension-application-customizer`,
    localTemplatePath: TEMPLATES_DIR,
    componentName: 'Minimal',
    componentAlias: 'Minimal',
    componentDescription: 'ApplicationCustomizer Description'
  },
  {
    libraryName: '@spfx-template/extension-fieldcustomizer-minimal',
    templateName: 'extension-fieldcustomizer-minimal',
    templatePath: `${REPO_ROOT}/templates/extension-fieldcustomizer-minimal`,
    localTemplatePath: TEMPLATES_DIR,
    componentName: 'Minimal',
    componentAlias: 'Minimal',
    componentDescription: 'Minimal Description'
  },
  {
    libraryName: '@spfx-template/extension-fieldcustomizer-noframework',
    templateName: 'extension-fieldcustomizer-noframework',
    templatePath: `${REPO_ROOT}/templates/extension-fieldcustomizer-noframework`,
    localTemplatePath: TEMPLATES_DIR,
    componentName: 'NoFramework',
    componentAlias: 'NoFramework',
    componentDescription: 'NoFramework Description'
  },
  {
    libraryName: '@spfx-template/extension-fieldcustomizer-react',
    templateName: 'extension-fieldcustomizer-react',
    templatePath: `${REPO_ROOT}/templates/extension-fieldcustomizer-react`,
    localTemplatePath: TEMPLATES_DIR,
    componentName: 'ReactFieldCustomizer',
    componentAlias: 'ReactFieldCustomizerFieldCustomizer',
    componentDescription: 'ReactFieldCustomizer Description'
  },
  {
    libraryName: '@spfx-template/extension-formcustomizer-noframework',
    templateName: 'extension-formcustomizer-noframework',
    templatePath: `${REPO_ROOT}/templates/extension-formcustomizer-noframework`,
    localTemplatePath: TEMPLATES_DIR,
    componentName: 'NoFramework',
    componentAlias: 'NoFramework',
    componentDescription: 'NoFramework Description'
  },
  {
    libraryName: '@spfx-template/extension-formcustomizer-react',
    templateName: 'extension-formcustomizer-react',
    templatePath: `${REPO_ROOT}/templates/extension-formcustomizer-react`,
    localTemplatePath: TEMPLATES_DIR,
    componentName: 'ReactFormCustomizer',
    componentAlias: 'ReactFormCustomizerFormCustomizer',
    componentDescription: 'ReactFormCustomizer Description'
  },
  {
    libraryName: '@spfx-template/extension-listviewcommandset',
    templateName: 'extension-listviewcommandset',
    templatePath: `${REPO_ROOT}/templates/extension-listviewcommandset`,
    localTemplatePath: TEMPLATES_DIR,
    componentName: 'Minimal',
    componentAlias: 'Minimal',
    componentDescription: 'Minimal Description'
  },
  {
    libraryName: '@spfx-template/extension-search-query-modifier',
    templateName: 'extension-search-query-modifier',
    templatePath: `${REPO_ROOT}/templates/extension-search-query-modifier`,
    localTemplatePath: TEMPLATES_DIR,
    componentName: 'Minimal',
    componentAlias: 'Minimal',
    componentDescription: 'Minimal Description'
  },
  {
    libraryName: '@spfx-template/webpart-react',
    templateName: 'webpart-react',
    templatePath: `${REPO_ROOT}/templates/webpart-react`,
    localTemplatePath: TEMPLATES_DIR,
    componentName: 'Minimal',
    componentAlias: 'Minimal',
    componentDescription: 'Minimal Web Part Description'
  },
  {
    libraryName: '@spfx-template/single-page-application-generic-react',
    templateName: 'single-page-application-generic-react',
    templatePath: `${REPO_ROOT}/templates/single-page-application-generic-react`,
    localTemplatePath: TEMPLATES_DIR,
    componentName: 'Generic React',
    componentAlias: 'GenericReact',
    componentDescription: 'A generic React single-page application',
    solutionName: 'single-page-application-generic-react'
  },
  {
    libraryName: '@spfx-template/single-page-application-generic-noframework',
    templateName: 'single-page-application-generic-noframework',
    templatePath: `${REPO_ROOT}/templates/single-page-application-generic-noframework`,
    localTemplatePath: TEMPLATES_DIR,
    componentName: 'Generic No Framework',
    componentAlias: 'GenericNoFramework',
    componentDescription: 'A generic HTML/CSS single-page application',
    solutionName: 'single-page-application-generic-noframework'
  },
  {
    libraryName: '@spfx-template/copilot-component-minimal',
    templateName: 'copilot-component-minimal',
    templatePath: `${REPO_ROOT}/templates/copilot-component-minimal`,
    localTemplatePath: TEMPLATES_DIR,
    componentName: 'Minimal',
    componentAlias: 'Minimal',
    componentDescription: 'Minimal CopilotComponent Description'
  },
  {
    libraryName: '@spfx-template/copilot-component-noframework',
    templateName: 'copilot-component-noframework',
    templatePath: `${REPO_ROOT}/templates/copilot-component-noframework`,
    localTemplatePath: TEMPLATES_DIR,
    componentName: 'NoFramework',
    componentAlias: 'NoFramework',
    componentDescription: 'No Framework CopilotComponent Description'
  },
  {
    libraryName: '@spfx-template/copilot-component-react',
    templateName: 'copilot-component-react',
    templatePath: `${REPO_ROOT}/templates/copilot-component-react`,
    localTemplatePath: TEMPLATES_DIR,
    componentName: 'Sample',
    componentAlias: 'Sample',
    componentDescription: 'React CopilotComponent Description'
  }
];

// Check for --update or -u flag
// eslint-disable-next-line dot-notation
const UPDATE_MODE = expect.getState()['snapshotState']._updateSnapshot === 'all';

/**
 * Parse .gitignore file and return ignore matcher
 */
async function parseGitignore(templateDir: string): Promise<ReturnType<typeof ignore>> {
  const gitignorePath = `${templateDir}/.gitignore`;
  const ig = ignore();

  // Add default ignores that should always be excluded
  ig.add(['node_modules', 'lib', 'lib-commonjs', 'rush-logs', 'temp', 'dist', '.rush']);

  try {
    const gitignoreContent = await FileSystem.readFileAsync(gitignorePath);
    ig.add(gitignoreContent);
  } catch {
    // If .gitignore doesn't exist, just use default ignores
    console.info(`No .gitignore found at ${gitignorePath}, using default ignores`);
  }

  return ig;
}

interface IGetAllFilesOptions {
  dir: string;
  baseDir?: string;
  ignoreMatcher: ReturnType<typeof ignore>;
}

/**
 * Recursively get all files in a directory
 */
async function* getAllFilesAsync(options: IGetAllFilesOptions): AsyncIterable<string> {
  const { dir, baseDir = dir, ignoreMatcher } = options;
  let entries;
  try {
    entries = await FileSystem.readFolderItemsAsync(dir);
  } catch (error) {
    if (!FileSystem.isNotExistError(error)) {
      throw error;
    }
  }

  if (entries) {
    for (const entry of entries) {
      const fullPath = `${dir}/${entry.name}`;
      const relativePath = path.relative(baseDir, fullPath).replace(/\\/g, '/');

      // Check if this path should be ignored
      if (!ignoreMatcher.ignores(relativePath)) {
        if (entry.isDirectory()) {
          yield* getAllFilesAsync({ dir: fullPath, baseDir, ignoreMatcher });
        } else {
          // Return relative path from baseDir
          yield path.relative(baseDir, fullPath);
        }
      }
    }
  }
}

/**
 * Read file content, return undefined if file doesn't exist or can't be read
 * Normalizes line endings to `\n` for consistent comparison
 */
async function readFileContentAsync(filePath: string): Promise<string | undefined> {
  try {
    return await FileSystem.readFileAsync(filePath, { convertLineEndings: NewlineKind.Lf });
  } catch (error) {
    if (FileSystem.isNotExistError(error)) {
      return undefined;
    } else {
      throw error;
    }
  }
}

/**
 * Clean up the temp output directory before scaffolding
 */
async function cleanTempOutputDirAsync(templateName: string): Promise<void> {
  const outputPath = `${TEMP_OUTPUT_DIR}/${templateName}`;
  await FileSystem.deleteFolderAsync(outputPath);
}

// Skip build artifacts and generated files
const IGNORED_FILES: Set<string> = new Set([
  'package-lock.json',
  'yarn.lock',
  'pnpm-lock.yaml',
  'webpack.config.js',
  '.spfx-scaffold.jsonl'
]);
const IGNORED_DIRS: string[] = ['.rush', 'rush-logs', 'temp', 'node_modules', 'dist', 'teams'];

// Filter out files that should be ignored in comparison/sync
async function filterFilesIterableAsync(iterable: AsyncIterable<string>): Promise<string[]> {
  const result: string[] = [];
  for await (const file of iterable) {
    const normalized: string = Path.convertToSlashes(file);

    // Ignore specific files regardless of their directory
    const filename: string = normalized.slice(normalized.lastIndexOf('/') + 1);
    if (IGNORED_FILES.has(filename)) {
      continue;
    }

    // Ignore any path that is or contains one of the ignored directories as a segment
    if (
      IGNORED_DIRS.some(
        (dir) =>
          normalized === dir || normalized.startsWith(dir + '/') || normalized.includes('/' + dir + '/')
      )
    ) {
      continue;
    }

    result.push(normalized);
  }

  return result;
}

function readRenderedJson<T>(output: TemplateOutput, relativePath: string): T {
  const contents: string | Buffer | undefined = output.read(relativePath);
  if (contents === undefined) {
    throw new Error(`Expected rendered JSON file: ${relativePath}`);
  }

  return JsonFile.parseString(contents.toString());
}

describe('SPFx Template Scaffolding', () => {
  // Increase timeout for scaffolding operations
  jest.setTimeout(120000);

  beforeAll(async () => {
    await FileSystem.ensureFolderAsync(TEMP_OUTPUT_DIR);
  });

  it.each([
    { templateName: 'webpart-react', componentName: 'Root' },
    { templateName: 'extension-formcustomizer-react', componentName: 'Root' },
    { templateName: 'extension-fieldcustomizer-react', componentName: 'Root' },
    { templateName: 'copilot-component-react', componentName: 'Root' },
    { templateName: 'single-page-application-generic-react', componentName: 'Root' },
    { templateName: 'extension-fieldcustomizer-react', componentName: 'DomElement' },
    { templateName: 'extension-fieldcustomizer-react', componentName: 'FieldValue' }
  ])(
    'compiles $templateName with the component name $componentName',
    async ({ templateName, componentName }) => {
      const template: SPFxTemplate = await SPFxTemplate.fromFolderAsync(`${TEMPLATES_DIR}/${templateName}`);
      const context: ISPFxBuiltInContext = buildBuiltInContext(
        { componentName, libraryName: 'example', spfxVersion: template.spfxVersion },
        { ciMode: true }
      );
      const output: TemplateOutput = await template.renderAsync({ ...context });
      const projectPath: string = Path.convertToSlashes(path.resolve(EXAMPLES_DIR, templateName));
      const files: Map<string, string> = new Map(
        [...output.files]
          .filter(([relativePath]) => /\.tsx?$/.test(relativePath))
          .map(([relativePath, { contents }]) => [`${projectPath}/${relativePath}`, contents.toString()])
      );
      const options: ts.CompilerOptions = {
        strict: true,
        noEmit: true,
        skipLibCheck: true,
        jsx: ts.JsxEmit.React,
        target: ts.ScriptTarget.ES2022,
        module: ts.ModuleKind.CommonJS,
        esModuleInterop: true,
        types: []
      };
      const host: ts.CompilerHost = ts.createCompilerHost(options);
      const { fileExists, readFile, directoryExists, getSourceFile } = host;
      host.fileExists = (fileName) => files.has(fileName) || fileExists(fileName);
      host.readFile = (fileName) => files.get(fileName) ?? readFile(fileName);
      host.directoryExists = (directory) =>
        [...files.keys()].some((fileName) => fileName.startsWith(`${directory}/`)) ||
        directoryExists?.(directory) === true;
      host.getSourceFile = (fileName, languageVersion, onError, shouldCreateNewSourceFile) => {
        const contents: string | undefined = files.get(fileName);
        return contents === undefined
          ? getSourceFile(fileName, languageVersion, onError, shouldCreateNewSourceFile)
          : ts.createSourceFile(fileName, contents, languageVersion);
      };
      const program: ts.Program = ts.createProgram([...files.keys()], options, host);
      const entrypoint: ts.SourceFile | undefined = program
        .getSourceFiles()
        .find(
          ({ fileName }) =>
            files.has(fileName) &&
            /(?:WebPart|FormCustomizer|FieldCustomizer|CopilotComponent|SinglePageApplication)\.tsx?$/.test(
              fileName
            )
        );
      if (entrypoint === undefined) {
        throw new Error(`Expected rendered React entrypoint in ${templateName}`);
      }

      expect(
        ts
          .getPreEmitDiagnostics(program, entrypoint)
          .map(({ messageText }) => ts.flattenDiagnosticMessageText(messageText, '\n'))
      ).toEqual([]);
    }
  );

  it.each(TEMPLATE_CONFIGS.filter(({ templateName }) => templateName !== 'test'))(
    'preserves JSON-sensitive parameters in $templateName',
    async ({ templateName }) => {
      const template: SPFxTemplate = await SPFxTemplate.fromFolderAsync(`${TEMPLATES_DIR}/${templateName}`);
      const description: string =
        'A "quoted" description\r\nwith <markup> & an apostrophe\' and a backslash \\ and a tab\t.';
      const componentName: string = 'A "quoted" component & <markup>\nwith \\ and a tab\t';
      const componentAlias: string = 'An "alias" & <markup>\\with\nlines';
      const libraryName: string = 'a-"quoted"-library\\with & <markup>';
      const context: ISPFxBuiltInContext = buildBuiltInContext(
        {
          componentName,
          componentAlias,
          componentDescription: description,
          libraryName,
          solutionName: 'json-parameters',
          spfxVersion: template.spfxVersion
        },
        { ciMode: true }
      );
      const output: TemplateOutput = await template.renderAsync({ ...context });
      for (const [relativePath] of output.files) {
        if (relativePath.endsWith('.json')) {
          readRenderedJson<unknown>(output, relativePath);
        }
      }

      const packageJson: { name: string } = readRenderedJson(output, 'package.json');
      const solution: {
        solution: {
          metadata: { shortDescription: { default: string }; longDescription: { default: string } };
        };
      } = readRenderedJson(output, 'config/package-solution.json');
      expect(packageJson.name).toBe(libraryName);
      expect(solution.solution.metadata.shortDescription.default).toBe(description);
      expect(solution.solution.metadata.longDescription.default).toBe(description);

      if (template.category === 'copilot') {
        const manifest: { agentConnectors: { displayName: string }[] } = readRenderedJson(
          output,
          'copilot/manifest.json'
        );
        expect(manifest.agentConnectors[0]?.displayName).toBe(componentName);
      }

      if (template.category === 'ace' || templateName === 'library') {
        const localizationPath: string | undefined = [...output.files.keys()].find((relativePath) =>
          relativePath.endsWith('loc/en-us.js')
        );
        const localization: string | Buffer | undefined = localizationPath
          ? output.read(localizationPath)
          : undefined;
        const match: RegExpMatchArray | null | undefined = localization
          ?.toString()
          .match(/PropertyPaneDescription:\s*(?:"((?:\\.|[^"\\])*)"|'((?:\\.|[^'\\])*)')/);
        const escapedDescription: string | undefined = match?.[1] ?? match?.[2];
        if (escapedDescription === undefined) {
          throw new Error(`Expected escaped localized description in ${templateName}`);
        }

        expect(JsonFile.parseString(`"${escapedDescription}"`)).toBe(description);
      }
    }
  );

  it('preserves raw names and aliases in web part manifests', async () => {
    const template: SPFxTemplate = await SPFxTemplate.fromFolderAsync(`${TEMPLATES_DIR}/webpart-minimal`);
    const componentName: string = 'A "name" & <markup>\nwith \\';
    const componentAlias: string = 'An "alias" & <markup>\nwith \\';
    const context: ISPFxBuiltInContext = buildBuiltInContext(
      { componentName, componentAlias, libraryName: 'example', spfxVersion: template.spfxVersion },
      { ciMode: true }
    );
    const output: TemplateOutput = await template.renderAsync({ ...context });
    const manifestPath: string | undefined = [...output.files.keys()].find((relativePath) =>
      relativePath.endsWith('.manifest.json')
    );
    if (manifestPath === undefined) {
      throw new Error('Expected rendered web part manifest');
    }

    const manifest: { alias: string; preconfiguredEntries: { title: { default: string } }[] } =
      readRenderedJson(output, manifestPath);
    expect(manifest.alias).toBe(`${componentAlias}WebPart`);
    expect(manifest.preconfiguredEntries[0]?.title.default).toBe(`${componentName} Web Part`);
  });

  it.each(['copilot-component-minimal', 'copilot-component-noframework', 'copilot-component-react'])(
    'preserves descriptions containing JSON-sensitive characters in %s',
    async (templateName) => {
      const template: SPFxTemplate = await SPFxTemplate.fromFolderAsync(`${TEMPLATES_DIR}/${templateName}`);
      const description: string =
        'A "quoted" description\r\nwith <markup> & an apostrophe\' and a backslash \\ and a tab\t.';
      const context: ISPFxBuiltInContext = buildBuiltInContext(
        {
          componentName: 'Example',
          componentDescription: description,
          libraryName: 'example',
          spfxVersion: template.spfxVersion
        },
        { ciMode: true }
      );
      const output: TemplateOutput = await template.renderAsync({ ...context });

      function readJsonText(relativePath: string): string {
        const content: string | Buffer | undefined = output.read(relativePath);
        if (content === undefined) {
          throw new Error(`Expected rendered JSON file: ${relativePath}`);
        }

        return content.toString();
      }

      const manifest: { description: { short: string; full: string } } = JsonFile.parseString(
        readJsonText('copilot/manifest.json')
      );
      const plugin: Record<'description_for_human' | 'description_for_model', string> = JsonFile.parseString(
        readJsonText('copilot/ai-plugin.json')
      );
      const declarativeAgent: { description: string } = JsonFile.parseString(
        readJsonText('copilot/declarativeAgent.json')
      );
      const copilotAgent: { agents: { description: { default: string } }[] } = JsonFile.parseString(
        readJsonText('config/copilot-agent.json')
      );
      const solution: {
        solution: {
          metadata: { shortDescription: { default: string }; longDescription: { default: string } };
        };
      } = JsonFile.parseString(readJsonText('config/package-solution.json'));
      const componentManifest: { tools: { description: { default: string } }[] } = JsonFile.parseString(
        readJsonText('src/example-copilot-component.manifest.json')
      );
      for (const renderedDescription of [
        manifest.description.short,
        manifest.description.full,
        plugin.description_for_human,
        plugin.description_for_model,
        declarativeAgent.description,
        copilotAgent.agents[0]?.description.default,
        solution.solution.metadata.shortDescription.default,
        solution.solution.metadata.longDescription.default,
        componentManifest.tools[0]?.description.default
      ]) {
        expect(renderedDescription).toBe(description);
      }
    }
  );

  // Create a test for each template configuration
  describe('Template scaffolding and comparison', () => {
    it.each(TEMPLATE_CONFIGS)(
      'should scaffold $templateName template and match example output',
      async (config) => {
        const {
          templateName,
          libraryName,
          componentName,
          componentAlias,
          componentDescription,
          solutionName,
          templatePath,
          localTemplatePath
        } = config;

        const examplePath = `${EXAMPLES_DIR}/${templateName}`;
        // Always scaffold to temp directory
        const outputPath: string = `${TEMP_OUTPUT_DIR}/${templateName}`;

        // Check if example exists (only in normal mode)
        const exampleExists = await FileSystem.existsAsync(examplePath);
        if (!UPDATE_MODE && !exampleExists) {
          throw new Error(`No example found for template '${templateName}' at ${examplePath}`);
        }

        // Clean up temp output directory
        await cleanTempOutputDirAsync(templateName);

        // Ensure output directory exists
        await FileSystem.ensureFolderAsync(outputPath);

        // Run the scaffolding CLI with library name and fixed component ID
        try {
          await scaffoldAsync({
            templateName,
            targetDir: outputPath,
            localTemplatePath,
            libraryName,
            componentName,
            componentAlias,
            componentDescription,
            solutionName
          });
        } catch (error: unknown) {
          const message = error instanceof Error ? error.message : String(error);
          throw new Error(`Failed to scaffold template '${templateName}': ${message}`);
        }

        if (templateName.startsWith('copilot-component-')) {
          const packageSolution = await JsonFile.loadAsync(`${outputPath}/config/package-solution.json`);
          expect(packageSolution.solution.copilotComponentExposure).toEqual(['Connector', 'Agent']);

          const [manifest, agentConfig] = await Promise.all([
            JsonFile.loadAsync(`${outputPath}/copilot/manifest.json`),
            JsonFile.loadAsync(`${outputPath}/config/copilot-agent.json`)
          ]);
          expect(manifest.manifestVersion).toBe('1.29');
          expect(manifest.$schema).toContain('/teams/v1.29/');
          expect(manifest.agentConnectors).toHaveLength(1);
          expect(manifest.agentConnectors[0]).toMatchObject({
            id: expect.stringMatching(/Connector$/),
            displayName: componentName,
            toolSource: {
              remoteMcpServer: {
                mcpServerUrl: '{{TENANT_MCP_URL}}',
                authorization: { type: 'None' }
              }
            }
          });
          expect(manifest.agentConnectors[0].toolSource.remoteMcpServer).not.toHaveProperty(
            'mcpToolDescription'
          );
          expect(manifest.copilotAgents.declarativeAgents).toHaveLength(1);
          expect(manifest).not.toHaveProperty('agentSkills');
          expect(agentConfig.agents).toHaveLength(1);
          expect(agentConfig.agents[0]).not.toHaveProperty('toolDiscovery');
          expect(await FileSystem.existsAsync(`${outputPath}/copilot/mcp-tools.json`)).toBe(false);
          expect(await FileSystem.existsAsync(`${outputPath}/copilot/skills`)).toBe(false);
        } else {
          if (templateName !== 'test') {
            const packageSolution = await JsonFile.loadAsync(`${outputPath}/config/package-solution.json`);
            expect(packageSolution.solution).not.toHaveProperty('copilotComponentExposure');
          }
          expect(await FileSystem.existsAsync(`${outputPath}/copilot`)).toBe(false);
        }

        // Parse .gitignore from template
        const ignoreMatcher = await parseGitignore(templatePath);

        // Get all files from both directories for comparison
        const [scaffoldedFilesIterable, exampleFilesIterable] = await Promise.all([
          getAllFilesAsync({ dir: outputPath, ignoreMatcher }),
          getAllFilesAsync({ dir: examplePath, baseDir: examplePath, ignoreMatcher })
        ]);
        const [filteredScaffolded, filteredExample] = await Promise.all([
          filterFilesIterableAsync(scaffoldedFilesIterable),
          filterFilesIterableAsync(exampleFilesIterable)
        ]);
        filteredScaffolded.sort();
        filteredExample.sort();

        // If update mode, sync scaffolded output to the example directory
        if (UPDATE_MODE) {
          await FileSystem.ensureFolderAsync(examplePath);

          // Determine which files to delete from example (files that no longer exist in template)
          const scaffoldedSet: Set<string> = new Set(filteredScaffolded);
          await Promise.all([
            Async.forEachAsync(
              filteredExample,
              async (file) => {
                if (!scaffoldedSet.has(file)) {
                  await FileSystem.deleteFileAsync(`${examplePath}/${file}`);
                }
              },
              { concurrency: 5 }
            ),
            // Copy all scaffolded files to example directory
            Async.forEachAsync(
              filteredScaffolded,
              async (file) => {
                const content: Buffer = await FileSystem.readFileToBufferAsync(`${outputPath}/${file}`);
                await FileSystem.writeFileAsync(`${examplePath}/${file}`, content, {
                  ensureFolderExists: true
                });
              },
              { concurrency: 5 }
            )
          ]);

          console.info(`[UPDATE MODE] Synced ${templateName} to ${examplePath}`);
        } else {
          // Check that the same files exist in both directories
          expect(filteredScaffolded).toEqual(filteredExample);

          // Compare content of each file with detailed diffs
          await Async.forEachAsync(
            filteredScaffolded,
            async (file) => {
              const scaffoldedFile: string = `${outputPath}/${file}`;
              const exampleFile: string = `${examplePath}/${file}`;

              if (isBinaryFile(file)) {
                // Compare binary files as raw buffers
                try {
                  const [scaffoldedBuffer, exampleBuffer] = await Promise.all([
                    FileSystem.readFileToBufferAsync(scaffoldedFile),
                    FileSystem.readFileToBufferAsync(exampleFile)
                  ]);
                  expect(scaffoldedBuffer).toEqual(exampleBuffer);
                } catch (error) {
                  throw new Error(`Binary file mismatch in '${file}':\n${error}`);
                }
              } else {
                // Compare text files as normalized strings
                const [scaffoldedContent, exampleContent] = await Promise.all([
                  readFileContentAsync(scaffoldedFile),
                  readFileContentAsync(exampleFile)
                ]);

                // Use Jest's expect to get nice diff output
                // Add file context to the error message
                try {
                  expect(scaffoldedContent).toEqual(exampleContent);
                } catch (error) {
                  throw new Error(`File content mismatch in '${file}':\n${error}`);
                }
              }
            },
            { concurrency: 10 }
          );
        }
      }
    );
  });
});
