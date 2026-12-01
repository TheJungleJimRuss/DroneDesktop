import { useState } from 'preact/hooks';
import { useLogbook } from '../logbook-context';
import { shortDate } from '../today/labels';
import styles from './Field.module.css';

/**
 * A Part 107 crash's reporting answer ("Anyone hurt, or over $500 damage to other property?") with a
 * button to change it. Stop asks it first; this is where the pilot fixes it afterwards.
 */
export function AccidentAnswer({ flightId, accident, reportedOn }: { flightId: number; accident: boolean; reportedOn?: string }) {
  const logbook = useLogbook();
  const [problem, setProblem] = useState('');
  const change = () => {
    setProblem('');
    logbook.setAccidentAnswer(flightId, !accident).catch((error: unknown) => setProblem(error instanceof Error ? error.message : String(error)));
  };
  return (
    <span class={styles.accidentLine}>
      <span>
        Hurt, or over $500 damage: <strong aria-live="polite">{accident ? 'Yes' : 'No'}</strong>
        {accident && (reportedOn ? ` · reported ${shortDate(reportedOn)}` : ' · to report')}
      </span>
      <button type="button" class={styles.linkButton} onClick={change}>
        {accident ? 'Change to No' : 'Change to Yes'}
      </button>
      {problem && <span role="alert">{problem}</span>}
    </span>
  );
}
