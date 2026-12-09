jest.mock('<%= componentName.pascal %>SinglePageApplicationStrings', () => ({
  Title: 'Example application',
  Description: '<script>not executable</script>',
  WelcomeLabel: 'Welcome'
}), { virtual: true });
jest.mock('../components/<%= componentName.pascal %>.module.scss', () => ({}));

import * as React from 'react';
import { flushSync } from 'react-dom';
import { createRoot, type Root } from 'react-dom/client';
import <%= componentName.pascal %> from '../components/<%= componentName.pascal %>';

describe('<%= componentName.pascal %>', () => {
  it('renders localized content as text', () => {
    const container: HTMLDivElement = document.createElement('div');
    const root: Root = createRoot(container);
    try {
      flushSync(() => root.render(React.createElement(<%= componentName.pascal %>)));
      expect(container.querySelector('h1')?.textContent).toBe('Example application');
      expect(container.textContent).toContain('<script>not executable</script>');
      expect(container.querySelector('script')).toBeNull();
    } finally {
      root.unmount();
    }
  });
});
