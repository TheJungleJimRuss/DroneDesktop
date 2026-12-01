import { useState } from 'preact/hooks';
import type { FlightDetail } from '../../logbook';
import { AccidentAnswer } from '../field/AccidentAnswer';
import { clockTime, formatTimer } from '../field/use-field';
import { useLogbook } from '../logbook-context';
import { hrefFor, returnTo } from '../router';
import { Screen } from '../screens/Screen';
import { STATE_LABELS } from '../packs/labels';
import { useQuery } from '../use-query';
import field from '../field/Field.module.css';
import { ConfirmSheet } from './ConfirmSheet';
import { FlightForm, type FlightFormKind } from './FlightForm';
import { dayLabel, MODE_LABELS } from './format';
import styles from './Flights.module.css';

/** `#/flights/<session>/<flight>`: one flight's detail, with Edit, Fix and Delete. */
export function FlightPage({ id }: { id: number }) {
  const detail = useQuery((l) => l.flightDetail(id).then((d) => d ?? null), [id]);
  if (detail === undefined) return null;
  if (detail === null) return <Screen title="Not found" kicker="This flight isn't in the logbook any more." />;
  return <Loaded detail={detail} />;
}

function Loaded({ detail }: { detail: FlightDetail }) {
  const logbook = useLogbook();
  const { flight, session } = detail;
  const [form, setForm] = useState<FlightFormKind | undefined>();
  const [deleting, setDeleting] = useState(false);
  const running = flight.endedAt === undefined && !flight.stopMissed;
  const back = hrefFor('flights', String(session.id));

  return (
    <Screen title={`${dayLabel(session.startedAt)} · ${clockTime(flight.startedAt)}`} kicker={`${session.spotName} · ${MODE_LABELS[session.mode]}`}>
      <a class={styles.back} href={back}>
        ← This session
      </a>
      <dl class={styles.detailGrid}>
        <dt>Aircraft</dt>
        <dd>{flight.aircraft.name}</dd>
        <dt>Pack</dt>
        <dd>
          <a href={hrefFor('packs', String(flight.pack.number))}>Pack {flight.pack.number}</a> (was {STATE_LABELS[flight.startedOn]} at start)
        </dd>
        <dt>Started</dt>
        <dd>{clockTime(flight.startedAt)}</dd>
        <dt>Ended</dt>
        <dd>{flight.stopMissed ? <span class={styles.mark}>Stop missed</span> : flight.endedAt ? clockTime(flight.endedAt) : 'Flying now'}</dd>
        {flight.endedAt && (
          <>
            <dt>Duration</dt>
            <dd>{formatTimer(flight.durationSeconds ?? 0)}</dd>
          </>
        )}
        <dt>Crash</dt>
        <dd>{flight.crash ? <span class={styles.mark}>Yes</span> : 'No'}</dd>
        {flight.crash && flight.mode === 'part107' && flight.accident !== undefined && (
          <>
            <dt>Reporting</dt>
            <dd>
              <AccidentAnswer flightId={flight.id} accident={flight.accident} reportedOn={flight.reportedOn} />
            </dd>
          </>
        )}
        <dt>Note</dt>
        <dd>{flight.note || 'None'}</dd>
      </dl>
      {running ? (
        <p class={styles.hint}>This flight is still running. Stop it on the Fly tab first.</p>
      ) : (
        <div class={styles.actions}>
          {flight.stopMissed ? (
            <button type="button" class={field.primary} onClick={() => setForm({ kind: 'fix', flight })}>
              Fix
            </button>
          ) : (
            <button type="button" class={field.primary} onClick={() => setForm({ kind: 'edit', flight })}>
              Edit
            </button>
          )}
          <button type="button" class={field.stopButton} onClick={() => setDeleting(true)}>
            Delete flight
          </button>
        </div>
      )}
      {form && <FlightForm form={form} onClose={() => setForm(undefined)} />}
      {deleting && (
        <ConfirmSheet
          title="Delete flight"
          lines={[
            `This deletes the ${clockTime(flight.startedAt)} flight of ${flight.aircraft.name} on pack ${flight.pack.number}${flight.endedAt ? ` (${formatTimer(flight.durationSeconds ?? 0)})` : ''}${flight.crash ? ' and its crash' : ''}.`,
            'Pack cycles and charge states stay as they are. This can’t be undone.',
          ]}
          confirm="Delete flight"
          keep="Keep it"
          onConfirm={() => logbook.deleteFlight(flight.id).then(() => returnTo('flights', String(session.id)))}
          onClose={() => setDeleting(false)}
        />
      )}
    </Screen>
  );
}
