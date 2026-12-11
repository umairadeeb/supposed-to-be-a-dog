# Tasks

## 1. Remotes and CI

- [ ] 1.1 `git remote add upstream https://github.com/AstralDrift/draw-party-game.git`. Verify: `git remote -v` lists `upstream`.
- [ ] 1.2 Owner enables Actions on the fork (GitHub UI, owner action). Verify: `gh run list` shows a green `CI` run on `main`.
- [ ] 1.3 Review `dependabot.yml` and PR template for upstream text; edit if needed. Verify: file diff reviewed; Dependabot config validates in the GitHub UI.

## 2. Repo hygiene

- [ ] 2.1 Decide commit/ignore for `.claude/`, `graphify-out/`, `openspec/`; update `.gitignore`. Verify: `git status` shows only intended files.
- [ ] 2.2 After owner accepts the plan, delete `openspec/handover.md`. Verify: file gone, committed.
