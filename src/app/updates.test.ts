import { describe, expect, it } from 'vitest';
import { createUpdateGate } from './updates';

describe('update banner gate', () => {
  it('stays hidden until a new version is waiting', () => {
    const gate = createUpdateGate();
    expect(gate.showBanner.value).toBe(false);
    gate.newVersionWaiting();
    expect(gate.showBanner.value).toBe(true);
  });

  it('is held back while any hold is active, and shows when the last hold is released', () => {
    const gate = createUpdateGate();
    const releaseFlight = gate.holdUpdates();
    const releaseOther = gate.holdUpdates();
    gate.newVersionWaiting();
    expect(gate.showBanner.value).toBe(false);
    releaseFlight();
    expect(gate.showBanner.value).toBe(false);
    releaseOther();
    expect(gate.showBanner.value).toBe(true);
  });

  it('ignores a release called twice', () => {
    const gate = createUpdateGate();
    const releaseA = gate.holdUpdates();
    gate.holdUpdates();
    gate.newVersionWaiting();
    releaseA();
    releaseA();
    expect(gate.showBanner.value).toBe(false);
  });

  it('hides when dismissed with Later', () => {
    const gate = createUpdateGate();
    gate.newVersionWaiting();
    gate.dismiss();
    expect(gate.showBanner.value).toBe(false);
  });
});
