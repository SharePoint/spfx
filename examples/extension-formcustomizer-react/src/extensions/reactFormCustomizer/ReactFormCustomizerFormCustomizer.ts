import * as React from 'react';
import * as ReactDOM from 'react-dom/client';

import { Log } from '@microsoft/sp-core-library';
import {
  BaseFormCustomizer
} from '@microsoft/sp-listview-extensibility';

import ReactFormCustomizer, { IReactFormCustomizerProps } from './components/ReactFormCustomizer';

/**
 * If your form customizer uses the ClientSideComponentProperties JSON input,
 * it will be deserialized into the BaseExtension.properties object.
 * You can define an interface to describe it.
 */
export interface IReactFormCustomizerFormCustomizerProperties {
  // This is an example; replace with your own property
  sampleText?: string;
}

const LOG_SOURCE: string = 'ReactFormCustomizerFormCustomizer';
export default class ReactFormCustomizerFormCustomizer
  extends BaseFormCustomizer<IReactFormCustomizerFormCustomizerProperties> {

  private _root: ReactDOM.Root | undefined;

  public onInit(): Promise<void> {
    // Add your custom initialization to this method. The framework will wait
    // for the returned promise to resolve before rendering the form.
    Log.info(LOG_SOURCE, 'Activated ReactFormCustomizerFormCustomizer with properties:');
    Log.info(LOG_SOURCE, JSON.stringify(this.properties, undefined, 2));
    return Promise.resolve();
  }

  public render(): void {
    // Use this method to perform your custom rendering.
    // Use a generic local name because the camel-cased component name could be a reserved keyword.
    const element: React.ReactElement<IReactFormCustomizerProps> =
      React.createElement(ReactFormCustomizer, {
        context: this.context,
        displayMode: this.displayMode,
        onSave: this._onSave,
        onClose: this._onClose
       } as IReactFormCustomizerProps);

    this._root ??= ReactDOM.createRoot(this.domElement);
    this._root.render(element);
  }

  public onDispose(): void {
    // This method should be used to free any resources that were allocated during rendering.
    this._root?.unmount();
    this._root = undefined;
    super.onDispose();
  }

  private _onSave = (): void => {
    // You MUST call this.formSaved() after you save the form.
    this.formSaved();
  }

  private _onClose =  (): void => {
    // You MUST call this.formClosed() after you close the form.
    this.formClosed();
  }
}
