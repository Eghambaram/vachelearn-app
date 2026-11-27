# Progress (imported into every Claude Code session — keep under ~80 lines)

## Current phase / slice
**Phase 3 · People and content — slice 3.6a (publish, versions, archive: schema + API) committed (331a5f6), not pushed; 3.6b UI next.**
Phase 2 approved by the owner 2026-11-13 (exit gate be2af4e…462ba53, CI green); Phase 1 approved (a51d042).

## Last verified
2026-11-27, Node v24.21.0, pnpm 12.8.1, Postgres 18 + Mailpit + RustFS 1.0.4, Next 16.4.6, 3.6a tree on 9a809ae:
- `pnpm verify` exit 0: ignored-source, format, lint (0 errors, 2 old warnings), typecheck, contracts 72, web 816,
  api 678 (incl. the isolation suite), build. E2E not run for 3.6a (no UI change); CI on 9a809ae: 287 e2e passed.

## Done in this phase
Phase 1: `docs/progress-log/2026-10.md` (approved 2026-10-26, a51d042). Phase 2 (2.1–2.6c, client demo, exit gate,
approved 2026-11-13): `docs/progress-log/2026-11.md`.
- 3.1 invitations (5d88451, 608a9a0) · 3.2 groups (57ff2f1) · 3.3 categories, tags, course drafts (65dc400) · 3.4
  storage, assets, course cover (491ac80; CI fix 7d757bd) · 3.5a outline API (4c0cca3) · Next 16.4.6 (812ed8b) ·
  demo dry run (6c534c3) · 3.5b content editor: Content page, outline editing, lesson panel with uploads,
  move buttons, "Move to module", drag (D-139; `@atlaskit/pragmatic-drag-and-drop` 4.0.0) (f8f8427) · 3.5c course
  preview (9a809ae, CI green). Detail: progress log.

## In progress / uncommitted
- Committed, not pushed: slice 3.6a (D-022, D-140–D-142 Confirmed 2026-11-27): migration `20261127060000_course_publishing`
  (`courses.current_published_version_id`, `course_versions.version_note`, pointer + archived-freeze triggers),
  `contracts/course-publishing.ts` (shared `coursePublishIssues`), `courses/course-publishing.service.ts` + 7 routes
  (publish-check, versions, publish, Edit course, discard, archive, restore), content reads fall back to the current
  published version, list filters use it. Tests: `course-publishing.isolation.test.ts` (28) + 14 generated route-rule checks. Isolation audit: 0
  High; race fixed (`FOR SHARE`), other Lows recorded in D-141/D-142. Docs: DECISIONS, DOMAIN_MODEL, API, matrix.

## Next step
Push 3.6a (owner's call). Then 3.6b UI: course header status/version, Publish checklist (from
`/publish-check`, "Go to …" links, note, confirm), Edit course / Discard changes, version history, archive/restore
dialogs, "Published version N" label on Content/preview when no draft; e2e create → publish v1 → edit → v2 →
archive → restore; UX review. Phase 4: D-125 reach on group fan-out; refuse enrolment in archived courses (D-142).

## Blocked on owner
- Confirm D-064 (logo lockup, "Vache" wordmark vs "VacheLearn" product name).
- Review D-070 (resume = first unfinished lesson vs last opened); decide D-076 (verifying suspended tenants'
  certificates).
- Phase 2: review D-080, D-088, D-090, D-095, decide D-099, and the matrix split note (PSA `saved_report.manage`) ·
  D-082 production email provider (launch) · D-114 demo video source and licence.

## Known issues
- 3.4 reviews, logged for later: the nonce CSP must allow the storage origin in `img-src`/`media-src`; a launch check
  that the production bucket is private (Phase 7); an asset `purpose` before any second kind of image, document or video
  upload exists (else a `course.update` holder could expose it as a cover or lesson file, D-133, D-138); the upload cap is per API process; a real video
  provider must bind refs to the tenant (D-006).
