import { useState } from 'preact/hooks';
import type { Pack } from '../../logbook';
import { useLogbook } from '../logbook-context';
import { hrefFor } from '../router';
import { Screen } from '../screens/Screen';
import { useQuery } from '../use-query';
import { crashCheckLabel } from '../today/labels';
import { ageLabel, cyclesLabel, specLabel, STATE_LABELS } from './labels';
import { StateChip } from './StateChip';
import styles from './Packs.module.css';

/** The Packs tab: Charged, Used and Storage sections with Retired behind "Show retired". */
export function PackList() {
  const list = useQuery((logbook) => logbook.packList());
  const [showRetired, setShowRetired] = useState(false);
  const kicker = 'Charged, used and in storage.';
  if (!list) return <Screen title="Packs" kicker={kicker} />;
  const active = list.charged.length + list.used.length + list.storage.length;
  return (
    <Screen title="Packs" kicker={kicker}>
      <a class={styles.add} href={hrefFor('packs', 'new')}>
        Add packs
      </a>
      {active === 0 && <p class={styles.empty}>No packs yet. Add the batch you just unwrapped.</p>}
      <Section heading="Charged" packs={list.charged} />
      <Section heading="Used" packs={list.used} />
      <Section heading="Storage" packs={list.storage} />
      {list.retired.length > 0 && (
        <button
          type="button"
          class={styles.toggle}
          aria-expanded={showRetired}
          onClick={() => setShowRetired(!showRetired)}
        >
          {showRetired ? 'Hide retired' : `Show retired (${list.retired.length})`}
        </button>
      )}
      {showRetired && <Section heading="Retired" packs={list.retired} />}
    </Screen>
  );
}

function Section({ heading, packs }: { heading: string; packs: Pack[] }) {
  if (packs.length === 0) return null;
  return (
    <section class={styles.group} aria-label={heading}>
      <h2 class={styles.heading}>{heading}</h2>
      <ul class={styles.cards}>
        {packs.map((pack) => (
          <PackCard key={pack.number} pack={pack} />
        ))}
      </ul>
    </section>
  );
}

function PackCard({ pack }: { pack: Pack }) {
  const logbook = useLogbook();
  const next = pack.nextState;
  const spec = specLabel(pack);
  return (
    <li class={styles.card}>
      <a class={styles.cardLink} href={hrefFor('packs', String(pack.number))}>
        <span class={styles.number}>Pack {pack.number}</span>
        {spec && <span class={styles.spec}>{spec}</span>}
        <span class={styles.facts}>
          {cyclesLabel(pack.cycles)} · {ageLabel(pack.ageDays)}
        </span>
        {pack.crashChecks > 0 && pack.chargeState !== 'retired' && <span class={styles.crash}>{crashCheckLabel(pack.crashChecks)}</span>}
      </a>
      {next ? (
        <StateChip
          state={pack.chargeState}
          label={`${STATE_LABELS[pack.chargeState]}, pack ${pack.number}. Move to ${STATE_LABELS[next]}`}
          onClick={() => void logbook.advancePack(pack.number)}
        />
      ) : (
        <StateChip state={pack.chargeState} />
      )}
    </li>
  );
}
