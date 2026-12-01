import { describe, expect, it } from 'vitest';
import { formatZulu, msToNextMinute } from './zulu';

describe('formatZulu', () => {
  it('shows UTC hours and minutes with a Z', () => {
    expect(formatZulu(new Date('2026-11-30T14:32:59Z'))).toBe('14:32Z');
  });

  it('pads early hours and ignores the local offset', () => {
    expect(formatZulu(new Date('2026-11-30T03:05:00-05:00'))).toBe('08:05Z');
    expect(formatZulu(new Date('2026-12-01T00:00:00Z'))).toBe('00:00Z');
  });
});

describe('msToNextMinute', () => {
  it('waits until the next whole minute', () => {
    expect(msToNextMinute(new Date('2026-11-30T14:32:15.500Z'))).toBe(44_500);
    expect(msToNextMinute(new Date('2026-11-30T14:32:00Z'))).toBe(60_000);
  });
});
