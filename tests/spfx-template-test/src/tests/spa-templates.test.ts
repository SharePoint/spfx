// Copyright (c) Microsoft Corporation. All rights reserved. Licensed under the MIT license.
// See LICENSE in the project root for license information.

import {
  buildBuiltInContext,
  SPFxTemplate,
  type ISPFxBuiltInContext,
  type TemplateOutput
} from '@microsoft/spfx-template-api';
import { JsonFile } from '@rushstack/node-core-library';

import { TEMPLATES_DIR } from './constants';

describe('SinglePageApplication template contract', () => {
  it.each(['spa-generic-react', 'spa-generic-noframework'])(
    'renders %s for the existing standalone lifecycle without host coupling',
    async (templateName) => {
      const template: SPFxTemplate = await SPFxTemplate.fromFolderAsync(`${TEMPLATES_DIR}/${templateName}`);
      const description: string = 'A "quoted" description\nwith <markup> & text';
      const context: ISPFxBuiltInContext = buildBuiltInContext(
        {
          componentName: 'Sample Application',
          componentAlias: 'SampleApplication',
          componentDescription: description,
          libraryName: '@test/sample-application',
          solutionName: 'sample-application',
          spfxVersion: template.spfxVersion
        },
        { ciMode: true }
      );
      const output: TemplateOutput = await template.renderAsync({ ...context });
      const manifest: { id: string; componentType: string; description: { default: string } } =
        JsonFile.parseString(output.read('src/sample-application-spa.manifest.json')!.toString());
      expect(manifest).toMatchObject({
        id: context.componentId,
        componentType: 'SinglePageApplication',
        title: { default: 'Sample Application' },
        description: { default: description }
      });
      expect(manifest).not.toHaveProperty('supportedHosts');
      expect(manifest).not.toHaveProperty('preconfiguredEntries');

      const packageJson: {
        dependencies: Record<string, string>;
        devDependencies: Record<string, string>;
        scripts: Record<string, string>;
      } = JsonFile.parseString(output.read('package.json')!.toString());
      expect(packageJson.dependencies['@microsoft/sp-single-page-application-base']).toBe(
        template.spfxVersion
      );
      expect(packageJson.dependencies['@microsoft/sp-core-library']).toBe(template.spfxVersion);
      expect(packageJson.dependencies['@microsoft/sp-component-base']).toBe(template.spfxVersion);
      expect(packageJson.devDependencies['@microsoft/sp-module-interfaces']).toBe(template.spfxVersion);
      expect(packageJson.devDependencies['@microsoft/spfx-web-build-rig']).toBe(template.spfxVersion);
      expect(Object.keys(packageJson.scripts).some((name) => name.startsWith('_phase:'))).toBe(false);

      const serve: { initialPage: string } = JsonFile.parseString(
        output.read('config/serve.json')!.toString()
      );
      const launchUrl: URL = new URL(serve.initialPage);
      expect(launchUrl.pathname).toBe('/_layouts/15/PortableComponent.aspx');
      expect(launchUrl.searchParams.get('componentType')).toBe('SinglePageApplication');
      expect(launchUrl.searchParams.get('componentId')).toBe(manifest.id);
      expect(Array.from(launchUrl.searchParams.keys()).sort()).toEqual(['componentId', 'componentType']);

      const solution: { solution: { metadata: { shortDescription: { default: string } } } } =
        JsonFile.parseString(output.read('config/package-solution.json')!.toString());
      expect(solution.solution.metadata.shortDescription.default).toBe(description);
      expect(output.read('src/loc/en-us.js')!.toString()).toContain(
        `Description: ${JSON.stringify(description)}`
      );

      for (const [file, entry] of output.files) {
        expect(file).not.toMatch(/copilot|enterprise|\{|\}/i);
        expect(entry.contents.toString()).not.toMatch(
          /<%|copilot|enterprise|@msinternal\/|sp-webpart-base|sp-application-base|SharePointFullPage|BaseClientSideWebPart|dev\.azure\.com|pkgs\.visualstudio\.com/i
        );
      }

      const repeated: TemplateOutput = await template.renderAsync({ ...context });
      expect(Array.from(repeated.files)).toEqual(Array.from(output.files));
    }
  );
});
