<% const description = componentDescription; -%>
# <%= componentName %>

<%= description %>

![SPFx version](https://img.shields.io/badge/SPFx-<%= spfxVersionForBadgeUrl %>-blue)

A standalone SharePoint application using HTML/CSS, targeting SPFx <%= spfxVersion %>.

## Develop

Use a supported Node.js version from `package.json`, then run:

```bash
npm install
npm run build
```

The build runs tests and packages the solution. Use `npm test` or `npm run package-solution` to run those steps separately.

Replace `{tenantDomain}` in `config/serve.json` with your development tenant's domain (for example, `contoso.sharepoint.com`), then run `npm start`. Your tenant must support single-page applications. The launch URL selects your application by component ID:

```text
https://{tenantDomain}/_layouts/15/PortableComponent.aspx?componentType=SinglePageApplication&componentId=<%= componentId %>
```

For a site or subweb, prefix `/_layouts/15/` with that web's path.

## Deploy

Upload `sharepoint/solution/<%= solution_name %>.sppkg` to your app catalog, deploy it, and open the standalone URL above in the destination web. This scaffold does not provision pages or change the site's default application.

## Customize

The entry point is `src/<%= componentName.pascal %>SinglePageApplication.ts`. Update the DOM renderer in `src/<%= componentName.pascal %>Renderer.ts` and localized text in `src/loc/<%= componentName.pascal %>/en-us.js` to build your application. Tests are in `src/tests/`.
