import type { DeviceKind } from '../../logbook';

/**
 * Phone or computer, for naming who wrote the synced copy. The window's width says nothing here (a narrow window on a
 * Mac is still a computer), so it asks the browser, else reads the user agent.
 */
export function deviceKind(browser: { userAgent: string; userAgentData?: { mobile: boolean } } = navigator): DeviceKind {
  const mobile = browser.userAgentData?.mobile ?? /Android|iPhone|iPod|Mobi/.test(browser.userAgent);
  return mobile ? 'phone' : 'computer';
}
