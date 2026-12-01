import type { ComponentChildren, JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { SessionPage as Page, WeatherCheckView } from '../../logbook';
import { clockTime, formatTimer } from '../field/use-field';
import { MINIMUMS_NOTE, weatherSummary } from '../field/weather';
import { useLogbook } from '../logbook-context';
import { hrefFor, navigate, returnTo } from '../router';
import { Screen } from '../screens/Screen';
import { useQuery } from '../use-query';
import field from '../field/Field.module.css';
import { PutAway } from '../today/PutAway';
import { ConfirmSheet } from './ConfirmSheet';
import { FlightForm, type FlightFormKind } from './FlightForm';
import { MergeSheet, SessionEditSheet, SplitSheet, WeatherSheet } from './SessionSheets';
import { airtime, dayLabel, flightsLabel, MODE_LABELS } from './format';
import styles from './Flights.module.css';

type Open =
  | { sheet: 'flight'; form: FlightFormKind }
  | { sheet: 'edit' | 'merge' | 'split' | 'delete' | 'weather-add' }
  | { sheet: 'weather'; check: WeatherCheckView };

type Frame = (props: { title: string; kicker: string; children?: ComponentChildren }) => JSX.Element;

/**
 * `#/flights/<session>`: the summary, flights, Part 107 details, weather and the preflight check.
 * `embedded`: from tablet width it shows below the session table instead of as its own page.
 */
export function SessionPage({ id, embedded = false }: { id: number; embedded?: boolean }) {
  const page = useQuery((l) => l.sessionPage(id).then((p) => p ?? null), [id]);
  const Frame: Frame = embedded ? Picked : Screen;
  if (page === undefined) return null;
  if (page === null) return <Frame title="Not found" kicker="This session isn't in the logbook any more." />;
  return <Loaded page={page} Frame={Frame} embedded={embedded} />;
}

/** The picked session below the wide session table, scrolled into view when picked. */
function Picked({ title, kicker, children }: { title: string; kicker: string; children?: ComponentChildren }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    ref.current?.scrollIntoView?.({ block: 'start' });
  }, []);
  return (
    <section ref={ref} class={styles.picked} aria-labelledby="picked-session">
      <h2 id="picked-session" class={styles.pickedTitle}>
        {title}
      </h2>
      <p class={styles.pickedKicker}>{kicker}</p>
      {children}
    </section>
  );
}

