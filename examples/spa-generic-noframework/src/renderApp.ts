import * as strings from 'GenericNoFrameworkSpaStrings';
import styles from './GenericNoFrameworkSpa.module.scss';

export function renderApp(root: HTMLElement): void {
  const document: Document = root.ownerDocument;
  const section: HTMLElement = document.createElement('section');
  section.className = styles.genericNoFramework;
  const title: HTMLHeadingElement = document.createElement('h1');
  title.textContent = strings.Title;
  const description: HTMLParagraphElement = document.createElement('p');
  description.textContent = strings.Description;
  const welcome: HTMLParagraphElement = document.createElement('p');
  welcome.textContent = strings.WelcomeLabel;
  section.append(title, description, welcome);
  root.replaceChildren(section);
}
