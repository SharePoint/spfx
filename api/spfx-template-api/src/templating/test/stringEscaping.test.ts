// Copyright (c) Microsoft Corporation. All rights reserved. Licensed under the MIT license.
// See LICENSE in the project root for license information.

import { Script } from 'node:vm';
import { JsonFile } from '@rushstack/node-core-library';
import { SPFxTemplate } from '../SPFxTemplate';

describe('Data-context EJS escaping', () => {
  it('round-trips JSON and localization JavaScript string contents without HTML encoding', async () => {
    const description: string = 'Quoted "text", apostrophe\'s\\path\n<markup>& more';
    const template: SPFxTemplate = await SPFxTemplate.fromMemoryAsync(
      'fixture',
      {
        name: 'fixture',
        category: 'webpart',
        version: '1.0.0',
        spfxVersion: '1.24.1'
      },
      new Map([
        [
          'data.json',
          Buffer.from(
            '{"description":"<%= description %>","count":<%= 2 + 3 %>,"raw":<%- JSON.stringify(String(description)) %>}'
          )
        ],
        ['loc.js', Buffer.from("define(function() { return { description: '<%= description %>' }; });")],
        [
          'quoted.js',
          Buffer.from(
            'define(function() { return { description: "<%= description %>", empty: "<%= null %>", count: <%= 2 + 3 %> }; });'
          )
        ],
        ['view.html', Buffer.from('<p><%= description %></p>')]
      ])
    );
    const output = await template.renderAsync({ description });
    expect(JsonFile.parseString(String(output.files.get('data.json')?.contents)).description).toBe(
      description
    );
    const define = jest.fn();
    new Script(String(output.files.get('loc.js')?.contents)).runInNewContext({ define });
    expect(define.mock.calls[0]![0]().description).toBe(description);
    new Script(String(output.files.get('quoted.js')?.contents)).runInNewContext({ define });
    expect(define.mock.calls[1]![0]()).toEqual({ description, empty: '', count: 5 });
    expect(JsonFile.parseString(String(output.files.get('data.json')?.contents))).toEqual({
      description,
      count: 5,
      raw: description
    });
    expect(String(output.files.get('view.html')?.contents)).toContain('&lt;markup&gt;');
  });
});
