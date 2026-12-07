import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { memoryRemoteCopy, openLogbook, type Logbook, type RemoteCopy } from '../../logbook';
import { startAutoSync, syncAtLaunch } from './auto-sync';
import { createSync, type Sync } from './sync-controller';

let now = new Date('2026-12-07T09:00:00');
const clock = { now: () => now };
const hoursPass = (hours: number) => (now = new Date(now.getTime() + hours * 3_600_000));
let opened: Logbook[] = [];
let stops: (() => void)[] = [];
let n = 0;
let shared: RemoteCopy;
/** How the computer's connection behaves, and how often it reached for the synced copy. */
let reachable: boolean;
let reads: number;
let writes: number;
let atOnce: number;
let mostAtOnce: number;
/** Holds every read until resolved: a connection that is slow, not gone. */
let gate: Promise<void>;
let remote: RemoteCopy;

beforeEach(() => {
  now = new Date('2026-12-07T09:00:00');
  shared = memoryRemoteCopy('pilot');
  reachable = true;
  reads = writes = atOnce = mostAtOnce = 0;
  gate = Promise.resolve();
  remote = {
    account: 'pilot',
    async read() {
      reads++;
      mostAtOnce = Math.max(mostAtOnce, ++atOnce);
      try {
        await gate;
        if (!reachable) throw new Error('offline');
        return await shared.read();
      } finally {
        atOnce--;
      }
    },
    async write(copy, expected) {
      writes++;
      if (!reachable) throw new Error('offline');
      return shared.write(copy, expected);
    },
  };
});

afterEach(async () => {
  stops.forEach((stop) => stop());
  stops = [];
  await Promise.all(opened.map((l) => l.delete()));
  opened = [];
});

async function device(): Promise<Logbook> {
  const logbook = await openLogbook({ name: `test-auto-sync-${++n}`, clock, storage: null });
  opened.push(logbook);
  return logbook;
}

const phoneSends = (phone: Logbook) => phone.syncNow(shared, { device: 'phone' });
const addAircraft = (l: Logbook, name: string) => l.addAircraft({ name, kind: 'fpv' });
const aircraftNames = async (l: Logbook): Promise<string[]> =>
  JSON.parse((await l.createBackup()).text).tables.aircraft.map((a: { name: string }) => a.name);

const provider = () => ({
  session: async () => ({ account: { id: 'pilot', email: 'pilot@example.com' }, remote }),
  signIn: async () => true,
  signOut: async () => {},
});

/** A computer in step with a phone, with sync on. */
async function paired({ session = false } = {}) {
  const phone = await device();
  const aircraftId = await addAircraft(phone, 'Nazgul');
  const [packId] = await phone.addPacks({ count: 1, fits: [aircraftId] });
  if (session) await phone.startSession({ spotId: await phone.addSpot({ name: 'Park' }) });
  await phoneSends(phone);
  const computer = await device();
  await computer.syncNow(shared, { device: 'computer' });
  await computer.setSyncEnabled(true);
  const sync = await createSync(computer, provider(), 'computer');
  return { phone, computer, sync, aircraftId, packId };
}

/** The window and document the triggers listen to. */
function surroundings() {
  const page = Object.assign(new EventTarget(), { visibilityState: 'visible' });
  const network = new EventTarget();
  const around = { page, network, online: () => around.isOnline, isOnline: true, delayMs: 30 };
  return around;
}

function watch(logbook: Logbook, sync: Sync) {
  const around = surroundings();
  stops.push(startAutoSync(logbook, sync, around));
  return around;
}

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
/** Long enough for any change delay to run out and the sync it starts to finish. */
const settle = () => pause(150);

describe('at launch', () => {
  /** The pilot left a session open here; the phone has changed the synced copy since. */
  async function forgotten() {
    const pair = await paired({ session: true });
    await addAircraft(pair.phone, 'Mavic');
    await phoneSends(pair.phone);
    hoursPass(4);
    return pair;
  }
  const launch = async ({ computer, sync }: { computer: Logbook; sync: Sync }, online = true) => {
    await syncAtLaunch(sync, () => online, 50);
    await computer.closeStale(); // as main.tsx does next
  };

  it('takes the newer synced copy before closing a stale session, with no question', async () => {
    const pair = await forgotten();
    await launch(pair);
    expect(pair.sync.last.value).toEqual({ outcome: 'applied' });
    expect(await aircraftNames(pair.computer)).toEqual(['Nazgul', 'Mavic']);
    expect((await pair.computer.fieldState()).session).toBeUndefined(); // then closed here too
  });

  it('does not wait for a slow connection, and still raises no conflict when it answers', async () => {
    const pair = await forgotten();
    let answer!: () => void;
    gate = new Promise((resolve) => (answer = resolve));
    await launch(pair); // returns though the copy has not arrived
    expect(await aircraftNames(pair.computer)).toEqual(['Nazgul']);
    answer();
    await settle();
    expect(pair.sync.last.value).toEqual({ outcome: 'applied' });
    expect(await aircraftNames(pair.computer)).toEqual(['Nazgul', 'Mavic']);
  });

  it('does not try while offline, and raises no conflict once back online', async () => {
    const pair = await forgotten();
    await launch(pair, false);
    expect(reads).toBe(0);
    expect(await pair.sync.run()).toEqual({ outcome: 'applied' });
  });

  it('does nothing when sync is off or there is none', async () => {
    const { computer, sync } = await paired();
    await sync.turnOff();
    reads = 0;
    await syncAtLaunch(sync, () => true);
    await syncAtLaunch(null, () => true);
    expect(reads).toBe(0);
    expect(await computer.syncEnabled()).toBe(false);
  });
});

