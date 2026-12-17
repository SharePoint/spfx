import * as React from 'react';
import { createRoot, type Root as ReactRoot } from 'react-dom/client';
import { BaseSinglePageApplication } from '@microsoft/sp-single-page-application-base';

import <%= componentName.pascal %>Component from './components/<%= componentName.pascal %>';

export default class <%= componentName.pascal %>SinglePageApplication extends BaseSinglePageApplication {
  private _root: ReactRoot | undefined;

  public override render(): void {
    this._root ??= createRoot(this.context.domElement);
    this._root.render(React.createElement(<%= componentName.pascal %>Component));
  }

  protected override onDispose(): void {
    this._root?.unmount();
    this._root = undefined;
  }
}
