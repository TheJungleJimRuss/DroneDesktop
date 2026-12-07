import type { FunctionComponent } from 'preact';
import { useEffect } from 'preact/hooks';
import { route, type Tab } from './router';
import { TabBar } from './TabBar';
import { UpdateBanner } from './UpdateBanner';
import { RunningBar } from './field/RunningBar';
import { useLeaving } from './field/use-leaving';
import { useField } from './field/use-field';
import { holdUpdates } from './updates';
import { useSync } from './sync/sync-controller';
import { Flights } from './screens/Flights';
import { Fly } from './screens/Fly';
import { More } from './screens/More';
import { Packs } from './screens/Packs';
import { Today } from './screens/Today';

const SCREENS: Record<Tab, FunctionComponent> = { today: Today, flights: Flights, fly: Fly, packs: Packs, more: More };

export function App({ onReload }: { onReload: () => void }) {
  const Current = SCREENS[route.value.tab];
  const flight = useField()?.flight;
  const flying = flight !== undefined;
  // an update never interrupts a flight
  useEffect(() => (flying ? holdUpdates() : undefined), [flying]);
  // when the flight stops, the band stays a moment to slide away
  const band = useLeaving(flight);
  const onFly = route.value.tab === 'fly';
  // after sync replaces the logbook the screen starts over: queries refresh by themselves, forms and sheets don't
  const applied = useSync()?.applied.value ?? 0;
  // the band isn't shown on Fly, so a stop seen there has nothing left to play
  useEffect(() => (band.leaving && onFly ? band.gone() : undefined), [band.leaving, onFly]);
  return (
    <>
      {/* the nav and the running flight come first: from 640px they sit at the top of the page */}
      <TabBar />
      {band.value && !onFly &&<RunningBar flight={band.value} leaving={band.leaving} onGone={band.gone} />}
      <Current key={applied} />
      <UpdateBanner onReload={onReload} />
    </>
  );
}
