import { effect } from '@preact/signals';
import { render } from 'preact';
import { registerSW } from 'virtual:pwa-register'; // vite-plugin-pwa wraps workbox-window
import './styles/fonts.css';
import './styles/tokens.css';
import './styles/base.css';
import './styles/dialogs.css';
import './styles/transitions.css';
import { App } from './app/App';
import { Screen } from './app/screens/Screen';
import { LogbookContext } from './app/logbook-context';
import { startRouter } from './app/router';
import { startAutoSync, syncAtLaunch } from './app/sync/auto-sync';
import { deviceKind } from './app/sync/device-kind';
import { configuredProvider } from './app/sync/firebase-provider';
import { createSync, SyncContext } from './app/sync/sync-controller';
import { followTheme, ThemeContext } from './app/theme';
import { updates } from './app/updates';
import { version } from '../package.json';
import { openLogbook, systemClock } from './logbook';

const root = document.querySelector('#app')!;

// iOS Safari applies :active (the press feedback in base.css) only once the page listens for touches.
document.addEventListener('touchstart', () => {}, { passive: true });

// Prompt-style update: the new worker waits until the user taps Reload on the banner.
// Registered first, so a fixed version can still arrive if the logbook fails to open.
const updateSW = registerSW({ onNeedRefresh: () => updates.newVersionWaiting() });

try {
  const logbook = await openLogbook({ clock: systemClock, appVersion: version });
  // Applied before the first render, so a Night launch never flashes Day.
  const theme = await followTheme(logbook, document.documentElement);
  // The browser chrome follows the page background token of the applied theme.
  const chrome = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  effect(() => {
    void theme.theme.value; // re-run on every theme change
    const background = getComputedStyle(document.documentElement).getPropertyValue('--color-bg').trim();
    if (chrome && background) chrome.content = background;
  });

  // The installed app asks the browser not to evict its data (iOS Safari can evict unpersisted storage).
  if (isInstalled()) void logbook.requestPersistence();

  // Sync (when configured and on) goes first: before the app writes anything by itself, and listening from now on
  // so that what it does write gets sent. Nothing here waits long, or at all offline.
  const provider = configuredProvider();
  const sync = provider ? await createSync(logbook, provider, deviceKind()) : null;
  const online = () => navigator.onLine;
  if (sync) startAutoSync(logbook, sync, { page: document, network: window, online });
  await syncAtLaunch(sync, online);

  // A forgotten session closes itself before the first screen, so a stale one never sends the app to Fly.
  await logbook.closeStale();
  const staleCheck = () => void logbook.closeStale();
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && staleCheck());
  setInterval(staleCheck, 60_000);

  // Opens on Fly while a session runs, else on Today.
  const sessionRunning = (await logbook.fieldState()).session !== undefined;
  startRouter(() => (sessionRunning ? 'fly' : 'today'));

  render(
    <LogbookContext.Provider value={logbook}>
      <ThemeContext.Provider value={theme}>
        <SyncContext.Provider value={sync}>
          <App onReload={() => void updateSW(true)} />
        </SyncContext.Provider>
      </ThemeContext.Provider>
    </LogbookContext.Provider>,
    root,
  );
} catch (error) {
  // Private browsing, a full disk or a blocked upgrade: say so instead of showing a blank page.
  console.error('Could not open the logbook', error);
  render(<StorageUnavailable />, root);
}

function StorageUnavailable() {
  return (
    <Screen title="Can't open the logbook" kicker="This browser isn't letting the app store data.">
      <p>Close other DroneDesktop tabs, leave private browsing, or free up some space, then reload.</p>
    </Screen>
  );
}

function isInstalled(): boolean {
  const iosStandalone = (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return iosStandalone || matchMedia('(display-mode: standalone)').matches;
}
