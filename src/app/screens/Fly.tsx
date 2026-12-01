import { AddAircraft } from '../aircraft-gear/forms';
import { FlySession } from '../field/FlySession';
import { SessionSummary, StaleLine } from '../field/SessionSummary';
import { SessionSetup } from '../field/SessionSetup';
import { useField } from '../field/use-field';
import { PutAway } from '../today/PutAway';
import { hrefFor, route } from '../router';
import { useQuery } from '../use-query';
import { Screen } from './Screen';
import styles from './Fly.module.css';

export function Fly() {
  if (route.value.rest[0] === 'new-aircraft') {
    return <AddAircraft back={{ tab: 'fly', rest: [] }} title="Your first aircraft" />;
  }
  return <FlyHome />;
}

function FlyHome() {
  const aircraftCount = useQuery((logbook) => logbook.aircraftCount());
  const field = useField();
  const summary = useQuery((logbook) => logbook.pendingSummary());
  const stale = useQuery((logbook) => logbook.staleNotice());
  if (field === undefined || aircraftCount === undefined) return <Screen title="Fly" kicker="Pick a spot and start flying." />;

  if (field.session) {
    return (
      <Screen title="Fly" kicker={`${field.session.spot.name} · ${field.session.mode === 'part107' ? 'Part 107' : 'Recreational'}`}>
        <FlySession session={field.session} flight={field.flight} flights={field.flights} />
      </Screen>
    );
  }
  if (summary) {
    return (
      <Screen title="Fly" kicker="Session ended.">
        <SessionSummary summary={summary} />
        <PutAway />
      </Screen>
    );
  }
  return (
    <Screen title="Fly" kicker="Pick a spot and start flying.">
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
    </Screen>
  );
}
