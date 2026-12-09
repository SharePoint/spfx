# Generic React

A generic React single-page application

![SPFx version](https://img.shields.io/badge/SPFx-1.25.0--beta.0-blue)

A standalone SharePoint application using React 18, targeting SPFx 1.25.0-beta.0.

## Develop

Use a supported Node.js version from `package.json`, then run:

```bash
npm install
npm run build
```

The build runs tests and packages the solution. Use `npm test` or `npm run package-solution` to run those steps separately.

Replace `{tenantDomain}` in `config/serve.json` with your SPA-enabled development tenant's domain (for example, `contoso.sharepoint.com`), then run `npm start`. The launch URL selects your application by component ID:

```text
https://{tenantDomain}/_layouts/15/PortableComponent.aspx?componentType=SinglePageApplication&componentId=b5f0fa3f-bf1b-5fc7-b68f-c03b10ec20d3
```

For a site or subweb, prefix `/_layouts/15/` with that web's path.

## Deploy

Upload `sharepoint/solution/spa-generic-react.sppkg` to your app catalog, deploy it, and open the standalone URL above in the destination web. This scaffold does not provision pages or change the site's default application.

## Customize

The entry point is `src/GenericReactSpa.tsx`. Update the React component in `src/components/` and localized text in `src/loc/en-us.js` to build your application. Tests are in `src/tests/`.
