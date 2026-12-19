import { BaseSinglePageApplication } from '@microsoft/sp-single-page-application-base';
import { renderApp } from './<%= componentName.pascal %>Renderer';

export default class <%= componentName.pascal %>SinglePageApplication extends BaseSinglePageApplication {
  public override render(): void {
    renderApp(this.context.domElement);
  }

  protected override onDispose(): void {
    this.context.domElement.replaceChildren();
  }
}
