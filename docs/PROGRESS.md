# Progress (imported into every Claude Code session — keep under ~80 lines)

## Current phase / slice
**Phase 3 · People and content — slice 3.7a (catalog API) built and verified, uncommitted. 3.6b pushed (e1cead6, CI green).**
Phase 2 approved by the owner 2026-11-13 (exit gate be2af4e…462ba53, CI green); Phase 1 approved (a51d042).

## Last verified
2026-12-01, Node v24.21.0, pnpm 12.8.1, Postgres 18 + Mailpit + RustFS 1.0.4, Next 16.4.6, 3.7a tree on e1cead6:
- Each gate run on its own: ignored-source, format, lint (0 errors, 2 old warnings), typecheck, contracts 72, web
  855, api 704 (incl. the isolation suite), build — all exit 0. `pnpm verify` itself failed twice on web component
  timeouts (3, then 6, in unrelated files; load average ~13) — see Known issues. E2E not run (no UI change).
- CI on e1cead6 (3.6b): green (verify + e2e, 12m35s).

## Done in this phase
Phase 1: `docs/progress-log/2026-10.md` (approved 2026-10-26, a51d042). Phase 2 (2.1–2.6c, client demo, exit gate,
approved 2026-11-13): `docs/progress-log/2026-11.md`.
- 3.1 invitations (5d88451, 608a9a0) · 3.2 groups (57ff2f1) · 3.3 categories, tags, course drafts (65dc400) · 3.4
  storage, assets, course cover (491ac80; CI fix 7d757bd) · 3.5a outline API (4c0cca3) · Next 16.4.6 (812ed8b) ·
  demo dry run (6c534c3) · 3.5b content editor: Content page, outline editing, lesson panel with uploads,
  move buttons, "Move to module", drag (D-139; `@atlaskit/pragmatic-drag-and-drop` 4.0.0) (f8f8427) · 3.5c course
  preview (9a809ae, CI green) · 3.6a publishing API (331a5f6) · 3.6b publishing UI (e1cead6, CI green). Detail:
  progress log.

## In progress / uncommitted
- Slice 3.7a (D-143–D-145 Confirmed 2026-12-01; verified, not committed): `contracts/catalog.ts`,
  `catalog/catalog-courses.{service,controller}.ts` (`GET /catalog/courses`, `/:id`, `/:id/cover`, `catalog.browse`),
  `AssetsService.coverAccess` (cover-only, one query), draft `visibility` (contracts, `courses.service.ts`), tests
  `catalog.isolation.test.ts` (20) + 6 generated route checks. Isolation audit: 0 High/Medium; Lows fixed or logged.
  Docs: DECISIONS, API, matrix note, DOMAIN_MODEL. Also uncommitted: the 3.6b PROGRESS/log commit-hash edit.

## Next step
Commit 3.7a (owner's call). Then 3.7b UI: `/learn/catalog` (search + filters in the URL, cards with covers via
`/catalog/courses/:id/cover`, "Show more", loading/empty/error/permission states), `/learn/catalog/[id]` detail
("Ask your manager to assign this course", no Enrol — D-046), visibility field in Basic information and in the publish
confirmation; demo catalog stays for demo tenants; e2e (catalog course found and filtered by a learner, assigned-only
hidden, archive removes it; desktop + 360 px, axe); UX review. Phase 4: D-125 reach on group fan-out; refuse
enrolment in archived courses (D-142).

## Blocked on owner
- Confirm D-064 (logo lockup, "Vache" wordmark vs "VacheLearn" product name).
- Confirm D-011 (enrolled learners stay on their version; the 3.6b publish confirmation says so).
- Review D-070 (resume = first unfinished lesson vs last opened); decide D-076 (verifying suspended tenants'
  certificates).
- Phase 2: review D-080, D-088, D-090, D-095, decide D-099, and the matrix split note (PSA `saved_report.manage`) ·
  D-082 production email provider (launch) · D-114 demo video source and licence.

## Known issues
- 3.4 reviews, logged for later: the nonce CSP must allow the storage origin in `img-src`/`media-src`; a launch check
  that the production bucket is private (Phase 7); an asset `purpose` before any second kind of image, document or video
  upload exists (else a `course.update` holder could expose it as a cover or lesson file, D-133, D-138; since 3.7 a cover reaches every `catalog.browse` holder, isolation audit 3.7a); the upload cap is per API process; a real video
  provider must bind refs to the tenant (D-006).
- 3.6b reviews, logged: the publish confirmation does not repeat the note; issue links share names ("Edit this lesson")
  and "Go to basic information" lands at the page top, not the field; confirmation copy "enrolled learners keep their
  version" rests on D-011 (still Proposed); archive impact has no counts until Phase 4. The 3.6 migration was edited after local apply (race fix); local DBs were patched in place — a fresh
  `db:reset` needs the owner's confirmation (`VL_ALLOW_DB_RESET=1`).
- Dev-only audit findings (not in `--prod`): `effect` ≤ 3.22.0 via the Prisma CLI (GHSA-7589-6fvf-x4pw, high),
  `minimatch` < 11.0.1 via ESLint (GHSA-g3hv-75wg-m249) — take with the next Prisma/ESLint bump.
- 3.5c reviews, logged: a broken PDF is found only in the new tab (the asset route's error; a HEAD check or an error
  page would surface it in the preview); at `lg` the outline is drawn left but reached after the lesson by keyboard;
  video captions (no caption files exist yet — the video slice). 3.5b logged: discard prompt for unsaved panel edits
  and orphaned uploads, busy state during a change, controls active after a 409, read-only reason from the API.
- 3.7a audit, logged: the catalog shows archived categories/tags still on a published version and filters by them
  (consistent with frozen versions, D-141).
- Older review Lows logged, not fixed (3.3, 3.5a, Phase 2 gate, exit gate, 2.3d, 3.2, certificate preview URL, 2.1 rate limits,
  Phase 5 export rules): `docs/progress-log/2026-11.md` "Logged review Lows (moved from PROGRESS)".
- Screen-reader-only name suffix written as `<span className="sr-only"> {name}</span>` loses the space in name
  computation ("AddAsha"): fixed in groups; ~10 earlier components (invitation-list, person-branches, learner
  dashboard, my-learning, player, site chrome, layouts) still use it — small follow-up.
- E2E is load-sensitive on WSL (8 cores, 7 GB RAM): local workers capped at 2 (CI default); full suite ~6 min locally,
  < 1 min on CI. Per-test timeout 60 s; `components.spec.ts` and `course-builder.spec.ts` 90 s (axe on very large
  pages). The Phase 1 demo builder has no drag or "Move to module" (the real Content page does, 3.5b). Unit tests too: with api
  + web in parallel, two web component tests once hit the 15 s timeout (2026-10-27); repeated 2026-12-01 (3 then 6 timeouts in `pnpm
  verify`, load ~13; every file passes alone and `pnpm --filter web test` alone: 855 passed) — consider running the web
  and api suites one after the other in `verify`, or a higher web test timeout.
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
