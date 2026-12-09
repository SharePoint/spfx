import { BaseSinglePageApplication } from '@microsoft/sp-single-page-application-base';
import * as strings from '<%= componentName.pascal %>SpaStrings';
import { renderApp } from './renderApp';
import styles from './<%= componentName.pascal %>Spa.module.scss';

export default class <%= componentName.pascal %>Spa extends BaseSinglePageApplication {
  public override render(): void {
    renderApp(this.context.domElement, strings, styles.<%= componentName.camel %>);
  }

  protected override onDispose(): void {
    this.context.domElement.replaceChildren();
  }
}
