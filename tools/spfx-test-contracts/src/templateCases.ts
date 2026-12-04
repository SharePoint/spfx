// Copyright (c) Microsoft Corporation. All rights reserved. Licensed under the MIT license.
// See LICENSE in the project root for license information.

export interface ITemplateCase {
  templateName: string;
  componentType: 'WebPart' | 'Extension' | 'AdaptiveCardExtension' | 'CopilotComponent' | 'Library';
  extensionType?: string;
  componentName: string;
  componentAlias: string;
  componentDescription: string;
}

// Authored expectations, not inferred from template manifests.
export const TEMPLATE_CASES: readonly ITemplateCase[] = [
  {
    templateName: 'library',
    componentType: 'Library',
    componentName: 'Example',
    componentAlias: 'ExampleLibrary',
    componentDescription: 'Library Description'
  },
  {
    templateName: 'webpart-minimal',
    componentType: 'WebPart',
    componentName: 'Minimal',
    componentAlias: 'Minimal',
    componentDescription: 'Minimal Web Part Description'
  },
  {
    templateName: 'webpart-noframework',
    componentType: 'WebPart',
    componentName: 'NoFramework',
    componentAlias: 'NoFramework',
    componentDescription: 'No Framework Web Part Description'
  },
  {
    templateName: 'ace-data-visualization',
    componentType: 'AdaptiveCardExtension',
    componentName: 'DataVisualization',
    componentAlias: 'DataVisualizationCard',
    componentDescription: 'DataVisualizationCard Description'
  },
  {
    templateName: 'ace-generic-card',
    componentType: 'AdaptiveCardExtension',
    componentName: 'GenericCard',
    componentAlias: 'GenericCard',
    componentDescription: 'GenericCard Description'
  },
  {
    templateName: 'ace-generic-image-card',
    componentType: 'AdaptiveCardExtension',
    componentName: 'GenericImage',
    componentAlias: 'GenericImageCard',
    componentDescription: 'GenericImageCard Description'
  },
  {
    templateName: 'ace-generic-primarytext-card',
    componentType: 'AdaptiveCardExtension',
    componentName: 'GenericPrimaryText',
    componentAlias: 'GenericPrimaryTextCard',
    componentDescription: 'GenericPrimaryTextCard Description'
  },
  {
    templateName: 'ace-search-card',
    componentType: 'AdaptiveCardExtension',
    componentName: 'Minimal',
    componentAlias: 'SearchCard',
    componentDescription: 'SearchCard Description'
  },
  {
    templateName: 'extension-application-customizer',
    componentType: 'Extension',
    extensionType: 'ApplicationCustomizer',
    componentName: 'Minimal',
    componentAlias: 'Minimal',
    componentDescription: 'ApplicationCustomizer Description'
  },
  {
    templateName: 'extension-fieldcustomizer-minimal',
    componentType: 'Extension',
    extensionType: 'FieldCustomizer',
    componentName: 'Minimal',
    componentAlias: 'Minimal',
    componentDescription: 'Minimal Description'
  },
  {
    templateName: 'extension-fieldcustomizer-noframework',
    componentType: 'Extension',
    extensionType: 'FieldCustomizer',
    componentName: 'NoFramework',
    componentAlias: 'NoFramework',
    componentDescription: 'NoFramework Description'
  },
  {
    templateName: 'extension-fieldcustomizer-react',
    componentType: 'Extension',
    extensionType: 'FieldCustomizer',
    componentName: 'ReactFieldCustomizer',
    componentAlias: 'ReactFieldCustomizerFieldCustomizer',
    componentDescription: 'ReactFieldCustomizer Description'
  },
  {
    templateName: 'extension-formcustomizer-noframework',
    componentType: 'Extension',
    extensionType: 'FormCustomizer',
    componentName: 'NoFramework',
    componentAlias: 'NoFramework',
    componentDescription: 'NoFramework Description'
  },
  {
    templateName: 'extension-formcustomizer-react',
    componentType: 'Extension',
    extensionType: 'FormCustomizer',
    componentName: 'ReactFormCustomizer',
    componentAlias: 'ReactFormCustomizerFormCustomizer',
    componentDescription: 'ReactFormCustomizer Description'
  },
  {
    templateName: 'extension-listviewcommandset',
    componentType: 'Extension',
    extensionType: 'ListViewCommandSet',
    componentName: 'Minimal',
    componentAlias: 'Minimal',
    componentDescription: 'Minimal Description'
  },
  {
    templateName: 'extension-search-query-modifier',
    componentType: 'Extension',
    extensionType: 'SearchQueryModifier',
    componentName: 'Minimal',
    componentAlias: 'Minimal',
    componentDescription: 'Minimal Description'
  },
  {
    templateName: 'webpart-react',
    componentType: 'WebPart',
    componentName: 'Minimal',
    componentAlias: 'Minimal',
    componentDescription: 'Minimal Web Part Description'
  },
  {
    templateName: 'copilot-component-minimal',
    componentType: 'CopilotComponent',
    componentName: 'Minimal',
    componentAlias: 'Minimal',
    componentDescription: 'Minimal CopilotComponent Description'
  },
  {
    templateName: 'copilot-component-noframework',
    componentType: 'CopilotComponent',
    componentName: 'NoFramework',
    componentAlias: 'NoFramework',
    componentDescription: 'No Framework CopilotComponent Description'
  },
  {
    templateName: 'copilot-component-react',
    componentType: 'CopilotComponent',
    componentName: 'Sample',
    componentAlias: 'Sample',
    componentDescription: 'React CopilotComponent Description'
  }
];
