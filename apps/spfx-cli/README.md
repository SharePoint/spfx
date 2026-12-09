# @microsoft/spfx-cli

> **Pre-release:** APIs and commands may change before the stable 1.0 release.

The official CLI for scaffolding [SharePoint Framework (SPFx)](https://aka.ms/spfx) projects.

```bash
npm install -g @microsoft/spfx-cli
```

**Requires Node.js `>=22.14.0 <23.0.0`, `>=24.12.0 <25.0.0`, or `>=26.0.0 <27.0.0`**

---

## Quick start

```bash
spfx create \
  --template webpart-react \
  --library-name my-spfx-library \
  --component-name "Hello World"
```

This downloads the `webpart-react` template from the [SharePoint/spfx](https://github.com/SharePoint/spfx) template repository and scaffolds a React-based web part into a `hello-world` subfolder.

---

## `spfx create`

Scaffolds a new SPFx component. Templates are pulled from the [SharePoint/spfx](https://github.com/SharePoint/spfx) GitHub repository by default.

### Required flags

| Flag | Description |
|------|-------------|
| `--template NAME` | Template to use (see [Templates](#templates) below) |
| `--component-name NAME` | Display name of the component (e.g. `"Hello World"`) |

### Optional flags

| Flag | Default | Description |
|------|---------|-------------|
| `--target-dir PATH` | `./<solution-name>` | Directory to scaffold into (derived from solution name when omitted) |
| `--solution-name NAME` | hyphen-cased component name | SharePoint solution name |
| `--library-name NAME` | solution name | npm library name for the component (e.g. `my-spfx-lib`) |
| `--component-alias ALIAS` | same as `--component-name` | Short identifier for the component |
| `--component-description TEXT` | `"<name> description"` | Component description string |
| `--spfx-version VERSION` | `version/next` for the official single-page application templates; otherwise `version/latest` | SPFx version to use; resolves to the `version/<VERSION>` branch (e.g. `1.22`, `1.23-rc.0`). Overrides any branch in `--template-url`. |
| `--template-url URL` | `https://github.com/SharePoint/spfx` | Custom GitHub template repository |
| `--local-source PATH` | — | Path to a local template folder (repeatable) |
| `--remote-source URL` | — | Public GitHub repo to include as an additional template source (repeatable) |
| `--package-manager {npm,pnpm,yarn,none}` | `none` | Package manager to use for dependency installation after scaffolding. For existing projects (detected via `.spfx-scaffold.jsonl`), the previously recorded package manager is used; if a different value is specified it is overridden with a warning |

### Environment variables

| Variable | Description |
|----------|-------------|
| `SPFX_TEMPLATE_REPO_URL` | Equivalent to `--template-url` |
| `GITHUB_TOKEN` | GitHub personal access token — required for GitHub Enterprise hosts, also works for private repos on github.com |
| `SPFX_CI_MODE=1` | Internal/testing-only: produces deterministic UUIDs for CI; not shown in `--help`; subject to change |

---

## `spfx list-templates`

Lists all available templates from configured sources. The default GitHub source is always included; use `--local-source` and `--remote-source` to add more.

```bash
spfx list-templates
```

### Optional flags

| Flag | Default | Description |
|------|---------|-------------|
| `--spfx-version VERSION` | `version/latest` branch | Branch/tag in the default template repo to use (e.g. `1.22`, `1.23-rc.0`) |
| `--template-url URL` | `https://github.com/SharePoint/spfx` | Custom GitHub template repository (default source) |
| `--local-source PATH` | — | Path to a local template folder to include (repeatable) |
| `--remote-source URL` | — | Additional public GitHub repo to include as a template source (repeatable) |

### Environment variables

| Variable | Description |
|----------|-------------|
| `SPFX_TEMPLATE_REPO_URL` | Equivalent to `--template-url` |
| `GITHUB_TOKEN` | GitHub personal access token — required for GitHub Enterprise hosts, also works for private repos on github.com |

### Examples

Include a local template folder alongside the default source:

```bash
spfx list-templates --local-source ./my-templates
```

Include an additional GitHub repository:

```bash
spfx list-templates --remote-source https://github.com/my-org/my-templates
```

Target a specific SPFx version branch:

```bash
spfx list-templates --spfx-version 1.22
```

---

## Templates

Templates are fetched at runtime from the [SharePoint/spfx](https://github.com/SharePoint/spfx) GitHub repository. Templates in this branch target **SPFx 1.24.2**. Use `--spfx-version` to target a specific release branch (e.g. `--spfx-version 1.22` resolves to the `version/1.22` branch), or `--local-source` to use templates from disk.

These templates require CLI/API **0.1.0-pre.5** or newer for shared JSON-string escaping.
Quotes, backslashes, line breaks, and other JSON-sensitive characters are preserved in generated JSON
strings. Older tooling reports the minimum engine requirement before rendering, including for
`--local-source` and explicit development-branch selections.

### Catalog and branch selection

The CLI npm version and the template catalog are separate: the CLI's package version
does not determine the SPFx SDK version. The selected catalog supplies the templates
and their SDK versions.

When creating `single-page-application-generic-react` or `single-page-application-generic-noframework`
from the official repository, the CLI defaults to the preview catalog (`version/next`).
This default is temporary while single-page applications are in preview.
Custom repositories, local templates, and additional remote sources retain their normal source selection.
Other templates and `list-templates` continue to default to the stable catalog (`version/latest`).

For the primary GitHub source, selection precedence is:

1. `--spfx-version VERSION`, which selects `version/VERSION` (or uses the value unchanged if it already starts with `version/`).
2. A branch in `--template-url` (or `SPFX_TEMPLATE_REPO_URL`), such as `/tree/main`.
3. The default described above.

**URL limitation:** `/tree/` supports only a branch name without slashes.
`--template-url https://github.com/SharePoint/spfx/tree/main` selects the development branch,
not the stable catalog. `/tree/version/latest` and `/tree/version/next` do **not** select
those catalogs: the CLI reads only `version`, which results in a 404 for the official repository.
Use `--spfx-version latest` or `--spfx-version next` instead:

```bash
# List the stable catalog, even when create would default to preview
spfx list-templates --spfx-version latest

# Discover preview templates
spfx list-templates --spfx-version next

# Explicitly select preview when creating a project
spfx create --template single-page-application-generic-react --component-name "My Application" --spfx-version next
```

The selected branch or tag must contain the requested template. Publishing the CLI
does not add templates to `version/next`; the catalog must be updated separately.

### Web Parts

| Name | Description |
|------|-------------|
| `webpart-minimal` | Bare-bones web part, no UI framework |
| `webpart-noframework` | Full web part scaffold, no UI framework |
| `webpart-react` | Web part with React and Fluent UI |

### Single-Page Applications

| Name | Description |
|------|-------------|
| `spa-generic-react` | Generic React SPFx SinglePageApplication |
| `spa-generic-noframework` | Generic HTML/CSS SPFx SinglePageApplication |

Both templates extend `BaseSinglePageApplication` with a `SinglePageApplication` manifest and the existing standalone
host lifecycle. The generated `config/serve.json` selects the app through `PortableComponent.aspx` query parameters.
Shorter web-root query-only launch requires separately deployed host support; the CLI does not implement routing,
provision pages, generate a web-part/Application wrapper, or change the site's default application.

**Beta SDK prerequisite:** installation requires `1.25.0-beta.0` of the SPA runtime, schema/interfaces, and rig/plugins
in your npm registry.
SPFx 1.24.1 is incompatible. Use an updated CLI/template API that recognizes the `spa` category, plus a compatible tenant.

```bash
spfx create --template spa-generic-react --library-name my-spa --component-name "My Application"
spfx create --template spa-generic-noframework --library-name my-spa --component-name "My Application"
```

### Extensions

| Name | Description |
|------|-------------|
| `extension-application-customizer` | Application Customizer |
| `extension-fieldcustomizer-minimal` | Field Customizer, no UI framework (minimal) |
| `extension-fieldcustomizer-noframework` | Field Customizer, no UI framework |
| `extension-fieldcustomizer-react` | Field Customizer with React |
| `extension-formcustomizer-noframework` | Form Customizer, no UI framework |
| `extension-formcustomizer-react` | Form Customizer with React |
| `extension-listviewcommandset` | List View Command Set |
| `extension-search-query-modifier` | Search Query Modifier |

### Adaptive Card Extensions

| Name | Description |
|------|-------------|
| `ace-data-visualization` | Data Visualization card |
| `ace-generic-card` | Generic card |
| `ace-generic-image-card` | Generic image card |
| `ace-generic-primarytext-card` | Generic primary text card |
| `ace-search-card` | Search card |

### Copilot Components

| Name | Description |
|------|-------------|
| `copilot-component-minimal` | Bare-bones Copilot Component, no UI framework |
| `copilot-component-noframework` | No-framework Copilot Component (HTML/CSS) with theming and localization |
| `copilot-component-react` | React-based Copilot Component using Fluent UI, Microsoft Graph, and SharePoint REST |

### Other

| Name | Description |
|------|-------------|
| `library` | Shared SPFx library component |

---

## More examples

Scaffold into a specific directory:

```bash
spfx create \
  --template webpart-react \
  --library-name my-spfx-library \
  --component-name "My Dashboard" \
  --target-dir ./my-project
```

Target a specific SPFx version:

```bash
spfx create \
  --template webpart-react \
  --library-name my-spfx-library \
  --component-name "My Web Part" \
  --spfx-version 1.22
```

Use a local template (offline / custom templates):

```bash
spfx create \
  --template webpart-minimal \
  --library-name my-spfx-library \
  --component-name "My Web Part" \
  --local-source ./path/to/templates
```

Use templates from a custom GitHub repository:

```bash
spfx create \
  --template my-custom-template \
  --library-name my-spfx-library \
  --component-name "My Web Part" \
  --remote-source https://github.com/my-org/my-templates
```

Use templates from a GitHub Enterprise instance:

```bash
GITHUB_TOKEN=ghp_... spfx create \
  --template webpart-react \
  --library-name my-spfx-library \
  --component-name "My Web Part" \
  --template-url https://github.mycompany.com/org/spfx-templates
```

---

## License

MIT © Microsoft Corporation
