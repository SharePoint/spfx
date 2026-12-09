jest.mock('GenericReactSpaStrings', () => ({
  Title: 'Example application',
  Description: '<script>not executable</script>',
  WelcomeLabel: 'Welcome'
}), { virtual: true });
jest.mock('./GenericReact.module.scss', () => ({}));

import * as React from 'react';
import * as ReactDOM from 'react-dom';
import GenericReact from './GenericReact';

describe('GenericReact', () => {
  it('renders localized content as text', () => {
    const root: HTMLDivElement = document.createElement('div');
    try {
      ReactDOM.render(React.createElement(GenericReact), root);
      expect(root.querySelector('h1')?.textContent).toBe('Example application');
      expect(root.textContent).toContain('<script>not executable</script>');
      expect(root.querySelector('script')).toBeNull();
    } finally {
      ReactDOM.unmountComponentAtNode(root);
    }
  });
});
