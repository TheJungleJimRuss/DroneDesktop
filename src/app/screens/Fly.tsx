import { AddAircraft } from '../aircraft-gear/forms';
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
  return (
    <Screen title="Fly" kicker="Pick a spot and start flying.">
      {/* the Start area; ticket 04 fills it once there is an aircraft */}
      {aircraftCount === 0 && (
        <div class={styles.firstRun}>
          <a class={styles.firstAircraft} href={hrefFor('fly', 'new-aircraft')}>
            Add your first aircraft
          </a>
        </div>
      )}
    </Screen>
  );
}
