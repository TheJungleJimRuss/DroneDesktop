---
title: Motion tokens and reduced-motion rewrite
labels: [wayfinder:build]
status: closed
assignee: claude
blocked_by: []
---

**What to build:** the shared timing vocabulary every later ticket uses, and a reduced-motion rule that keeps short fades instead of killing all transitions. Spec sections: Rules.

- [x] Duration and easing tokens from the spec live in the theme-independent root token block, documented in its header comment.
- [x] The blanket "no transitions or animations" reduced-motion rule is replaced: under reduced motion, transitions and animations are capped at 100 ms and view-transition animations are off; movement is written only under `no-preference` from here on.
- [x] A token test asserts the motion tokens exist and none is longer than 260 ms.
- [x] `npm run check` green.

## Resolution

`src/styles/tokens.css` `:root` holds `--dur-press` 100ms, `--dur-quick` 160ms, `--dur-move` 240ms, `--ease-out`, `--ease-in` (header comment updated). `src/styles/base.css`: under `prefers-reduced-motion: reduce` the `--dur-*` tokens drop to 100ms, every element, pseudo-element and `::backdrop` gets `animation-duration` / `transition-duration` 100ms and `animation-iteration-count: 1` (all `!important`), and `::view-transition-*` animations are off; a comment says movement goes only under `no-preference`. CSS can't cap only non-zero durations, so a 0s transition also becomes 100ms under reduce (harmless for fades). New "Motion tokens" tests in `src/styles/tokens.test.ts`. `npm run check`: 403 tests green. No component had transitions or animations yet, so nothing visible changed.
