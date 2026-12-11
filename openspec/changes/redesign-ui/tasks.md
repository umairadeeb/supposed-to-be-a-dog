# Tasks

## 1. Foundations

- [ ] 1.1 Audit current tokens and screens; list screens and states to restyle in `docs/design.md`. Verify: checklist committed.
- [ ] 1.2 Produce 2 or 3 mock screens (home, phone drawing, TV lobby) with proposed palette, type, and mascot for owner approval. Verify: owner picks one (a human gate).
- [ ] 1.3 Implement tokens, self-hosted fonts, base components (button, card, timer, avatar, toast). Verify: Vitest/render tests and a component gallery page; no external requests in Playwright network log.

## 2. Screens

- [ ] 2.1 Home, lobby, mode picker, settings. Verify: Playwright screenshots at 320, 390, 768, and 1920 px.
- [ ] 2.2 Drawing, guessing, voting screens (phone). Verify: screenshot tests; tap target checks.
- [ ] 2.3 Reveal and scores (phone and TV). Verify: `e2e:tv` and `e2e:tvbro` green; screenshots.
- [ ] 2.4 Reduced motion, contrast check, timer not colour-only. Verify: automated contrast check and reduced-motion Playwright test.

## 3. Docs

- [ ] 3.1 Rewrite `DESIGN.md` and `docs/design.md`; remove the old glass rules. Verify: docs match tokens; no dead CSS (grep unused classes).
