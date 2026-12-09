import * as React from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { BaseSinglePageApplication } from '@microsoft/sp-single-page-application-base';

import <%= componentName.pascal %> from './components/<%= componentName.pascal %>';

export default class <%= componentName.pascal %>SinglePageApplication extends BaseSinglePageApplication {
  private _root: Root | undefined;

  public override render(): void {
    this._root ??= createRoot(this.context.domElement);
    this._root.render(React.createElement(<%= componentName.pascal %>));
  }

  protected override onDispose(): void {
    this._root?.unmount();
    this._root = undefined;
  }
}
