import * as React from 'react';
import * as strings from '<%= componentName.pascal %>SinglePageApplicationStrings';
import styles from './<%= componentName.pascal %>.module.scss';

export default function <%= componentName.pascal %>Component(): React.ReactElement {
  return (
    <section className={styles.<%= componentName.camel %>}>
      <h1>{strings.Title}</h1>
      <p>{strings.Description}</p>
      <p>{strings.WelcomeLabel}</p>
    </section>
  );
}
