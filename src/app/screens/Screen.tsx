import type { ComponentChildren } from 'preact';
import styles from './Screen.module.css';

/** The shared top of every tab: a Fraunces title with the sparkle, and a short line under it. */
export function Screen({ title, kicker, children }: { title: string; kicker: string; children?: ComponentChildren }) {
  return (
    <main class={styles.screen}>
      <header class={styles.top}>
        <h1>{title}</h1>
        <p class={styles.kicker}>{kicker}</p>
      </header>
      <div class={styles.body}>{children}</div>
    </main>
  );
}
