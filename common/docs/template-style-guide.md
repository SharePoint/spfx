# Template Style Guide

This guide covers naming conventions, variable usage, and code quality standards for SPFx templates and their generated examples.

## Template Variable Reference

Built-in template variables are provided automatically by `buildBuiltInContext()` in the API package:

```json
{
  "context": {
    "spfxVersion": "1.23.2"
  }
}
```

Every string value in the render context is automatically wrapped with casing helpers. Access any casing via dot notation:

| Syntax | Case | Use for | Example |
|--------|------|---------|---------|
| `componentName` | original | Display titles in manifests (via `toString()`) | "Generic Card" |
| `componentName.camel` | camelCase | Folder names, CSS classes, file-path segments | "genericCard" |
| `componentName.pascal` | PascalCase | Class names, localization module keys, file names | "GenericCard" |
| `componentName.hyphen` | hyphen-case | Bundle IDs in config.json, deploy containers, webpack chunk names | "generic-card" |
| `componentName.allCaps` | UPPER_SNAKE_CASE | ACE view/quick-view registry IDs, string constants | "GENERIC_CARD" |
| `libraryName` | original | Package name (via `toString()`) | "@spfx-template/generic-card" |
| `componentDescription` | — | User-provided description | User's text |
| `spfxVersion` | — | SPFx framework version | "1.23.2" |

The same casing helpers are available on **any** string context variable — e.g. `componentAlias.pascal`, `libraryName.hyphen`, etc.

If you need a custom transformation, use inline EJS: `<%= componentName.toString().replace(/[^A-Z0-9]/gi, '') %>`

## JSON String Escaping

Use the shared `escapeJsonString(value)` helper for raw user-provided text inside JSON strings:
`componentName`, `componentAlias`, `componentDescription`, and `libraryName`, including when embedded in
paths. It accepts raw strings and auto-wrapped context values:

```json
{
  "name": "<%- escapeJsonString(libraryName) %>",
  "alias": "<%- escapeJsonString(componentAlias) %>WebPart",
  "description": "<%- escapeJsonString(componentDescription) %>",
  "id": "<%= solutionId %>",
  "entrypoint": "./lib/<%= componentName.pascal %>.js"
}
```

Keep surrounding double quotes and use raw EJS output (`<%-`); `<%=` applies HTML escaping, which is not
correct for JSON. Do not repeat `JSON.stringify(...).slice(1, -1)` in templates. The helper returns just
the escaped string contents, so unrendered templates remain parseable by the JSON formatter.

The helper also escapes apostrophes, so it is valid inside either quote style in JavaScript localization
strings. Do not use it for HTML, Markdown, or identifiers.

Generated UUIDs (`componentId`, `featureId`, `solutionId`) and normalized casing variants (`.camel`,
`.pascal`, `.hyphen`, `.allCaps`) do not need escaping; keep ordinary `<%=` interpolation for those.
Although a valid npm package name does not need JSON escaping, `libraryName` is currently passed through
without npm-name validation, so retain escaping for it. Escaping does not make an invalid package name valid.

Templates using this helper declare `"minimumEngineVersion": "0.1.0-pre.5"`, the first compatible engine
release. Keep this guard in the template manifest so older tooling receives upgrade guidance for local
sources and explicit branch selections as well as runtime catalogs.
Publish the compatible CLI/API engine before promoting helper-dependent templates to `version/latest`,
`version/next`, or a named runtime catalog. Package versions are bumped by the automated release
pipeline; do not manually bump them or the lockstep policy in a feature PR.

## Naming Conventions

### String literal IDs — ALL_CAPS

Common locations: AdaptiveCardExtension view IDs, FormCustomizer/FieldCustomizer component IDs, any `public static readonly` string constants.

```typescript
// Correct
public static readonly GENERICCARD_CARD_VIEW = 'GENERICCARD_CARD_VIEW';

// Wrong — mixed case
public static readonly GenericCard_CARD_VIEW = 'GenericCard_CARD_VIEW';
```

### Bundle identifiers — hyphen-case

Used in `config/config.json` bundle keys, `config/deploy-azure-storage.json` containers, and webpack chunk names.

