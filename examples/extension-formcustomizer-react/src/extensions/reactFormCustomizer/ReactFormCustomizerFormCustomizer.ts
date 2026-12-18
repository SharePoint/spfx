import * as React from 'react';
import { createRoot, type Root as ReactRoot } from 'react-dom/client';

import { Log } from '@microsoft/sp-core-library';
import {
  BaseFormCustomizer
} from '@microsoft/sp-listview-extensibility';

import ReactFormCustomizerComponent, { IReactFormCustomizerProps } from './components/ReactFormCustomizer';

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
  private _root: ReactRoot | undefined;

  public onInit(): Promise<void> {
    // Add your custom initialization to this method. The framework will wait
    // for the returned promise to resolve before rendering the form.
    Log.info(LOG_SOURCE, 'Activated ReactFormCustomizerFormCustomizer with properties:');
    Log.info(LOG_SOURCE, JSON.stringify(this.properties, undefined, 2));
    return Promise.resolve();
  }

  public render(): void {
    // Use this method to perform your custom rendering.
    const componentElement: React.ReactElement<IReactFormCustomizerProps> =
      React.createElement(ReactFormCustomizerComponent, {
        context: this.context,
        displayMode: this.displayMode,
        onSave: this._onSave,
        onClose: this._onClose
       } as IReactFormCustomizerProps);

    this._root ??= createRoot(this.domElement);
    this._root.render(componentElement);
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
