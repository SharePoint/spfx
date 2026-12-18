jest.mock('<%= componentName.pascal %>SinglePageApplicationStrings', () => ({
  Title: 'Example application',
  Description: '<script>not executable</script>',
  WelcomeLabel: 'Welcome'
}), { virtual: true });
jest.mock('../components/<%= componentName.pascal %>.module.scss', () => ({}));

import * as React from 'react';
import { flushSync } from 'react-dom';
import { createRoot, type Root as ReactRoot } from 'react-dom/client';
import <%= componentName.pascal %>Component from '../components/<%= componentName.pascal %>';

describe('<%= componentName.pascal %>', () => {
  it('renders localized content as text', () => {
    const container: HTMLDivElement = document.createElement('div');
    const reactRoot: ReactRoot = createRoot(container);
    try {
      flushSync(() => reactRoot.render(React.createElement(<%= componentName.pascal %>Component)));
      expect(container.querySelector('h1')?.textContent).toBe('Example application');
      expect(container.textContent).toContain('<script>not executable</script>');
      expect(container.querySelector('script')).toBeNull();
    } finally {
      reactRoot.unmount();
    }
  });
});