```json
// Correct — config.json bundle key
"<%= componentName.hyphen %>-web-part": { ... }

// Wrong — camelCase in bundle key
"<%= componentName.camel %>WebPart": { ... }
```

### Localization modules — PascalCase

Localization module names in `config.json` `localizedResources` and `loc/*.d.ts` `declare module` statements use `.pascal`.

```json
// Correct
"<%= componentName.pascal %>WebPartStrings": "lib/webparts/<%= componentName.camel %>WebPart/loc/{locale}.js"
```

### TypeScript identifiers — camelCase / PascalCase

Use `componentName.camel` for instances and `componentName.pascal` for class names.

## Description Placeholders

Use `componentDescription` for user-provided descriptions. Never leave generic placeholder text like "Short summary of your web part" or "Add your description here".

Note the distinction:
- **`componentDescription`** — user-provided component description (from CLI input)
- **`propertyPaneDescription`** — specific UI text for the property pane header

In templates:

```markdown
# <%= componentName %>

## Summary

<%= componentDescription %>
```

In localization files:

```javascript
// Correct
PropertyPaneDescription: "<%- escapeJsonString(componentDescription) %>",

// Wrong — generic text
PropertyPaneDescription: 'Description for property pane',
```

## Version Management

Always use the `spfxVersion` variable — never hardcode SDK version numbers. Escape it with
`escapeJsonString` inside JSON strings: the current SemVer validator accepts surrounding whitespace
without normalizing the stored value, including tabs and newlines that require escaping. Ordinary
checked-in versions do not need escaping, but this protects accepted template metadata.
For shields.io badge
URLs, use `spfxVersionForBadgeUrl` instead, which escapes hyphens so the badge renders correctly
for prerelease versions like `1.23.0-beta.0`.

```json
"@microsoft/sp-core-library": "~<%- escapeJsonString(spfxVersion) %>"
```

In README badges (use `spfxVersionForBadgeUrl` to escape hyphens for shields.io):

```markdown
![version](https://img.shields.io/badge/version-<%= spfxVersionForBadgeUrl %>-blue)
```

In `package-solution.json`:

```json
"version": "<%- escapeJsonString(spfxVersion) %>.0"
```

In rendered examples, all SPFx dependencies within a `package.json` must use the same version — no mixed versions.

## Code Quality

- 2-space indentation (matches SPFx generator defaults)
- No extra blank lines between imports and class declarations
- Remove trailing whitespace
- Files end with a single newline

## Rendered Examples

After a template is scaffolded, the generated example must not contain:

- Raw EJS template syntax (`<%= %>`)
- Placeholder text like "Short summary of your web part" or "Description goes here"
- `undefined` in version strings or other fields
- Mixed SPFx dependency versions

Example READMEs should have real content: a component name header, an actual summary, and a correct version badge.

## Pre-Submit Checklist

- [ ] String literal IDs use ALL_CAPS
- [ ] Bundle IDs use `.hyphen`, localization modules use `.pascal`
- [ ] README uses `<%= componentDescription %>` placeholder
- [ ] Raw text in JSON strings uses `escapeJsonString` with raw EJS output and double quotes
- [ ] Generated UUIDs and normalized identifiers retain ordinary interpolation
- [ ] Templates declare the minimum engine version required by their helpers
- [ ] Localization files use description placeholders
- [ ] SDK version references use `spfxVersion`, with `escapeJsonString` inside JSON strings
- [ ] No "undefined" strings in generated output
- [ ] No template syntax (`<%= %>`) remains in rendered examples
- [ ] SPFx solution examples include `_phase:build`, `_phase:test`, and `_phase:package-solution` scripts
- [ ] No extra blank lines
- [ ] Generated example matches template output exactly

## Troubleshooting

- **Which variable to use?** Check `ISPFxBuiltInContext` in `SPFxBuiltInContext.ts`
- **How to format a specific identifier?** Look at existing working templates
- **Incorrect casing in example IDs?** Fix the template, not the example
- **Template syntax in rendered example?** Regenerate from the template
- **Version mismatches?** Check template.json `spfxVersion` variable

When in doubt, consult the `webpart-minimal` template as the reference implementation.
