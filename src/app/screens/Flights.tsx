import { FlightPage } from '../flights/FlightPage';
import { SessionList } from '../flights/SessionList';
import { SessionPage } from '../flights/SessionPage';
import { route } from '../router';

const idOf = (raw: string | undefined): number | undefined => {
  const n = Number(raw);
  return raw !== undefined && Number.isFinite(n) && n > 0 ? n : undefined;
};

/** `#/flights` (sessions), `#/flights/<session>` (a session) and `#/flights/<session>/<flight>` (a flight). */
export function Flights() {
  const [session, flight] = route.value.rest;
  const flightId = idOf(flight);
  if (idOf(session) !== undefined && flightId !== undefined) return <FlightPage key={flightId} id={flightId} />;
  const sessionId = idOf(session);
  if (sessionId !== undefined) return <SessionPage key={sessionId} id={sessionId} />;
  return <SessionList />;
}
