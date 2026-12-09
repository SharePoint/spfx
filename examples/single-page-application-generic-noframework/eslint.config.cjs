const spfx = require('@microsoft/eslint-config-spfx/lib/flat-profiles/default');

module.exports = [
  ...spfx,
  { ignores: ['sharepoint/solution/**'] },
  {
    files: ['**/*.ts', '**/*.tsx'],
    languageOptions: { parserOptions: { tsconfigRootDir: __dirname } }
  }
];
