# Proposal

## Why

The fork has no upstream remote, CI has never run on it, and CI and Dependabot assume a Rust server that will be replaced. This is repository setup, not product behaviour.

## What Changes

- Add `upstream` remote `https://github.com/AstralDrift/draw-party-game.git` (fetch-only reference; no merging planned).
- Owner enables GitHub Actions on the fork. Verify the existing `ci.yml` runs green on `main` before the port starts, so the port has a baseline.
- Review `.github/dependabot.yml`: keep `npm` and `github-actions`; the `cargo` entry is removed by the port change once Rust is gone.
- Check `.github/PULL_REQUEST_TEMPLATE.md` for upstream-specific text.
- Remove `openspec/handover.md` once all changes are accepted (owner request).
- Decide whether `openspec/` and `graphify-out/` and `.claude/` are committed. `.claude/` and `graphify-out/` are probably ignored; confirm.

## Capabilities

### New Capabilities

### Modified Capabilities

## Impact
No code behaviour change. No new port, env var, volume, or CPU/RAM. `.git/config` and GitHub settings only.

## Assumptions (as questions)
- Should `openspec/` be committed to the public repo? (Assumed yes, it contains no secrets.)
- Should `.claude/` and `graphify-out/` go into `.gitignore`?

## Risks
- Actions enabled on a fork run on every push: minutes cost. Mitigation: CI already limited to PR and `main`.

## Out of scope
- Deployment repository, image publishing, release automation.
