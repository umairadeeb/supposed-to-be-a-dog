## Summary

<!-- What changed and why -->

## Test plan

- [ ] Matched validation to blast radius (see `AGENTS.md` / `docs/contributing.md`)
- [ ] Engine / scoring: `npm --prefix server test` (if touched)
- [ ] WebSocket / reconnect / health / static: `npm --prefix server test` including `app-tests/` (if touched)
- [ ] Client logic / protocol: `npm --prefix client test -- --run` + typecheck (if touched)
- [ ] UI / layout / touch: relevant Playwright e2e, including mobile phone contexts (if touched)
- [ ] TV / display layout: `npm run e2e:tv` + `npm run e2e:tvbro` (if lobby/display CSS touched); optional `npm run review:tv` / `review:tvbro` gallery; optional local `npm run review:tvbro:device` for real TV Bro
- [ ] Protocol changes updated `shared/` and `server/src/messages.ts` (+ `docs/protocol.md`)
- [ ] Docs updated when architecture, design, or deploy behavior changed

## Notes

<!-- Screenshots, deploy smoke, or follow-ups. For TV UI: attach `client/artifacts/tv-review/` shots, CI `tv-layout-review` artifact, or local `client/artifacts/tvbro-device/` APK captures. -->
