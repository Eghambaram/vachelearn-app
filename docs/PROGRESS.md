# Progress (imported into every Claude Code session — keep under ~80 lines)

## Current phase / slice
**Phase 3 · People and content — 3.8b + D-150 demo screens (19034fb, f3ad2db) and profile page + organisation
colour theme D-151 (f28887a), public site colour D-152 + catalog/curriculum/documents demo screens
(754a9c4) pushed, CI green.** Client walkthrough this weekend (2026-12-05/06); demo servers run
locally (web :3000 with demo content, API :4000, both 127.0.0.1). Phase 2 approved 2026-11-13.

## Last verified
- 2026-12-25, before 8d75db0/29225b8 (load 10–25, so suites run one at a time): format:check, lint (0 errors, 2 old
  warnings), typecheck, contracts 79, api 781 (full run 759 passed; 22 failures in catalog, course-publishing and
  groups were hook timeouts — those files alone 89/89), web 1032 (`vitest --maxWorkers=2`; parallel runs timed out),
  build exit 0. E2E: content-library 2/2 (desktop + 360), shell 67 passed. Dev DB migrated (`content_library`).
- CI run 47667627519 (754a9c4, 2026-12-06): success — web 988, api 743, e2e 293 passed.
- CI run 47370843516 (f28887a): success, e2e 293 passed. Local for f28887a: contracts 79, api 732, lint 0 errors,
  typecheck, demo build OK; web suite under load had 4 timeouts in untouched files (course-forms passes alone 8/8).
2026-12-04, Node v24.21.0, pnpm 12.8.1, Postgres 18 + Mailpit + RustFS 1.0.4, Next 16.4.6, on f3ad2db:
- `pnpm verify` exit 0 (run alone): format, lint (0 errors, 2 old warnings), typecheck, contracts 76, web 961, api 732
  (incl. isolation), build.
- CI run 47342178028 (f3ad2db): success — e2e 292 passed, 1 flaky (course-builder publish checklist, mobile-360).
  First push 19034fb failed CI: 16 shell/reports e2e expectations predated the demo-only nav (fixed in f3ad2db).
- Local full e2e under load ~10: 288 passed, 5 failed in sign-in/setup steps (known WSL load issue).
- D-150 screens: 34 routes × 200 on `next dev`, Demo note present; screenshots 1366/360. No new tests (owner: later).

## Done in this phase
Phase 1: `docs/progress-log/2026-10.md` (approved 2026-10-26, a51d042). Phase 2 (2.1–2.6c, client demo, exit gate,
approved 2026-11-13): `docs/progress-log/2026-11.md`.
- 3.1 invitations (5d88451, 608a9a0) · 3.2 groups (57ff2f1) · 3.3 categories, tags, course drafts (65dc400) · 3.4
  storage, assets, course cover (491ac80; CI fix 7d757bd) · 3.5a outline API (4c0cca3) · Next 16.4.6 (812ed8b) ·
  demo dry run (6c534c3) · 3.5b content editor: Content page, outline editing, lesson panel with uploads,
  move buttons, "Move to module", drag (D-139; `@atlaskit/pragmatic-drag-and-drop` 4.0.0) (f8f8427) · 3.5c course
  preview (9a809ae, CI green) · 3.6a publishing API (331a5f6) · 3.6b publishing UI (e1cead6, CI green) · 3.7a catalog
  API (25f3708, CI green) · 3.7b catalog UI (dc125a8, CI green). Detail: progress log.

## In progress / uncommitted
- D-156 People demo (57b4bcf), D-157 Create user (b0f137f, CI 51603082585 green). D-158 Content library 3.9a+b
  (8d75db0) and 3.9c Demo Logistics on the real course screens (29225b8): committed locally, **not pushed**.
  Next owner asks, in order: Turnstile login captcha set by the platform admin → Phase 4 learner flow.

## Next step
Client walkthrough (RUNBOOK "client demo"; demo workspace "View as" covers every role). Then: owner feedback on the
screens → Phase 3 exit gate (needs the 3.8b UX review) → Phase 4 slices replace demo screens one by one, each with its
tests (owner: tests after screens).

## Blocked on owner
- Decide D-153, D-154, D-155 and D-156 (People PSD conflicts: Branch meaning, names, Draft, roles, custom fields);
  D-157 open points (account lookup after Create user; no consent step for new addresses).
- Confirm D-064 (logo lockup, "Vache" wordmark vs "VacheLearn" product name).
- Confirm D-011 (enrolled learners stay on their version; the 3.6b publish confirmation says so).
- Review D-070 (resume = first unfinished lesson vs last opened); decide D-076 (verifying suspended tenants'
  certificates).
- Phase 2: review D-080, D-088, D-090, D-095, decide D-099, and the matrix split note (PSA `saved_report.manage`) ·
  D-082 production email provider (launch) · D-114 demo video source and licence.

## Known issues
- D-158 audit Lows, logged: `assets_immutable` does not freeze `purpose`; the new trigger function lacks
  `SET search_path`, and nothing blocks DELETE on `content_items` or adds FKs on `created_by_id`/`archived_by_id`;
  the backfill writes no audit rows and does not strip control characters as `libraryTitle` does; `GET /assets/:id`
  returns `contentItemId` to branch-scoped `asset.read` holders (an id only). Tests to add: Support/PSA access, and
  tenant B PATCH/restore asserting nothing changed.
- 3.4 reviews, logged for later: the nonce CSP must allow the storage origin in `img-src`/`media-src`; a launch check
  that the production bucket is private (Phase 7); the upload cap is per API process; a real video
  provider must bind refs to the tenant (D-006).
- Dev-only audit findings (not in `--prod`): `effect` ≤ 3.22.0 via the Prisma CLI (GHSA-7589-6fvf-x4pw, high),
  `minimatch` < 11.0.1 via ESLint (GHSA-g3hv-75wg-m249) — take with the next Prisma/ESLint bump.
- 3.7a/3.7b audits, logged: the catalog shows archived categories/tags still on a published version and offers them
  as filters (consistent with frozen versions, D-141). 3.7b UX, logged: select triggers render empty before
  hydration (L4), the Published date uses the default zone not the tenant's (L6), optional sr-only "Courses" h2 (L3).
- 3.8a reviews, logged: uploads have only a per-user in-flight cap (no rate limit or tenant quota; unsaved logos and
  covers are never cleaned up) — with the 3.4 upload item; Phase 7: the bucket/CDN must send `nosniff` and a strict
  CSP on objects; D-147 injection point must re-check `#rrggbb` and emit only a CSS custom property.
- Subagent reviewers must not run tests or servers on `vachelearn_test` while gates run (3.7b UX review did, and
  spoiled two gate runs). Say so in their prompts.
- Older review Lows logged, not fixed (3.5b, 3.5c, 3.6b in `2026-12.md`; 3.3, 3.5a, Phase 2 gate, exit gate, 2.3d, 3.2, certificate preview URL, 2.1 rate limits,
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
