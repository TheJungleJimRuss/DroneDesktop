import { useEffect, useState } from 'preact/hooks';
import type { FieldState } from '../../logbook';
import { useLogbook } from '../logbook-context';
import { useQuery } from '../use-query';

/** The running session, flight and this session's flights. Every tab reads the same answer. */
export function useField(): FieldState | undefined {
  return useQuery((logbook) => logbook.fieldState());
}

/** Seconds since `startedAt`, ticking once a second while `startedAt` is set. Time comes from the logbook clock. */
export function useElapsed(startedAt: string | undefined): number {
  const logbook = useLogbook();
  const read = () => (startedAt === undefined ? 0 : Math.max(0, Math.floor((logbook.clock.now().getTime() - Date.parse(startedAt)) / 1000)));
  const [seconds, setSeconds] = useState(read);
  useEffect(() => {
    setSeconds(read());
    if (startedAt === undefined) return;
    const timer = setInterval(() => setSeconds(read()), 1000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startedAt, logbook]);
  return seconds;
}

/** 4:07 or 1:04:07. */
export function formatTimer(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  const hours = Math.floor(s / 3600);
  const minutes = Math.floor((s % 3600) / 60);
  const seconds = String(s % 60).padStart(2, '0');
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, '0')}:${seconds}` : `${minutes}:${seconds}`;
}

/** "9:07 AM" in the pilot's locale. */
export const clockTime = (iso: string): string => new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

/** Asks the browser for the current position; null when it is denied, unavailable or slow. */
export function getPosition(): Promise<{ lat: number; lon: number } | null> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) return Promise.resolve(null);
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lon: p.coords.longitude }),
      () => resolve(null),
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 60_000 },
    );
  });
}

/** Whether the pilot has already allowed location, so it can be used without a prompt. */
export async function locationAllowed(): Promise<boolean> {
  try {
    return (await navigator.permissions?.query({ name: 'geolocation' }))?.state === 'granted';
  } catch {
    return false;
  }
}
