import * as React from 'react';
import * as ReactDOM from 'react-dom';
import { BaseSinglePageApplication } from '@microsoft/sp-single-page-application-base';

import <%= componentName.pascal %> from './components/<%= componentName.pascal %>';

export default class <%= componentName.pascal %>Spa extends BaseSinglePageApplication {
  public override render(): void {
    ReactDOM.render(React.createElement(<%= componentName.pascal %>), this.context.domElement);
  }

  protected override onDispose(): void {
    ReactDOM.unmountComponentAtNode(this.context.domElement);
  }
}
