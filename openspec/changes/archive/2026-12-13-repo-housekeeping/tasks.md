# Tasks

## 1. Remotes and CI

- [x] 1.1 `git remote add upstream https://github.com/AstralDrift/draw-party-game.git`. Verify: `git remote -v` lists `upstream`.
- [x] 1.2 (CI is green on pull requests; it no longer runs on pushes to main) Owner enables Actions on the fork (GitHub UI, owner action). Verify: `gh run list` shows a green `CI` run on `main`.
- [x] 1.3 Review `dependabot.yml` and PR template for upstream text; edit if needed. (Reviewed: no upstream text. Both still reference Rust/cargo; the port change edits them.) Verify: file diff reviewed; Dependabot config validates in the GitHub UI.

## 2. Repo hygiene

- [x] 2.1 Decide commit/ignore for `.claude/`, `graphify-out/`, `openspec/`; update `.gitignore`. Verify: `git status` shows only intended files.
- [x] 2.2 After owner accepts the plan, delete `openspec/handover.md`. Verify: file gone, committed.
