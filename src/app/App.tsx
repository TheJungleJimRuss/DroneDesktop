import type { FunctionComponent } from 'preact';
import { route, type Tab } from './router';
import { TabBar } from './TabBar';
import { UpdateBanner } from './UpdateBanner';
import { Flights } from './screens/Flights';
import { Fly } from './screens/Fly';
import { More } from './screens/More';
import { Packs } from './screens/Packs';
import { Today } from './screens/Today';

const SCREENS: Record<Tab, FunctionComponent> = { today: Today, flights: Flights, fly: Fly, packs: Packs, more: More };

export function App({ onReload }: { onReload: () => void }) {
  const Current = SCREENS[route.value.tab];
  return (
    <>
      <Current />
      <UpdateBanner onReload={onReload} />
      <TabBar />
    </>
  );
}
