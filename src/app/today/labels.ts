/** "Crash check" for one crash, "Crash check · 2 crashes" for more. */
export const crashCheckLabel = (crashes: number): string => (crashes > 1 ? `Crash check · ${crashes} crashes` : 'Crash check');

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "Dec 10" from YYYY-MM-DD. */
export function shortDate(date: string): string {
  const [, month, day] = date.split('-').map(Number);
  return `${MONTHS[month - 1]} ${day}`;
}
