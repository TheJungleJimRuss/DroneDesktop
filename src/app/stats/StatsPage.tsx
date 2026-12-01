import { useState } from 'preact/hooks';
import type { ChartGrain, RankedLine, StatTotals, Stats } from '../../logbook';
import { FilterBar } from '../flights/FilterBar';
import { filterTo, flightFilter } from '../flights/filter-state';
import { airtime, flightsLabel } from '../flights/format';
import { hrefFor } from '../router';
import { Screen } from '../screens/Screen';
import { shortDate } from '../today/labels';
import { useQuery } from '../use-query';
import styles from './Stats.module.css';

/** `#/more/stats`: the flight filter, headline numbers, rankings, an airtime chart and crash rate. */
export function StatsPage() {
  const [grain, setGrain] = useState<ChartGrain>('week');
  const filter = flightFilter.value;
  const stats = useQuery((l) => l.stats(filter, grain), [JSON.stringify(filter), grain]);
  return (
    <Screen title="Stats" kicker="How you fly.">
      <a class={styles.back} href={hrefFor('more')}>
        ‹ More
      </a>
      <FilterBar />
      {stats && <Loaded stats={stats} grain={grain} onGrain={setGrain} />}
    </Screen>
  );
}

const per10 = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

function Loaded({ stats, grain, onGrain }: { stats: Stats; grain: ChartGrain; onGrain(grain: ChartGrain): void }) {
  const none = stats.total.flights === 0;
  return (
    <>
      <p class={styles.actions}>
        <a class={styles.show} href={hrefFor('flights')}>
          Show these flights
        </a>
      </p>
      {none ? (
        <p class={styles.hint}>No flights match this filter.</p>
      ) : (
        <>
          <section class={styles.group} aria-labelledby="headline">
            <h2 id="headline" class={styles.heading}>
              Headline numbers
            </h2>
            <Table
              caption="By aircraft kind"
              columns={[
                ['All', stats.total],
                ['FPV', stats.byKind.fpv],
                ['Camera', stats.byKind.camera],
              ]}
            />
            <Table
              caption="By flight mode"
              columns={[
                ['Recreational', stats.byMode.recreational],
                ['Part 107', stats.byMode.part107],
              ]}
            />
            {stats.stopMissed > 0 && (
              <p class={styles.note}>
                {stats.stopMissed} Stop missed, counted with no airtime.{' '}
                <a href={hrefFor('flights')} onClick={filterTo({ ...flightFilter.value, stopMissedOnly: true })}>
                  Show them
                </a>
              </p>
            )}
          </section>

          <section class={styles.group} aria-labelledby="crash-rate">
            <h2 id="crash-rate" class={styles.heading}>
              Crash rate
            </h2>
            <p class={styles.big}>
              {per10(stats.crashesPer10)} <span class={styles.unit}>crashes per 10 flights</span>
            </p>
            <ul class={styles.lines}>
              {stats.aircraft.map((a) => (
                <li key={a.key}>
                  {a.name} · {per10(a.crashesPer10)} per 10 flights ({a.crashes} in {flightsLabel(a.flights)})
                </li>
              ))}
            </ul>
          </section>

          <section class={styles.group} aria-labelledby="chart">
            <h2 id="chart" class={styles.heading}>
              Airtime
            </h2>
            <div class={styles.grain} role="group" aria-label="Chart grain">
              {(['week', 'month'] as const).map((g) => (
                <button key={g} type="button" class={styles.pill} aria-pressed={grain === g} onClick={() => onGrain(g)}>
                  Per {g}
                </button>
              ))}
            </div>
            <Chart buckets={stats.chart.buckets} grain={stats.chart.grain} />
          </section>

          <Ranking id="by-aircraft" title="Aircraft" lines={stats.aircraft} href={(k) => hrefFor('more', 'gear', 'aircraft', String(k))} />
          <Ranking id="by-pack" title="Packs" lines={stats.packs} href={(k) => hrefFor('packs', String(k))} />
          <Ranking id="by-spot" title="Spots" lines={stats.spots} href={(k) => hrefFor('more', 'spots', String(k))} />
        </>
      )}
    </>
  );
}

const ROWS: [string, (t: StatTotals) => string][] = [
  ['Flights', (t) => String(t.flights)],
  ['Airtime', (t) => airtime(t.seconds)],
  ['Sessions', (t) => String(t.sessions)],
  ['Flying days', (t) => String(t.flyingDays)],
  ['Crashes', (t) => String(t.crashes)],
  ['Average', (t) => airtime(t.averageSeconds)],
  ['Longest', (t) => airtime(t.longestSeconds)],
];

function Table({ caption, columns }: { caption: string; columns: [string, StatTotals][] }) {
  return (
    <table class={styles.table}>
      <caption>{caption}</caption>
      <thead>
        <tr>
          <th scope="col">
            <span class={styles.srOnly}>Number</span>
          </th>
          {columns.map(([name]) => (
            <th key={name} scope="col">
              {name}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {ROWS.map(([label, value]) => (
          <tr key={label}>
            <th scope="row">{label}</th>
            {columns.map(([name, totals]) => (
              <td key={name}>{value(totals)}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Ranking({ id, title, lines, href }: { id: string; title: string; lines: RankedLine[]; href(key: number): string }) {
  return (
    <section class={styles.group} aria-labelledby={id}>
      <h2 id={id} class={styles.heading}>
        {title}
      </h2>
      <ol class={styles.rank}>
        {lines.map((line) => (
          <li key={line.key}>
            <a class={styles.rankRow} href={href(line.key)}>
              <span class={styles.rankName}>{line.name}</span>
              <span class={styles.rankTime}>{airtime(line.seconds)}</span>
              <span class={styles.rankSub}>
                {flightsLabel(line.flights)}
                {line.crashes > 0 && <span class={styles.mark}> · {line.crashes === 1 ? '1 crash' : `${line.crashes} crashes`}</span>}
              </span>
            </a>
          </li>
        ))}
      </ol>
    </section>
  );
}

function bucketLabel(start: string, grain: ChartGrain): string {
  if (grain === 'week') return `week of ${shortDate(start)}`;
  const [y, m] = start.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString([], { month: 'long', year: 'numeric' });
}

function Chart({ buckets, grain }: { buckets: Stats['chart']['buckets']; grain: ChartGrain }) {
  const most = Math.max(0, ...buckets.map((b) => b.seconds));
  const peak = Math.max(1, most);
  const best = buckets.reduce((a, b) => (b.seconds > a.seconds ? b : a), buckets[0]);
  const first = buckets[0];
  const last = buckets[buckets.length - 1];
  return (
    <figure class={styles.chart}>
      <div
        class={styles.bars}
        role="img"
        aria-label={`Airtime per ${grain}, ${buckets.length} ${grain}s from ${bucketLabel(first.start, grain)}. Most: ${airtime(best.seconds)} in ${bucketLabel(best.start, grain)}.`}
      >
        {buckets.map((b) => (
          <span key={b.start} class={styles.barSlot} title={`${bucketLabel(b.start, grain)}: ${airtime(b.seconds)}`}>
            <span class={styles.bar} style={{ height: `${(b.seconds / peak) * 100}%`, minHeight: b.seconds > 0 ? '3px' : '0' }} />
          </span>
        ))}
      </div>
      <figcaption class={styles.axis}>
        <span>{shortDate(first.start)}</span>
        <span>Most {airtime(most)}</span>
        <span>{shortDate(last.start)}</span>
      </figcaption>
    </figure>
  );
}
