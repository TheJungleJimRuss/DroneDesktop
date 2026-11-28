# Issue tracker: local markdown

Issues live as markdown files in the repo; no remote tracker.

## Wayfinding operations
- **Map**: `docs/wayfinder/<effort>/map.md`, frontmatter `labels: [wayfinder:map]`.
- **Ticket (child issue)**: `docs/wayfinder/<effort>/NN-<slug>.md`. `NN` is its id. Frontmatter: `title`, `labels: [wayfinder:<type>]`, `status: open|closed`, `assignee` (empty = unclaimed), `blocked_by: [NN, ...]`.
- **Blocking**: the `blocked_by` list (no native relationship available).
- **Claim**: set `assignee` before any work.
- **Frontier query**: tickets with `status: open`, empty `assignee`, and every `blocked_by` ticket closed.
- **Resolve**: append a `## Resolution` section (the resolution comment), set `status: closed`, add a line to the map's Decisions so far.
