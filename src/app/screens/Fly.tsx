import { AddAircraft } from '../aircraft-gear/forms';
import { FlySession } from '../field/FlySession';
import { SessionSummary, StaleLine } from '../field/SessionSummary';
import { SessionSetup } from '../field/SessionSetup';
import { useField } from '../field/use-field';
import { PutAway } from '../today/PutAway';
import { hrefFor, route } from '../router';
import { useQuery } from '../use-query';
import { viewport } from '../viewport';
import { Screen } from './Screen';
import styles from './Fly.module.css';

export function Fly() {
  if (route.value.rest[0] === 'new-aircraft') {
    return <AddAircraft back={{ tab: 'fly', rest: [] }} title="Your first aircraft" />;
  }
  return <FlyHome />;
}

function FlyHome() {
  const field = useField();
  const summary = useQuery((logbook) => logbook.pendingSummary());
  // desktop: a focus view with this session's flights beside the console
  const beside = viewport.value === 'desktop' && field?.session !== undefined;
  const kicker = field?.session
    ? `${field.session.spot.name} · ${field.session.mode === 'part107' ? 'Part 107' : 'Recreational'}`
    : summary
      ? 'Session ended.'
      : 'Pick a spot and start flying.';
  return (
    <Screen title="Fly" kicker={kicker} board={beside}>
      <FlyConsole beside={beside} />
    </Screen>
  );
}

/**
 * The Fly console: session setup, the running session, or the summary after it ends. Also the
 * Fly panel on Today's wide board, where `onBoard` leaves Put away to the line above the board.
 */
export function FlyConsole({ beside = false, onBoard = false }: { beside?: boolean; onBoard?: boolean }) {
  const aircraftCount = useQuery((logbook) => logbook.aircraftCount());
  const field = useField();
  const summary = useQuery((logbook) => logbook.pendingSummary());
  const stale = useQuery((logbook) => logbook.staleNotice());
  if (field === undefined || aircraftCount === undefined) return null;

  if (field.session) return <FlySession session={field.session} flight={field.flight} flights={field.flights} beside={beside} />;
  if (summary) {
    return (
      <>
        <SessionSummary summary={summary} />
        {!onBoard && <PutAway />}
      </>
    );
  }
  return (
    <>
      {stale && <StaleLine notice={stale} />}
      {aircraftCount === 0 ? (
        <div class={styles.firstRun}>
          <a class={styles.firstAircraft} href={hrefFor('fly', 'new-aircraft')}>
            Add your first aircraft
          </a>
        </div>
      ) : (
        <SessionSetup />
      )}
    </>
  );
}
