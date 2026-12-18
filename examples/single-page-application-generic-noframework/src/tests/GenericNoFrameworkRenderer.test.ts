jest.mock('GenericNoFrameworkSinglePageApplicationStrings', () => ({
  Title: 'Example application',
  Description: '<script>not executable</script>',
  WelcomeLabel: 'Welcome'
}), { virtual: true });
jest.mock('../GenericNoFrameworkSinglePageApplication.module.scss', () => ({ genericNoFramework: 'application' }));

import { renderApp } from '../GenericNoFrameworkRenderer';

describe(renderApp.name, () => {
  it('replaces previous content and renders localized content as text', () => {
    const root: HTMLDivElement = document.createElement('div');
    renderApp(root);
    renderApp(root);
    expect(root.querySelectorAll('section')).toHaveLength(1);
    expect(root.querySelector('section')?.className).toBe('application');
    expect(root.querySelector('h1')?.textContent).toBe('Example application');
    expect(root.textContent).toContain('<script>not executable</script>');
    expect(root.querySelector('script')).toBeNull();
  });
});