function Loaded({ page, Frame, embedded }: { page: Page; Frame: Frame; embedded: boolean }) {
  const logbook = useLogbook();
  const [open, setOpen] = useState<Open | undefined>();
  const close = () => setOpen(undefined);
  const flightsHere = page.totals.flights;

  return (
    <Frame title={dayLabel(page.startedAt)} kicker={`${page.spot.name} · ${MODE_LABELS[page.mode]}`}>
      {!embedded && (
        <a class={styles.back} href={hrefFor('flights')}>
          ← All flights
        </a>
      )}
      {page.running && <p class={styles.hint}>This session is still running. End it on the Fly tab to merge, split or delete it.</p>}

      <section class={styles.group} aria-labelledby="summary">
        <h2 id="summary" class={styles.heading}>
          Summary
        </h2>
        <div class={styles.stats}>
          <p class={styles.stat}>
            {flightsLabel(page.totals.flights)} · {airtime(page.totals.seconds)}
          </p>
          <p class={styles.hint}>
            Started {clockTime(page.startedAt)}
            {page.endedAt && `, ended ${clockTime(page.endedAt)}`}
            {page.totals.longestSeconds > 0 && ` · longest ${formatTimer(page.totals.longestSeconds)}`}
          </p>
          {page.totals.crashes > 0 && <p class={styles.mark}>{page.totals.crashes === 1 ? '1 crash' : `${page.totals.crashes} crashes`}</p>}
          <ul class={styles.lines}>
            {page.aircraft.map((a) => (
              <li key={`a${a.key}`}>
                {a.name} · {flightsLabel(a.flights)} · {airtime(a.seconds)}
              </li>
            ))}
            {page.packs.map((p) => (
              <li key={`p${p.key}`}>
                {p.name} · {flightsLabel(p.flights)} · {airtime(p.seconds)}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <PutAway sessionId={page.id} />

      <section class={styles.group} aria-labelledby="flights">
        <h2 id="flights" class={styles.heading}>
          Flights
        </h2>
        {page.flights.length === 0 && <p class={styles.hint}>No flights in this session.</p>}
        <ol class={styles.rows}>
          {page.flights.map((f) => (
            <li key={f.id} class={styles.row}>
              <a class={styles.rowLink} href={hrefFor('flights', String(page.id), String(f.id))}>
                <span class={styles.rowMain}>
                  {clockTime(f.startedAt)} · {f.aircraft.name} · Pack {f.pack.number}
                </span>
                <span class={styles.rowSub}>
                  {f.crash && <strong class={styles.mark}>Crash </strong>}
                  {f.stopMissed ? <strong class={styles.mark}>Stop missed ·</strong> : f.note}
                </span>
              </a>
              {f.stopMissed ? (
                <button type="button" class={styles.small} aria-label={`Fix the ${clockTime(f.startedAt)} flight`} onClick={() => setOpen({ sheet: 'flight', form: { kind: 'fix', flight: f } })}>
                  Fix
                </button>
              ) : (
                <span class={styles.rowTime}>{f.endedAt ? formatTimer(f.durationSeconds ?? 0) : 'Flying'}</span>
              )}
            </li>
          ))}
        </ol>
        <div class={styles.actions}>
          <button type="button" class={field.primary} onClick={() => setOpen({ sheet: 'flight', form: { kind: 'add', sessionId: page.id, mode: page.mode, day: page.startedAt } })}>
            Add flight
          </button>
        </div>
      </section>

      {page.mode === 'part107' && (
        <section class={styles.group} aria-labelledby="details">
          <h2 id="details" class={styles.heading}>
            Part 107 details
          </h2>
          <dl class={styles.detailGrid}>
            <dt>Authorization</dt>
            <dd>{page.authorization || 'None given'}</dd>
            <dt>Purpose</dt>
            <dd>{page.purpose || 'None given'}</dd>
          </dl>
        </section>
      )}

      <section class={styles.group} aria-labelledby="weather">
        <h2 id="weather" class={styles.heading}>
          Weather
        </h2>
        {page.weather.length === 0 && <p class={styles.hint}>No weather checks.</p>}
        <ol class={styles.rows}>
          {page.weather.map((w) => (
            <li key={w.id} class={styles.row}>
              <span class={styles.rowLink}>
                <span class={styles.rowMain}>
                  {clockTime(w.at)} · {weatherSummary(w)}
                </span>
                {w.belowMinimums && <span class={styles.mark}>{MINIMUMS_NOTE}</span>}
              </span>
              <button type="button" class={styles.small} onClick={() => setOpen({ sheet: 'weather', check: w })}>
                Edit
              </button>
            </li>
          ))}
        </ol>
        <div class={styles.actions}>
          <button type="button" class={styles.small} onClick={() => setOpen({ sheet: 'weather-add' })}>
            Add weather check
          </button>
        </div>
      </section>

      <section class={styles.group} aria-labelledby="preflight">
        <h2 id="preflight" class={styles.heading}>
          Preflight check
        </h2>
        {!page.preflight ? (
          <p class={styles.hint}>No preflight check was opened.</p>
        ) : (
          <>
            <p class={styles.hint}>
              {page.preflight.status === 'done' ? 'Done' : page.preflight.status === 'partial' ? 'Partly ticked' : 'Skipped'} · opened {clockTime(page.preflight.openedAt)}
              {page.preflight.passedAt && `, let through ${clockTime(page.preflight.passedAt)}`}
            </p>
            <ul class={styles.preflightItems}>
              {page.preflight.items.map((item) => (
                <li key={item.id}>
                  {item.tickedAt ? '✓' : '○'} {item.text} {item.tickedAt && <span class={styles.itemTime}>{clockTime(item.tickedAt)}</span>}
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      <section class={styles.group} aria-labelledby="manage">
        <h2 id="manage" class={styles.heading}>
          Manage
        </h2>
        <div class={styles.dangerZone}>
          <button type="button" class={field.secondary} onClick={() => setOpen({ sheet: 'edit' })}>
            Edit session
          </button>
          {!page.running && (
            <>
              <button type="button" class={field.secondary} onClick={() => setOpen({ sheet: 'merge' })}>
                Merge with another
              </button>
              {flightsHere > 1 && (
                <button type="button" class={field.secondary} onClick={() => setOpen({ sheet: 'split' })}>
                  Split session
                </button>
              )}
              <button type="button" class={field.stopButton} onClick={() => setOpen({ sheet: 'delete' })}>
                Delete session
              </button>
            </>
          )}
        </div>
      </section>

      {open?.sheet === 'flight' && <FlightForm form={open.form} onClose={close} />}
      {open?.sheet === 'edit' && <SessionEditSheet page={page} onClose={close} />}
      {open?.sheet === 'weather-add' && <WeatherSheet page={page} onClose={close} />}
      {open?.sheet === 'weather' && <WeatherSheet page={page} check={open.check} onClose={close} />}
      {open?.sheet === 'merge' && (
        <MergeSheet
          page={page}
          onClose={close}
          onMerged={(keepId) => {
            close();
            navigate('flights', String(keepId));
          }}
        />
      )}
      {open?.sheet === 'split' && (
        <SplitSheet
          page={page}
          onClose={close}
          onSplit={(newId) => {
            close();
            navigate('flights', String(newId));
          }}
        />
      )}
      {open?.sheet === 'delete' && (
        <ConfirmSheet
          title="Delete session"
          lines={[
            `This deletes the ${dayLabel(page.startedAt)} session at ${page.spot.name}: ${flightsLabel(page.totals.flights)} (${airtime(page.totals.seconds)}), ${page.weather.length} weather ${page.weather.length === 1 ? 'check' : 'checks'}${page.preflight ? ', its preflight check' : ''}${page.mode === 'part107' ? ' and its Part 107 details' : ''}.`,
            'Pack cycles and charge states stay as they are. This can’t be undone.',
          ]}
          confirm="Delete session"
          keep="Keep it"
          onConfirm={() => logbook.deleteSession(page.id).then(() => returnTo('flights'))}
          onClose={close}
        />
      )}
    </Frame>
  );
}
