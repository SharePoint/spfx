declare interface IGenericReactSpaStrings {
  Title: string;
  Description: string;
  WelcomeLabel: string;
}

declare module 'GenericReactSpaStrings' {
  const strings: IGenericReactSpaStrings;
  export = strings;
}
