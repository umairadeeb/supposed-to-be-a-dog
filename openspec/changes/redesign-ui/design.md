# Design

## Context
Current styling lives in `client/src/design/layout.css` and `components.css` (both large) and `DESIGN.md` (glass look). Recent upstream commits turned the TV into a "game-show stage" and rebuilt the phone controller layout.

## Goals / Non-Goals
**Goals:** a coherent Jackbox/Luna-like look: bold colour, big type, playful motion, clear states.
**Non-Goals:** a UI framework swap; canvas/engine rendering.

## Decisions
- **Plain CSS with custom properties** (existing approach), not a CSS-in-JS or utility framework. Alternative: Tailwind. Rejected: a build and tooling change with no need.
- **Tokens first** (`tokens.css`), then components, then per-screen layouts, in that order, so reviews stay small.
- **Self-hosted open-licence fonts** (subset woff2) for the LAN-offline rule. Alternative: system fonts only. Fallback if font licensing or size is a concern.
- **Screenshot tests** with Playwright for each screen at phone, tablet, and TV sizes; baselines committed.
- **Per-screen migration with a feature flag** is not used; the redesign lands screen by screen, each PR leaves the app consistent through shared tokens.
- **Original assets only**: mascot and logo drawn as SVG for this project.

## Risks / Trade-offs
- Two visual systems coexist during migration → migrate shared components first, screens after.
- Heavy animation on low-end phones → use transform/opacity only; test throttled CPU.

## Open Questions
- Final palette and mascot style: decide from 2 or 3 mock screens produced in task 1.2.