describe('while the app is open', () => {
  it('syncs on return to the app, but not on leaving it', async () => {
    const { phone, computer, sync } = await paired();
    const around = watch(computer, sync);
    await addAircraft(phone, 'Mavic');
    await phoneSends(phone);

    around.page.visibilityState = 'hidden';
    around.page.dispatchEvent(new Event('visibilitychange'));
    await settle();
    expect(await aircraftNames(computer)).toEqual(['Nazgul']);

    around.page.visibilityState = 'visible';
    around.page.dispatchEvent(new Event('visibilitychange'));
    await settle();
    expect(await aircraftNames(computer)).toEqual(['Nazgul', 'Mavic']);
  });

  it('syncs on coming back online', async () => {
    const { phone, computer, sync } = await paired();
    const around = watch(computer, sync);
    await addAircraft(phone, 'Mavic');
    await phoneSends(phone);
    around.network.dispatchEvent(new Event('online'));
    await settle();
    expect(await aircraftNames(computer)).toEqual(['Nazgul', 'Mavic']);
  });

  it('sends a change a moment after the last one, not at once', async () => {
    const { computer, sync } = await paired();
    watch(computer, sync);
    await addAircraft(computer, 'Mavic');
    await addAircraft(computer, 'Avata');
    expect(writes).toBe(0);
    await settle();
    expect(writes).toBe(1);
    expect((await shared.read())!.revision).toBe(2);
  });

  it('does not set itself off again after sending or applying', async () => {
    const { phone, computer, sync } = await paired();
    const around = watch(computer, sync);
    await addAircraft(computer, 'Mavic');
    await pause(500);
    // the send, then at most one look prompted by noting that it was sent
    expect(writes).toBe(1);
    expect(reads).toBeLessThanOrEqual(2);

    await phone.syncNow(shared, { device: 'phone' }); // takes Mavic
    await addAircraft(phone, 'Avata');
    await phoneSends(phone);
    reads = writes = 0;
    around.network.dispatchEvent(new Event('online'));
    await pause(500);
    expect(sync.last.value).toEqual({ outcome: 'nothing' });
    expect(reads).toBeLessThanOrEqual(2);
    expect(writes).toBe(0);
  });

  it('never runs two at once', async () => {
    const { computer, sync } = await paired();
    const around = watch(computer, sync);
    let answer!: () => void;
    gate = new Promise((resolve) => (answer = resolve));
    around.network.dispatchEvent(new Event('online'));
    around.page.dispatchEvent(new Event('visibilitychange'));
    await addAircraft(computer, 'Mavic');
    await settle();
    answer();
    await settle();
    expect(mostAtOnce).toBe(1);
    expect(writes).toBe(1);
  });

  it('leaves the synced copy alone while offline', async () => {
    const { computer, sync } = await paired();
    const around = watch(computer, sync);
    around.isOnline = false;
    reads = 0;
    await addAircraft(computer, 'Mavic');
    around.page.dispatchEvent(new Event('visibilitychange'));
    await settle();
    expect(reads).toBe(0);
    around.isOnline = true;
    around.network.dispatchEvent(new Event('online'));
    await settle();
    expect(writes).toBe(1);
  });

  it('stops listening when told to', async () => {
    const { computer, sync } = await paired();
    const around = surroundings();
    const stop = startAutoSync(computer, sync, around);
    await addAircraft(computer, 'Mavic');
    stop();
    around.network.dispatchEvent(new Event('online'));
    await settle();
    expect(writes).toBe(0);
  });
});

describe('flying', () => {
  it('holds everything while a flight runs, then syncs after Stop', async () => {
    const { computer, sync, aircraftId, packId } = await paired({ session: true });
    watch(computer, sync);
    await computer.startFlight({ aircraftId, packId });
    reads = 0;
    await settle();
    expect(sync.last.value).toEqual({ outcome: 'flight-running' });
    expect(reads).toBe(0);
    await computer.stopFlight({});
    await settle();
    expect((await shared.read())!.revision).toBe(2);
  });

  it('never makes Start or Stop wait for the synced copy', async () => {
    const { computer, sync, aircraftId, packId } = await paired({ session: true });
    watch(computer, sync);
    gate = new Promise(() => {}); // the connection never answers
    void sync.run();
    await settle();
    await computer.startFlight({ aircraftId, packId });
    await computer.stopFlight({});
    expect((await computer.fieldState()).flight).toBeUndefined();
  });
});

describe('what needs the pilot', () => {
  it('counts failures in a row, and forgets them once a sync gets through', async () => {
    const { sync } = await paired();
    reachable = false;
    await sync.run();
    await sync.run();
    expect(sync.failures.value).toBe(2);
    reachable = true;
    await sync.run();
    expect(sync.failures.value).toBe(0);
  });

  it('remembers a waiting choice through a failed try, until it is answered', async () => {
    const { phone, computer, sync } = await paired();
    await addAircraft(phone, 'Mavic');
    await phoneSends(phone);
    await addAircraft(computer, 'Avata');
    const question = await sync.run();
    expect(sync.waiting.value).toBe('conflict');
    reachable = false;
    await sync.run();
    expect(sync.waiting.value).toBe('conflict');
    reachable = true;
    const { revision, account } = question as { revision: number; account?: string };
    await sync.answer({ keep: 'synced', revision, account });
    expect(sync.waiting.value).toBeUndefined();
  });
});
