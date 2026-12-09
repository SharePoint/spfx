import { renderApp } from './renderApp';

describe(renderApp.name, () => {
  it('replaces previous content and renders localized content as text', () => {
    const root: HTMLDivElement = document.createElement('div');
    const strings: I<%= componentName.pascal %>SpaStrings = {
      Title: 'Example application',
      Description: '<script>not executable</script>',
      WelcomeLabel: 'Welcome'
    };
    renderApp(root, strings, 'application');
    renderApp(root, strings, 'application');
    expect(root.querySelectorAll('section')).toHaveLength(1);
    expect(root.querySelector('h1')?.textContent).toBe(strings.Title);
    expect(root.textContent).toContain(strings.Description);
    expect(root.querySelector('script')).toBeNull();
  });
});
