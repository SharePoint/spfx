declare interface IGenericNoFrameworkSinglePageApplicationStrings {
  Title: string;
  Description: string;
  WelcomeLabel: string;
}

declare module 'GenericNoFrameworkSinglePageApplicationStrings' {
  const strings: IGenericNoFrameworkSinglePageApplicationStrings;
  export = strings;
}
