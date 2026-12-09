import * as React from 'react';
import * as strings from 'GenericReactSinglePageApplicationStrings';
import styles from './GenericReact.module.scss';

export default function GenericReact(): React.ReactElement {
  return (
    <section className={styles.genericReact}>
      <h1>{strings.Title}</h1>
      <p>{strings.Description}</p>
      <p>{strings.WelcomeLabel}</p>
    </section>
  );
}
