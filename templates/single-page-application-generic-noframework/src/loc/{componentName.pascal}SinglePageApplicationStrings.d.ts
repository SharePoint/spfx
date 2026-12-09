declare interface I<%= componentName.pascal %>SinglePageApplicationStrings {
  Title: string;
  Description: string;
  WelcomeLabel: string;
}

declare module '<%= componentName.pascal %>SinglePageApplicationStrings' {
  const strings: I<%= componentName.pascal %>SinglePageApplicationStrings;
  export = strings;
}
