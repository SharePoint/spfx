import * as React from 'react';
import { createRoot, type Root } from 'react-dom/client';

import { Log } from '@microsoft/sp-core-library';
import {
  BaseFieldCustomizer,
  type IFieldCustomizerCellEventParameters
} from '@microsoft/sp-listview-extensibility';

import * as strings from 'ReactFieldCustomizerFieldCustomizerStrings';
import ReactFieldCustomizer, { IReactFieldCustomizerProps } from './components/ReactFieldCustomizer';

/**
 * If your field customizer uses the ClientSideComponentProperties JSON input,
 * it will be deserialized into the BaseExtension.properties object.
 * You can define an interface to describe it.
 */
export interface IReactFieldCustomizerFieldCustomizerProperties {
  // This is an example; replace with your own property
  sampleText?: string;
}

const LOG_SOURCE: string = 'ReactFieldCustomizerFieldCustomizer';

export default class ReactFieldCustomizerFieldCustomizer
  extends BaseFieldCustomizer<IReactFieldCustomizerFieldCustomizerProperties> {
  private readonly _rootsByCell: WeakMap<HTMLElement, Root> = new WeakMap<HTMLElement, Root>();

  public onInit(): Promise<void> {
    // Add your custom initialization to this method.  The framework will wait
    // for the returned promise to resolve before firing any BaseFieldCustomizer events.
    Log.info(LOG_SOURCE, 'Activated ReactFieldCustomizerFieldCustomizer with properties:');
    Log.info(LOG_SOURCE, JSON.stringify(this.properties, undefined, 2));
    Log.info(LOG_SOURCE, `The following string should be equal: "ReactFieldCustomizerFieldCustomizer" and "${strings.Title}"`);
    return Promise.resolve();
  }

  public onRenderCell(event: IFieldCustomizerCellEventParameters): void {
    // Use this method to perform your custom cell rendering.
    const text: string = `${this.properties.sampleText}: ${event.fieldValue}`;

    const reactFieldCustomizer: React.ReactElement<IReactFieldCustomizerProps> =
      React.createElement(ReactFieldCustomizer, { text } as IReactFieldCustomizerProps);

    let root: Root | undefined = this._rootsByCell.get(event.domElement);
    if (root === undefined) {
      root = createRoot(event.domElement);
      this._rootsByCell.set(event.domElement, root);
    }

    root.render(reactFieldCustomizer);
  }

  public onDisposeCell(event: IFieldCustomizerCellEventParameters): void {
    // This method should be used to free any resources that were allocated during rendering.
    // For example, if your onRenderCell() rendered a React root, then you should
    // unmount it here.
    const root: Root | undefined = this._rootsByCell.get(event.domElement);
    root?.unmount();
    this._rootsByCell.delete(event.domElement);
    super.onDisposeCell(event);
  }
}
