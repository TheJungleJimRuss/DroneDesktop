/** App identity for the manifest. The <title> lives in index.html and the icon in public/icon.svg. */
export const app = {
  name: 'DroneDesktop',
  shortName: 'Drone Log', // home-screen label, keep under 12 characters
  description: 'A personal, offline drone logbook: flights, packs, aircraft and Part 107 records.',
  themeColor: '#F5ECD2', // Wheatfield, the Day background
  backgroundColor: '#F5ECD2',
};

/**
 * GitHub Pages serves a project site at /<repo>/. CI sets BASE_PATH from the repo name
 * (see .github/workflows/deploy.yml). Locally, without BASE_PATH, the app is served at /.
 * Always starts and ends with a slash.
 */
export function basePath(env: Record<string, string | undefined>): string {
  const raw = (env.BASE_PATH ?? '/').trim();
  const withLead = raw.startsWith('/') ? raw : `/${raw}`;
  return withLead.endsWith('/') ? withLead : `${withLead}/`;
}
