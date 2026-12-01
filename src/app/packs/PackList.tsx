import { useState } from 'preact/hooks';
import type { Pack } from '../../logbook';
import { useLogbook } from '../logbook-context';
import { hrefFor, route } from '../router';
import { Screen } from '../screens/Screen';
import { useQuery } from '../use-query';
import { crashCheckLabel } from '../today/labels';
import { ageLabel, cyclesLabel, REMINDER_ADVICE, reminderLabel, specLabel, STATE_LABELS } from './labels';
import { StateChip } from './StateChip';
import { viewport } from '../viewport';
import styles from './Packs.module.css';
import board from '../screens/Board.module.css';

/** `#/packs/waiting/charged` or `/used`: the packs behind one of Today's pack reminders. */
function waitingFilter(): 'charged' | 'used' | undefined {
  const [page, reason] = route.value.rest;
  return page === 'waiting' && (reason === 'charged' || reason === 'used') ? reason : undefined;
}

/** The Packs tab: Charged, Used and Storage sections with Retired behind "Show retired". */
export function PackList() {
  const list = useQuery((logbook) => logbook.packList());
  const [showRetired, setShowRetired] = useState(false);
  const waiting = waitingFilter();
  const kicker = 'Charged, used and in storage.';
  if (!list) return <Screen title="Packs" kicker={kicker} />;
  if (waiting) {
    const packs = (waiting === 'charged' ? list.charged : list.used).filter((p) => p.reminder === waiting);
    return (
      <Screen title="Packs" kicker={waiting === 'charged' ? 'Charged for a while. Store them.' : 'Used for a while. Charge or store them.'}>
        <div class={styles.filterLine}>
          <span class={styles.healthLine}>{reminderLabel(waiting, packs.length)}</span>
          <a href={hrefFor('packs')}>Show all packs</a>
        </div>
        <p class={styles.hint}>{REMINDER_ADVICE[waiting]}</p>
        {packs.length === 0 && <p class={styles.empty}>Nothing is waiting now.</p>}
        <ul class={styles.cards}>
          {packs.map((pack) => (
            <PackCard key={pack.number} pack={pack} />
          ))}
        </ul>
      </Screen>
    );
  }
  const active = list.charged.length + list.used.length + list.storage.length;
  if (viewport.value !== 'phone') {
    // from tablet width: a board with one column per charge state, Retired included (ticket 17)
    return (
      <Screen title="Packs" kicker={kicker} board>
        <a class={styles.add} href={hrefFor('packs', 'new')}>
          Add packs
        </a>
        {active === 0 && <p class={styles.empty}>No packs yet. Add the batch you just unwrapped.</p>}
        <div class={`${board.board} ${board.states}`}>
          <Section heading="Charged" packs={list.charged} column />
          <Section heading="Used" packs={list.used} column />
          <Section heading="Storage" packs={list.storage} column />
          <Section heading="Retired" packs={list.retired} column />
        </div>
      </Screen>
    );
  }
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

/** A charge state's packs. As a board `column` it shows even when empty, with its count. */
function Section({ heading, packs, column = false }: { heading: string; packs: Pack[]; column?: boolean }) {
  if (packs.length === 0 && !column) return null;
  return (
    <section class={column ? `${board.panel} ${styles.column}` : styles.group} aria-label={heading}>
      <h2 class={styles.heading}>
        {heading}
        {column && <span class={styles.count}> {packs.length}</span>}
      </h2>
      {column && packs.length === 0 && <p class={styles.hint}>None.</p>}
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
        <Badges pack={pack} />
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

/** Quiet marks on a pack card: a flag, a Retire? hint, a reminder and a crash check. Retired packs carry none. */
function Badges({ pack }: { pack: Pack }) {
  if (pack.chargeState === 'retired') return null;
  const marks = [
    pack.flag && `Flagged ${pack.flag}`,
    pack.hint && 'Retire?',
    pack.reminder === 'charged' && 'Charged 3+ days',
    pack.reminder === 'used' && 'Used 7+ days',
    pack.crashChecks > 0 && crashCheckLabel(pack.crashChecks),
  ].filter((mark): mark is string => typeof mark === 'string');
  if (marks.length === 0) return null;
  return (
    <span class={styles.badges}>
      {marks.map((mark) => (
        <span key={mark} class={styles.badge}>
          {mark}
        </span>
      ))}
    </span>
  );
}
