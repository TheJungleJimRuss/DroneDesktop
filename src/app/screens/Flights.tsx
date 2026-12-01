import { FlightPage } from '../flights/FlightPage';
import { SessionList } from '../flights/SessionList';
import { SessionPage } from '../flights/SessionPage';
import { route } from '../router';
import { viewport } from '../viewport';

const idOf = (raw: string | undefined): number | undefined => {
  const n = Number(raw);
  return raw !== undefined && Number.isFinite(n) && n > 0 ? n : undefined;
};

/**
 * `#/flights` (sessions), `#/flights/<session>` (a session) and `#/flights/<session>/<flight>` (a flight).
 * From tablet width a session opens below the session table instead of on its own page.
 */
export function Flights() {
  const [session, flight] = route.value.rest;
  const flightId = idOf(flight);
  if (idOf(session) !== undefined && flightId !== undefined) return <FlightPage key={flightId} id={flightId} />;
  const sessionId = idOf(session);
  if (sessionId !== undefined && viewport.value === 'phone') return <SessionPage key={sessionId} id={sessionId} />;
  return <SessionList picked={sessionId} />;
}
