import type { FunctionComponent } from 'preact';
import { useEffect } from 'preact/hooks';
import { route, type Tab } from './router';
import { TabBar } from './TabBar';
import { UpdateBanner } from './UpdateBanner';
import { RunningBar } from './field/RunningBar';
import { useField } from './field/use-field';
import { holdUpdates } from './updates';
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
  return (
    <>
      {/* the nav and the running flight come first: from 640px they sit at the top of the page */}
      <TabBar />
      {flight && route.value.tab !== 'fly' && <RunningBar flight={flight} />}
      <Current />
      <UpdateBanner onReload={onReload} />
    </>
  );
}
