import { hrefFor } from '../router';
import styles from './BackLink.module.css';

/** The Back button at the top of each More section, back to the More list. */
export function BackToMore() {
  return (
    <a class={styles.back} href={hrefFor('more')}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M15 5l-7 7 7 7" />
      </svg>
      Back
    </a>
  );
}
