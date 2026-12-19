import { BaseSinglePageApplication } from '@microsoft/sp-single-page-application-base';
import { renderApp } from './GenericNoFrameworkRenderer';

export default class GenericNoFrameworkSinglePageApplication extends BaseSinglePageApplication {
  public override render(): void {
    renderApp(this.context.domElement);
  }

  protected override onDispose(): void {
    this.context.domElement.replaceChildren();
  }
}
