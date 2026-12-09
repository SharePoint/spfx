<% const description = componentDescription; -%>
# <%= componentName %>

<%= description %>

![SPFx version](https://img.shields.io/badge/SPFx-<%= spfxVersionForBadgeUrl %>-blue)

A no-framework HTML/CSS application extending `BaseSinglePageApplication`, with a `SinglePageApplication` manifest. The existing standalone host resolves the manifest, loads the default-exported module, initializes the application, renders into `context.domElement`, and disposes it on departure. The scaffold does not implement a host or change the site's home page or default application.

## Compatibility prerequisite

This template targets the **SPFx <%= spfxVersion %> beta SDK**. Installation requires that version of the SPA runtime, manifest/schema interfaces, and build rig/plugins to be available in your npm registry. Tooling uses its ESLint 9 flat profiles and TypeScript 5.3. SPFx 1.24.1 is not compatible. Do not replace the runtime or bypass manifest validation to work around missing packages.

Use a tenant with matching SPA-enabled server and standalone-host support. Scaffolding alone cannot provide that support.

## Develop

Use a supported Node.js version from `package.json`, then run:

```bash
npm install
npm run build
npm test
npm run package-solution
```

Set `tenantDomain` in `config/serve.json` for your compatible development tenant and run `npm start`. Its launch URL selects this manifest by query only:

```text
https://{tenantDomain}/_layouts/15/PortableComponent.aspx?componentType=SinglePageApplication&componentId=<%= componentId %>
```

For a site or subweb, prefix `/_layouts/15/` with that web's path. Use the component ID, not the solution ID. The host owns authentication, availability checks, loading, and lifecycle; the application does not implement host routing or a parent-frame handshake.

A shorter `<web>?componentId=<%= componentId %>` launch requires separately deployed query-only web-root host support. This scaffold neither installs that route nor claims it works on an unmodified tenant. It does not generate a SitePages record, a web-part wrapper, or an Application manifest.

## Deploy

After the SDK and host prerequisites are met and the checks above pass, upload `sharepoint/solution/<%= solution_name %>.sppkg` to an authorized compatible app catalog, deploy through its normal controls, and open the standalone URL above in the destination web. No page provisioning or site-default override is performed.

## Customize

The entry point is `src/<%= componentName.pascal %>Spa.ts`. Update the DOM renderer in `src/renderApp.ts` and localized text in `src/loc/en-us.js` to build your application.
