import { useState } from 'preact/hooks';
import { RID_METHODS, ridMethodLabel, type Aircraft } from '../../logbook';
import { useLogbook } from '../logbook-context';
import { useUnsavedInput } from '../sync/holds';
import { useQuery } from '../use-query';
import styles from './Papers.module.css';

/** On an aircraft's page: its Part 107 registration and how it meets Remote ID. Saves as it is picked. */
export function RegistrationRemoteId({ aircraft }: { aircraft: Aircraft }) {
  const logbook = useLogbook();
  const modules = useQuery((l) => l.ridModules());
  const [number, setNumber] = useState(aircraft.registrationNumber ?? '');
  const [expiresOn, setExpiresOn] = useState(aircraft.registrationExpiresOn ?? '');
  // picked at once; the saved aircraft catches up a moment later
  const [method, setMethod] = useState(aircraft.ridMethod);
  const [moduleId, setModuleId] = useState(aircraft.ridModuleId);
  const [problem, setProblem] = useState('');
  const [saved, setSaved] = useState('');
  // the typed pair only: Remote ID saves as it is picked
  const markSaved = useUnsavedInput([number, expiresOn]);
  const run = (what: string, action: Promise<unknown>) => {
    setProblem('');
    setSaved('');
    action.then(
      () => setSaved(`${what} saved.`),
      (error: unknown) => setProblem(error instanceof Error ? error.message : String(error)),
    );
  };

  return (
    <section class={styles.section} aria-label="Registration and Remote ID">
      <h2 class={styles.heading}>Registration &amp; Remote ID</h2>
      <form
        class={styles.form}
        onSubmit={(event) => {
          event.preventDefault();
          run('Registration', logbook.setAircraftRegistration(aircraft.id, { number, expiresOn }).then(markSaved));
        }}
      >
        <label class={styles.field}>
          <span class={styles.label}>
            Aircraft registration <span class={styles.optional}>(Part 107)</span>
          </span>
          <input class={styles.input} value={number} autocomplete="off" onInput={(e) => setNumber(e.currentTarget.value)} />
        </label>
        <label class={styles.field}>
          <span class={styles.label}>Registration expires</span>
          <input class={styles.input} type="date" value={expiresOn} onInput={(e) => setExpiresOn(e.currentTarget.value)} />
        </label>
        <div class={styles.actions}>
          <button type="submit" class={styles.primary}>
            Update registration
          </button>
        </div>
      </form>

      <fieldset class={styles.field} style={{ marginTop: '22px' }}>
        <legend class={styles.label}>Remote ID method</legend>
        <div class={styles.choices}>
          {RID_METHODS.map((value) => (
            <label key={value} class={styles.choice}>
              <input
                type="radio"
                name="rid-method"
                value={value}
                checked={method === value}
                onChange={() => {
                  setMethod(value);
                  if (value !== 'module') setModuleId(undefined);
                  run('Remote ID', logbook.setRemoteId(aircraft.id, { method: value, moduleId: value === 'module' ? moduleId : undefined }));
                }}
              />
              <span>{ridMethodLabel(value)}</span>
            </label>
          ))}
        </div>
      </fieldset>

      {method === 'module' && (
        <fieldset class={styles.field} style={{ marginTop: '14px' }}>
          <legend class={styles.label}>RID module</legend>
          {modules && modules.length === 0 && <p class={styles.hint}>No RID module yet. Add one under Aircraft &amp; gear (category RID module).</p>}
          <div class={styles.choices}>
            {modules?.map((module) => (
              <label key={module.id} class={styles.choice}>
                <input
                  type="radio"
                  name="rid-module"
                  value={module.id}
                  checked={moduleId === module.id}
                  onChange={() => {
                    setModuleId(module.id);
                    run('Remote ID module', logbook.setRemoteId(aircraft.id, { method: 'module', moduleId: module.id }));
                  }}
                />
                <span>
                  {module.name}
                  {module.serial && ` · ${module.serial}`}
                  {module.fittedTo && module.fittedTo.id !== aircraft.id && ` (on ${module.fittedTo.name})`}
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <p class={styles.saved} role="status">
        {saved}
      </p>
      <p class={styles.problem} role="alert">
        {problem}
      </p>
    </section>
  );
}
