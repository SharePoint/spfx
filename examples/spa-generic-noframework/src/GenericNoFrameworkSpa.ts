import { BaseSinglePageApplication } from '@microsoft/sp-single-page-application-base';
import * as strings from 'GenericNoFrameworkSpaStrings';
import { renderApp } from './renderApp';
import styles from './GenericNoFrameworkSpa.module.scss';

export default class GenericNoFrameworkSpa extends BaseSinglePageApplication {
  public override render(): void {
    renderApp(this.context.domElement, strings, styles.genericNoFramework);
  }

  protected override onDispose(): void {
    this.context.domElement.replaceChildren();
  }
}
