jest.mock('<%= componentName.pascal %>SpaStrings', () => ({
  Title: 'Example application',
  Description: '<script>not executable</script>',
  WelcomeLabel: 'Welcome'
}), { virtual: true });
jest.mock('./<%= componentName.pascal %>.module.scss', () => ({}));

import * as React from 'react';
import * as ReactDOM from 'react-dom';
import <%= componentName.pascal %> from './<%= componentName.pascal %>';

describe('<%= componentName.pascal %>', () => {
  it('renders localized content as text', () => {
    const root: HTMLDivElement = document.createElement('div');
    try {
      ReactDOM.render(React.createElement(<%= componentName.pascal %>), root);
      expect(root.querySelector('h1')?.textContent).toBe('Example application');
      expect(root.textContent).toContain('<script>not executable</script>');
      expect(root.querySelector('script')).toBeNull();
    } finally {
      ReactDOM.unmountComponentAtNode(root);
    }
  });
});
