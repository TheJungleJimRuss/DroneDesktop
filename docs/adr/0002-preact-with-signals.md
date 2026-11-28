# Preact with signals instead of the template's vanilla DOM

The new-pwa template has no UI framework. This app has five tabs, a live flight timer, a Stop bar shown on every tab while a flight runs, and many small forms, which would mean hand-rolling rendering and state across about ten screens. We use Preact (about 4 KB, JSX and TypeScript) with `@preact/signals`, so the running flight and timer are one signal that every tab reads without re-rendering whole screens.

## Considered Options

- **Svelte 5**: an equally good fit with smaller output and scoped styles; passed over for the React-style ecosystem and the code agents write most reliably.
- **React**: the same model, about 45 KB heavier for nothing this app needs.
- **No framework**: smallest bundle, most hand-written UI plumbing.
