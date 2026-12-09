declare interface IGenericNoFrameworkSpaStrings {
  Title: string;
  Description: string;
  WelcomeLabel: string;
}

declare module 'GenericNoFrameworkSpaStrings' {
  const strings: IGenericNoFrameworkSpaStrings;
  export = strings;
}
