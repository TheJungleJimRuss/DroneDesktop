import { AddPacks } from '../packs/AddPacks';
import { PackList } from '../packs/PackList';
import { PackPage } from '../packs/PackPage';
import { route } from '../router';

/** `#/packs` (list), `#/packs/new[/<aircraft id>]` (add) and `#/packs/<number>` (pack page). */
export function Packs() {
  const [page, rawAircraft] = route.value.rest;
  if (page === 'new') {
    const id = Number(rawAircraft);
    const fromAircraft = Number.isSafeInteger(id) && id > 0 ? id : undefined;
    // coming from an aircraft's page, go back to it
    const back =
      fromAircraft === undefined
        ? { tab: 'packs' as const, rest: [] }
        : { tab: 'more' as const, rest: ['gear', 'aircraft', String(fromAircraft)] };
    return <AddPacks key={fromAircraft ?? 0} fromAircraft={fromAircraft} back={back} />;
  }
  const number = Number(page);
  if (page !== undefined && Number.isSafeInteger(number) && number > 0) return <PackPage number={number} />;
  return <PackList />;
}
