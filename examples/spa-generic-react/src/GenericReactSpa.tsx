import * as React from 'react';
import * as ReactDOM from 'react-dom';
import { BaseSinglePageApplication } from '@microsoft/sp-single-page-application-base';

import GenericReact from './components/GenericReact';

export default class GenericReactSpa extends BaseSinglePageApplication {
  public override render(): void {
    ReactDOM.render(React.createElement(GenericReact), this.context.domElement);
  }

  protected override onDispose(): void {
    ReactDOM.unmountComponentAtNode(this.context.domElement);
  }
}
