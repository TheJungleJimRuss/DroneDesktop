---
title: Ember night theme
labels: [ready-for-agent]
status: open
assignee:
blocked_by: [01]
spec: ../logbook-v1.md
---

# 18: Ember night theme

**What to build:** A Day / Night choice under More › Appearance switches the app to the warm, low-blue Ember theme.

**Blocked by:** 01 (App shell and data module skeleton)

**Status:** ready-for-agent

**Spec user stories:** 108 (see [the v1 spec](../logbook-v1.md)).

- [ ] Appearance under More offers Day / Night, default Day, saved in settings (and so in the backup); the system light/dark setting is ignored.
- [ ] Night applies the Ember token override from the spec (background, ink, titles, arch bands without blues, timer digits, buttons, running band, charge-state colours); layout, type and shapes are unchanged.
- [ ] Every text/background pair in both themes meets WCAG AA contrast, checked when the tokens are written.
- [ ] Verified at phone width with screenshots of Fly (running flight), Today and Packs in both themes.
