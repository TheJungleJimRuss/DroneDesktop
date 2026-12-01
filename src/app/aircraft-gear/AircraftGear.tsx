import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import type { Aircraft, Gear } from '../../logbook';
import { hrefFor } from '../router';
import { BackToMore } from '../screens/BackLink';
import { Screen } from '../screens/Screen';
import { useQuery } from '../use-query';
import { crashCheckLabel } from '../today/labels';
import { CATEGORY_GROUP_LABELS, CATEGORY_LABELS, KIND_GROUP_LABELS, KIND_LABELS } from './labels';
import styles from './AircraftGear.module.css';

/** More › Aircraft & gear: aircraft FPV then Camera, gear by category, each A–Z; retired behind "Show retired". */
export function AircraftGear() {
  const list = useQuery((logbook) => logbook.aircraftGearList());
  const [showRetired, setShowRetired] = useState(false);
  if (!list)
    return (
      <Screen title="Aircraft & gear" kicker="What you fly and fly with.">
        <BackToMore />
      </Screen>
    );
  const retiredCount = list.retired.aircraft.length + list.retired.gear.length;
  const empty = list.aircraft.length + list.gear.length === 0;

  return (
    <Screen title="Aircraft & gear" kicker="What you fly and fly with.">
      <BackToMore />
      <div class={styles.adds}>
        <a class={styles.add} href={hrefFor('more', 'gear', 'new-aircraft')}>
          Add aircraft
        </a>
        <a class={styles.add} href={hrefFor('more', 'gear', 'new-gear')}>
          Add gear
        </a>
      </div>
      {empty && <p class={styles.empty}>Nothing here yet. Add the aircraft you fly, then your radio and goggles.</p>}
      {list.aircraft.map((group) => (
        <Group key={group.kind} heading={KIND_GROUP_LABELS[group.kind]}>
          {group.items.map((item) => (
            <AircraftRow key={item.id} item={item} />
          ))}
        </Group>
      ))}
      {list.gear.map((group) => (
        <Group key={group.category} heading={CATEGORY_GROUP_LABELS[group.category]}>
          {group.items.map((item) => (
            <GearRow key={item.id} item={item} />
          ))}
        </Group>
      ))}
      {retiredCount > 0 && (
        <button
          type="button"
          class={styles.toggle}
          aria-expanded={showRetired}
          onClick={() => setShowRetired(!showRetired)}
        >
          {showRetired ? 'Hide retired' : `Show retired (${retiredCount})`}
        </button>
      )}
      {showRetired && (
        <Group heading="Retired">
          {list.retired.aircraft.map((item) => (
            <AircraftRow key={`a${item.id}`} item={item} tagged />
          ))}
          {list.retired.gear.map((item) => (
            <GearRow key={`g${item.id}`} item={item} tagged />
          ))}
        </Group>
      )}
    </Screen>
  );
}

function Group({ heading, children }: { heading: string; children: ComponentChildren }) {
  return (
    <section class={styles.group}>
      <h2 class={styles.heading}>{heading}</h2>
      <ul class={styles.list}>{children}</ul>
    </section>
  );
}

/** `tagged` shows the kind or category, for the mixed Retired group where no heading says it. */
function AircraftRow({ item, tagged }: { item: Aircraft; tagged?: boolean }) {
  const href = hrefFor('more', 'gear', 'aircraft', String(item.id));
  return <Row href={href} item={item} tag={tagged ? KIND_LABELS[item.kind] : undefined} />;
}

function GearRow({ item, tagged }: { item: Gear; tagged?: boolean }) {
  const href = hrefFor('more', 'gear', 'gear', String(item.id));
  return <Row href={href} item={item} tag={tagged ? CATEGORY_LABELS[item.category] : undefined} />;
}

function Row({ href, item, tag }: { href: string; item: Aircraft | Gear; tag?: string }) {
  return (
    <li>
      <a class={styles.row} href={href}>
        <span class={styles.name}>{item.name}</span>
        {tag && <span class={styles.tag}>{tag}</span>}
        {'crashChecks' in item && item.crashChecks > 0 && !item.retired && <span class={styles.crash}>{crashCheckLabel(item.crashChecks)}</span>}
        {item.note && <span class={styles.note}>{item.note}</span>}
      </a>
    </li>
  );
}
