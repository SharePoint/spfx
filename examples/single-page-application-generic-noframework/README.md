# Generic No Framework

A generic HTML/CSS single-page application

![SPFx version](https://img.shields.io/badge/SPFx-1.25.0--beta.0-blue)

A standalone SharePoint application using HTML/CSS, targeting SPFx 1.25.0-beta.0.

## Develop

Use a supported Node.js version from `package.json`, then run:

```bash
npm install
npm run build
```

The build runs tests and packages the solution. Use `npm test` or `npm run package-solution` to run those steps separately.

Replace `{tenantDomain}` in `config/serve.json` with your development tenant's domain (for example, `contoso.sharepoint.com`), then run `npm start`. Your tenant must support single-page applications. The launch URL selects your application by component ID:

```text
https://{tenantDomain}/_layouts/15/PortableComponent.aspx?componentType=SinglePageApplication&componentId=60e27042-e962-5276-be9d-55ffb0bf132f
```

For a site or subweb, prefix `/_layouts/15/` with that web's path.

## Deploy

Upload `sharepoint/solution/single-page-application-generic-noframework.sppkg` to your app catalog, deploy it, and open the standalone URL above in the destination web. This scaffold does not provision pages or change the site's default application.

## Customize

The entry point is `src/GenericNoFrameworkSinglePageApplication.ts`. Update the DOM renderer in `src/GenericNoFrameworkRenderer.ts` and localized text in `src/loc/GenericNoFramework/en-us.js` to build your application. Tests are in `src/tests/`.