- 3.6a interim: with no draft, the Content page and preview show the published version read-only without a label
  until 3.6b. The 3.6 migration was edited after local apply (race fix); local DBs were patched in place — a fresh
  `db:reset` needs the owner's confirmation (`VL_ALLOW_DB_RESET=1`).
- Dev-only audit findings (not in `--prod`): `effect` ≤ 3.22.0 via the Prisma CLI (GHSA-7589-6fvf-x4pw, high),
  `minimatch` < 11.0.1 via ESLint (GHSA-g3hv-75wg-m249) — take with the next Prisma/ESLint bump.
- 3.5c reviews, logged: a broken PDF is found only in the new tab (the asset route's error; a HEAD check or an error
  page would surface it in the preview); at `lg` the outline is drawn left but reached after the lesson by keyboard;
  video captions (no caption files exist yet — the video slice). 3.5b logged: discard prompt for unsaved panel edits
  and orphaned uploads, busy state during a change, controls active after a 409, read-only reason from the API.
- 3.5a reviews, logged: renumbering is one UPDATE per row (≤ ~200, under the draft lock) — a single
  `UPDATE … FROM unnest(…) WITH ORDINALITY` if outlines get slow; migration names must sort after every migration
  they change (the 3.1/3.2 trigger overwrite above).
- 3.3 reviews, logged: every course reader sees the course owner's name and membership id; archived tags/categories
  are refused by the API only (no DB trigger); the course list's published-side filter becomes "current published
  version" in 3.6.
- Older review Lows logged, not fixed (Phase 2 gate, exit gate, 2.3d, 3.2, certificate preview URL, 2.1 rate limits,
  Phase 5 export rules): `docs/progress-log/2026-11.md` "Logged review Lows (moved from PROGRESS)".
- Screen-reader-only name suffix written as `<span className="sr-only"> {name}</span>` loses the space in name
  computation ("AddAsha"): fixed in groups; ~10 earlier components (invitation-list, person-branches, learner
  dashboard, my-learning, player, site chrome, layouts) still use it — small follow-up.
- E2E is load-sensitive on WSL (8 cores, 7 GB RAM): local workers capped at 2 (CI default); full suite ~6 min locally,
  < 1 min on CI. Per-test timeout 60 s; `components.spec.ts` and `course-builder.spec.ts` 90 s (axe on very large
  pages). The Phase 1 demo builder has no drag or "Move to module" (the real Content page does, 3.5b). Unit tests too: with api
  + web in parallel, two web component tests once hit the 15 s timeout (2026-10-27); green on rerun — watch for repeats.
- Stopping a local `next start`: the process renames itself `next-server`, so `pkill -f "next start"` misses it (and a
  plain pattern kills the calling shell). Kill the PID from `ss -ltnp | grep :3100`. A stale server on 3100 is
  reused by Playwright (`reuseExistingServer`) and serves an old build.
- Before any public deployment (security reviews 1.5.7, 2.3d, demo): nonce-based `script-src` CSP for the web, HSTS at
  the edge (checked), `API_INTERNAL_URL` set (the build only warns), the web→API hop private or https,
  `ENABLE_DEMO_CONTENT` unset (nothing enforces it — `next start` always runs as production, so a NODE_ENV guard cannot
  tell a local demo apart; since the Phase 2 gate it shows samples only in the two seeded `demo-*` tenants), no
  `.dockerignore` yet (add one excluding env files, `public/demo-media`, `.next/cache` before Phase 7 images).
- E2E resets the test database's rate-limit counters before each sign-in/set-password (`e2e-reset-limits`, `*_test`
  only); never run the API tests and e2e at the same time (shared `vachelearn_test`).
- `guard-secrets.mjs` blocks any shell command whose text names a real env file (even in commit messages, file
  content written via heredoc, or code such as `r.key`) — use the Write tool or reword; don't weaken the hook.
