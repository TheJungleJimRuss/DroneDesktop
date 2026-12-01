import { signal } from '@preact/signals';
import type { FlightFilter } from '../../logbook';

/** The one flight filter, shared by the Flights tab and the Stats page. It lives for the session. */
export const flightFilter = signal<FlightFilter>({});

export const setFlightFilter = (filter: FlightFilter): void => {
  flightFilter.value = filter;
};

export const clearFlightFilter = (): void => setFlightFilter({});

/** Replaces the filter with one holding just `part` (a link such as "n Stop missed"). */
export const filterTo = (filter: FlightFilter) => () => setFlightFilter(filter);
