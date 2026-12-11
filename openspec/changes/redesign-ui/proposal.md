# Proposal

## Why

The owner wants a modern game interface in the style of Jackbox and Amazon Luna instead of the current look. Doing it after the framework and host-screen changes means the new screens (mode picker, phone creation, phone reveal) are designed once.

## What Changes

- New design system: tokens (colour, type, spacing, motion), logo/wordmark for the new name, sound and animation language, in `client/src/design/` and `DESIGN.md`.
- Restyle every screen: home, lobby, mode picker, drawing, guessing, voting, reveal, scores, for phone and TV layouts.
- TV layout: large, readable at distance, stage-like. Phone layout: thumb-friendly, one action per screen.
- Keep accessibility basics: contrast, tap target size, reduced motion.
- The existing glass-style CSS (`layout.css`, `components.css`) is replaced rather than patched.

## Capabilities

### New Capabilities
- `ui-design-system`: visual tokens, layout rules for phone and TV, motion and accessibility rules.

### Modified Capabilities

## Impact
- `client/src/design/**`, components, e2e visual tests, `DESIGN.md`, `docs/design.md`. No server change, no new port, env var, or volume. Bundle size must stay modest; no game engine (Phaser/Pixi) unless a concrete need appears (none found).

## Assumptions (as questions)
- Reference images or a mood board for "Jackbox and Luna"? I can only use text; supply any examples you like.
- Dark theme only, or light too? (Assumed dark only.)
- Mascot or dog illustration wanted? (Assumed yes: simple vector, original art, no copyrighted characters.)
- Fonts: OK to self-host an open-licence font (no external CDN)? (Assumed yes; must work offline on a LAN.)
- Sound effects: keep current set or new? (Assumed keep, restyle later.)

## Risks
- Large visual diff hides regressions. Mitigation: screenshot tests per screen and viewport before and after.
- TV browsers (tvbro) have weak CSS support. Mitigation: keep the existing `e2e:tv` and `e2e:tvbro` suites green; no `:has()` dependence.
- Copying Jackbox or Luna branding. Mitigation: take only general style cues, original assets.

## Out of scope
- Server changes, new modes, new gameplay, localisation.
