declare interface I<%= componentName.pascal %>SpaStrings {
  Title: string;
  Description: string;
  WelcomeLabel: string;
}

declare module '<%= componentName.pascal %>SpaStrings' {
  const strings: I<%= componentName.pascal %>SpaStrings;
  export = strings;
}
