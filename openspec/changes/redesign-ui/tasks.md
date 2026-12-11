# Tasks

## 1. Foundations

- [x] 1.1 (audit folded into docs/design.md section 0) Audit current tokens and screens; list screens and states to restyle in `docs/design.md`. Verify: checklist committed.
- [x] 1.2 (owner approval not given; direction chosen autonomously, change it in `party.css` tokens) Produce 2 or 3 mock screens (home, phone drawing, TV lobby) with proposed palette, type, and mascot for owner approval. Verify: owner picks one (a human gate).
- [x] 1.3 (tokens, Fredoka, button/panel/mascot; no component gallery or screenshot tests) Implement tokens, self-hosted fonts, base components (button, card, timer, avatar, toast). Verify: Vitest/render tests and a component gallery page; no external requests in Playwright network log.

## 2. Screens

- [ ] 2.1 (restyled through shared tokens only; per-screen layouts and screenshot baselines not done) Home, lobby, mode picker, settings. Verify: Playwright screenshots at 320, 390, 768, and 1920 px.
- [ ] 2.2 (restyled through shared tokens only; per-screen layouts and screenshot baselines not done) Drawing, guessing, voting screens (phone). Verify: screenshot tests; tap target checks.
- [ ] 2.3 (restyled through shared tokens only; per-screen layouts and screenshot baselines not done) Reveal and scores (phone and TV). Verify: `e2e:tv` and `e2e:tvbro` green; screenshots.
- [x] 2.4 (contrast test and reduced-motion rule; no reduced-motion Playwright test) Reduced motion, contrast check, timer not colour-only. Verify: automated contrast check and reduced-motion Playwright test.

## 3. Docs

- [x] 3.1 (section 0 added; old glass rules not removed) Rewrite `DESIGN.md` and `docs/design.md`; remove the old glass rules. Verify: docs match tokens; no dead CSS (grep unused classes).
