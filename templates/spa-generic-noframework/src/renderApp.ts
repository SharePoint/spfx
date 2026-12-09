export function renderApp(
  root: HTMLElement,
  strings: I<%= componentName.pascal %>SpaStrings,
  className: string
): void {
  const document: Document = root.ownerDocument;
  const section: HTMLElement = document.createElement('section');
  section.className = className;
  const title: HTMLHeadingElement = document.createElement('h1');
  title.textContent = strings.Title;
  const description: HTMLParagraphElement = document.createElement('p');
  description.textContent = strings.Description;
  const welcome: HTMLParagraphElement = document.createElement('p');
  welcome.textContent = strings.WelcomeLabel;
  section.append(title, description, welcome);
  root.replaceChildren(section);
}
