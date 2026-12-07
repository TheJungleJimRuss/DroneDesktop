import { describe, expect, it } from 'vitest';
import { deviceKind } from './device-kind';

const ANDROID = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36';
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';

describe('device kind', () => {
  it('takes the browser at its word when it says whether it is mobile', () => {
    expect(deviceKind({ userAgent: MAC, userAgentData: { mobile: true } })).toBe('phone');
    expect(deviceKind({ userAgent: ANDROID, userAgentData: { mobile: false } })).toBe('computer');
  });

  it('otherwise reads the user agent', () => {
    expect(deviceKind({ userAgent: ANDROID })).toBe('phone');
    expect(deviceKind({ userAgent: IPHONE })).toBe('phone');
    expect(deviceKind({ userAgent: MAC })).toBe('computer');
  });
});
