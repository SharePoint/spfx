# SPFx Template Development

Follow the style guide at [common/docs/template-style-guide.md](../common/docs/template-style-guide.md).

## Built-in context variables

Every template automatically receives 10 built-in variables from `buildBuiltInContext()` — templates do **not** need to declare these anywhere. The variables are:

| Variable | Description | Example |
|----------|-------------|---------|
| `componentName` | Display name | "Hello World" |
| `componentAlias` | Manifest alias (defaults to componentName) | "Hello World" |
| `componentDescription` | Description (defaults to "{name} description") | "Hello World description" |
| `libraryName` | npm package name | "@contoso/hello-world" |
| `solution_name` | Hyphen-cased solution folder name | "hello-world" |
| `spfxVersion` | SPFx version from template manifest | "1.24.0" |
| `spfxVersionForBadgeUrl` | Version with hyphens escaped for shields.io | "1.24.0" |
| `componentId` | Component GUID | random or deterministic in CI |
| `featureId` | Feature GUID | random or deterministic in CI |
| `solutionId` | Solution GUID | random or deterministic in CI |

Every string value is also wrapped with casing helpers: `.camel`, `.pascal`, `.hyphen`, `.allCaps`.

## Key rules for AI agents working on templates

- Templates use EJS syntax (`<%= variableName %>`)
- Use the correct variable case: `.allCaps` for registry IDs, `.hyphen` for bundle keys, `.pascal` for class names and localization modules, `.camel` for folder names and CSS classes
- Use `componentDescription` for user descriptions — never generic placeholder text
- Use `"<%- escapeJsonString(value) %>"` for raw names, aliases, descriptions and library names in JSON strings or localization values
- Keep ordinary `<%=` interpolation for generated UUIDs and normalized casing variants
- Templates using `escapeJsonString` declare `"minimumEngineVersion": "0.1.0-pre.5"`; publish that engine before catalog promotion
- Use `spfxVersion` for SDK version references, with `escapeJsonString` inside JSON strings; package bumps are automated
- Never hand-edit examples — edit the template and regenerate
- Reference implementation: `webpart-minimal`
