# VacheLearn UI/UX Specification

## Design direction
Premium, accessible enterprise SaaS. Use a neutral light workspace, deep green/teal primary actions, restrained amber for warnings/highlights, clear typography, consistent spacing, rounded cards and subtle borders/shadows. Dark green navigation may be used for admin/learner portals. Use industrial photography sparingly and only when it improves comprehension.

The supplied images are concept references. They do not establish final copy, actual metrics, data contracts or business rules. Replace sample metrics with real API data once available; label demo data clearly in prototypes.

## Design tokens (implemented in Phase 1 Slice 1.2, 2026-10-20)

**Source of truth:** `apps/web/src/styles/tokens.css`. Token names carry a `vl-` prefix (`--vl-color-primary`) so they
do not collide with Tailwind's own `--color-*` theme variables; `apps/web/src/app/globals.css` maps them onto
Tailwind/shadcn names (`bg-primary`, `text-muted-foreground`, `ring-ring`, …). Tailwind's default palette is removed,
so only token colours exist as utilities. Raw colour values anywhere else in `apps/web/src` fail the unit test
`no-raw-hex.test.ts`. The developer token sheet is at `/design` (dev only, see `ENABLE_DESIGN_GALLERY`).

Naming notes: the amber brand accent is `--vl-color-accent` but its utility is `highlight` (`bg-highlight`), because
shadcn/ui uses "accent" for a subtle hover surface. Status colours are `success|warning|danger|info` (700 text on 50
background) with utilities `text-success` / `bg-success-subtle` etc.

**Contrast.** Every pair the UI may use is declared in `apps/web/src/styles/tokens.ts` and checked by
`tokens.contrast.test.ts` (WCAG 2.2 formula). The table below is generated from those files; any token change that
breaks a minimum fails the build gates. 4.5:1 = normal text; 3:1 = large text, icons, focus indicators and control
boundaries (WCAG 1.4.3 / 1.4.11).

| Foreground on background                 | Values                | Ratio   | Minimum | Use                                      |
| ---------------------------------------- | --------------------- | ------- | ------- | ---------------------------------------- |
| `text` on `bg`                           | `#111827` / `#f6fafb` | 16.88:1 | 4.5     | Body text on app background              |
| `text` on `surface`                      | `#111827` / `#ffffff` | 17.74:1 | 4.5     | Body text on cards                       |
| `text` on `surface-subtle`               | `#111827` / `#f2f4f7` | 16.10:1 | 4.5     | Text on secondary buttons / hover rows   |
| `text` on `border`                       | `#111827` / `#d0d5dd` | 12.03:1 | 4.5     | Secondary button text on hover           |
| `text-muted` on `bg`                     | `#5b6475` / `#f6fafb` | 5.67:1  | 4.5     | Secondary text on app background         |
| `text-muted` on `surface`                | `#5b6475` / `#ffffff` | 5.96:1  | 4.5     | Secondary text on cards                  |
| `text-muted` on `surface-subtle`         | `#5b6475` / `#f2f4f7` | 5.41:1  | 4.5     | Muted text on muted surfaces             |
| `primary` on `bg`                        | `#0f6e56` / `#f6fafb` | 5.90:1  | 4.5     | Links on app background                  |
| `primary` on `surface`                   | `#0f6e56` / `#ffffff` | 6.20:1  | 4.5     | Links on cards                           |
| `on-primary` on `primary`                | `#ffffff` / `#0f6e56` | 6.20:1  | 4.5     | Primary button text                      |
| `on-primary` on `primary-hover`          | `#ffffff` / `#075743` | 8.56:1  | 4.5     | Primary button text on hover             |
| `on-accent` on `accent`                  | `#111827` / `#ed9e27` | 8.04:1  | 4.5     | Dark text on amber highlight             |
| `brand` on `surface`                     | `#1d9f73` / `#ffffff` | 3.36:1  | 3       | Brand green: large text and icons only   |
| `border-input` on `surface`              | `#7a8394` / `#ffffff` | 3.82:1  | 3       | Form control boundary on cards           |
| `border-input` on `bg`                   | `#7a8394` / `#f6fafb` | 3.63:1  | 3       | Form control boundary on app background  |
| `primary` on `surface`                   | `#0f6e56` / `#ffffff` | 6.20:1  | 3       | Focus ring on cards                      |
| `primary` on `bg`                        | `#0f6e56` / `#f6fafb` | 5.90:1  | 3       | Focus ring on app background             |
| `on-sidebar` on `sidebar`                | `#ffffff` / `#062a22` | 15.42:1 | 4.5     | Sidebar text                             |
| `on-sidebar-muted` on `sidebar`          | `#a7c4bb` / `#062a22` | 8.26:1  | 4.5     | Sidebar secondary text                   |
| `on-sidebar` on `sidebar-active`         | `#ffffff` / `#0f6e56` | 6.20:1  | 4.5     | Active sidebar item text                 |
| `focus-ring-inverse` on `sidebar`        | `#a7f3d0` / `#062a22` | 12.02:1 | 3       | Focus ring in the sidebar                |
| `focus-ring-inverse` on `sidebar-active` | `#a7f3d0` / `#0f6e56` | 4.84:1  | 3       | Focus ring on active sidebar item        |
| `neutral-700` on `surface-subtle`        | `#344054` / `#f2f4f7` | 9.49:1  | 4.5     | Neutral status badge                     |
| `success-700` on `success-50`            | `#067647` / `#ecfdf3` | 5.40:1  | 4.5     | Success status badge                     |
| `warning-700` on `warning-50`            | `#8a5a00` / `#fff4e0` | 5.44:1  | 4.5     | Warning status badge                     |
| `danger-700` on `danger-50`              | `#b42318` / `#fef3f2` | 6.05:1  | 4.5     | Danger status badge / destructive button |
| `info-700` on `info-50`                  | `#175cd3` / `#eff8ff` | 5.57:1  | 4.5     | Info status badge                        |
| `success-700` on `surface`               | `#067647` / `#ffffff` | 5.69:1  | 4.5     | Success message text on cards            |
| `warning-700` on `surface`               | `#8a5a00` / `#ffffff` | 5.93:1  | 4.5     | Warning message text on cards            |
| `danger-700` on `surface`                | `#b42318` / `#ffffff` | 6.57:1  | 4.5     | Error message text on cards              |
| `info-700` on `surface`                  | `#175cd3` / `#ffffff` | 5.99:1  | 4.5     | Info message text on cards               |
| `on-primary` on `danger-700`             | `#ffffff` / `#b42318` | 6.57:1  | 4.5     | Destructive button text on hover         |
| `chart-1` on `surface`                   | `#0f6e56` / `#ffffff` | 6.20:1  | 3       | Chart series 1 on cards                  |
| `chart-1` on `bg`                        | `#0f6e56` / `#f6fafb` | 5.90:1  | 3       | Chart series 1 on app background         |
| `chart-2` on `surface`                   | `#2563eb` / `#ffffff` | 5.17:1  | 3       | Chart series 2 on cards                  |
| `chart-2` on `bg`                        | `#2563eb` / `#f6fafb` | 4.92:1  | 3       | Chart series 2 on app background         |
| `chart-3` on `surface`                   | `#b54708` / `#ffffff` | 5.43:1  | 3       | Chart series 3 on cards                  |
| `chart-3` on `bg`                        | `#b54708` / `#f6fafb` | 5.16:1  | 3       | Chart series 3 on app background         |
| `chart-4` on `surface`                   | `#7a5af8` / `#ffffff` | 4.52:1  | 3       | Chart series 4 on cards                  |
| `chart-4` on `bg`                        | `#7a5af8` / `#f6fafb` | 4.30:1  | 3       | Chart series 4 on app background         |
| `chart-5` on `surface`                   | `#c11574` / `#ffffff` | 5.79:1  | 3       | Chart series 5 on cards                  |
| `chart-5` on `bg`                        | `#c11574` / `#f6fafb` | 5.51:1  | 3       | Chart series 5 on app background         |

Changes from the kit's proposed palette: **added `--vl-color-focus-ring-inverse` `#a7f3d0`** — the primary colour as a
focus ring on the dark sidebar is only 2.49:1 (a test documents this); dark surfaces use the class `surface-dark` to
switch to the inverse ring. Slice 1.3a added **`--vl-color-scrim` `#101828`** (`bg-scrim/60`) for modal/drawer backdrops — non-text, so no contrast pair. Slice 1.3b added **`--vl-color-chart-1…5`** (categorical series colours, D-060): graphics only, each ≥ 3:1 on `surface` and `bg`; never the only cue (legends, dash styles and a table view are required). Corrected the kit's "ink on amber" figure from 7.89:1 to 8.04:1. Never use as text:
`brand` (3.36:1, large text/icons only), `accent` amber (2.21:1 on white), `border` (decorative, 1.47:1),
`border-input` (boundaries only).

**Typography (D-059).** Inter Variable, self-hosted from `@fontsource-variable/inter` (all subsets declared with
unicode ranges, so `₹` from latin-ext loads — the E2E suite checks this). Fallback stack: `ui-sans-serif, system-ui,
-apple-system, "Segoe UI", Roboto, "Noto Sans", sans-serif`. Scale 12/14/16/18/20/24/30/36 = Tailwind `text-xs` …
`text-4xl`; body 16px, line height 1.5; `tabular-nums` for tables and KPIs.

**Shape, depth, layering, motion.** Radius 8px controls (`rounded-lg`) / 12px cards (`rounded-xl`); 4px spacing
grid (Tailwind default); `shadow-card` and `shadow-overlay`; z-index tokens sticky 10 · sidebar 20 · overlay 40 ·
modal 50 · toast 60; durations 120/200ms with a standard easing; all animation and transition durations collapse
under `prefers-reduced-motion: reduce`. Light theme only; `dark:` utilities apply only under a `.dark` class that the
app never sets.

**Icons.** Lucide (`lucide-react`), outline style, decorative icons `aria-hidden`.
## Status vocabulary (use these exact labels everywhere)

| Entity | Statuses |
|---|---|
| Tenant | Active · Suspended · Archived (· Trial only if subscriptions D-027) |
| Course / version | Draft · (Under Review if D-022) · Published · Archived |
| Enrollment | Not Started · In Progress · Completed · Overdue · Cancelled (· Failed / Expired only if a rule needs them) |
| Attempt | In Progress · Submitted · Passed · Failed |
| Certificate | Valid · Expired · Revoked · Superseded |
| Compliance | Compliant · Due Soon · Overdue · Not Started · Not Applicable |
| Attendance | Present · Absent · Late · Excused |
| Order | Pending · Paid · Failed · Cancelled · Refunded · Partially Refunded |
| Job / export | Queued · Running · Succeeded · Failed · Retrying |
| Invitation (3.1) | Pending · Expired · Accepted · Cancelled (stored `revoked`; Expired is derived from the expiry date) |
| Classroom session (D-150 demo; 5.5) | Scheduled · Completed · Cancelled (**Proposed**: Scheduled blue, Completed green, Cancelled grey) |
| Survey (D-150 demo; 5.4) | Draft · Open · Closed (**Proposed**: Draft neutral, Open green, Closed grey) |

### UI-first demo screens (D-150, 2026-12-04)

Clickable demo screens on sample data, labelled Demo with a "nothing is saved" note; real sessions outside demo
content see "not available yet" (D-097). Each is replaced by its real slice. Routes: `/admin/assignments` (+ `/[id]`,
overdue tab) #23/#33 · `/admin/progress` #32 · `/admin/assessments` (+ question bank tab, `/builder`, `/results`) #24
· `/admin/certificates` (issued, expiring, template) #25 · `/admin/compliance` (status, requirements) #26/#34 ·
`/admin/classroom` (+ `/[id]` attendance) #28 · `/admin/surveys` #27 · `/admin/commerce` (orders, prices,
reconciliation) #48 · `/admin/analytics` (trends, saved reports) #50 · `/admin/exports` #51 ·
`/admin/settings/notifications` #54 · `/admin/reports/branch-comparison` #58 · `/instructor` (+ `/sessions`,
`/sessions/[id]`, `/courses`, `/results`) #35–38 · `/learn/sessions` #44 · `/learn/surveys` #45 · `/learn/orders` (+
`/result`) #49/#6 · `/platform/tenants` (+ `/[slug]` with suspend and support session) #8/#9/#55 · `/platform/users`
#10 · `/platform/audit` #13 · `/platform/settings` #12 · `/platform/usage` #14. Not built: #11 (not scheduled), #46
`/account/notifications`.

### Status tones (implemented in Slice 1.3a — `apps/web/src/lib/status.ts`, `StatusBadge`)

Every status renders as exact label + tone colour + tone icon (icon shape differs per tone, so status never relies on
colour alone). Tones fixed by `.claude/rules/web.md` are tested; the rest are **Proposed** (owner may change them;
update `status.ts` and this table together).

| Tone | Icon | Statuses | Source |
|---|---|---|---|
| Success (green) | check circle | Active, Published, Compliant, Completed | web rule |
| Success (green) | check circle | Valid, Passed, Present, Paid, Succeeded, Accepted (invitation, 3.1) | **Proposed** |
| Info (blue) | loader | In Progress | web rule |
| Info (blue) | loader | Submitted, Queued, Running | **Proposed** |
| Warning (amber text on amber tint) | clock | Due Soon, Under Review, Trial | web rule |
| Warning | clock | Late, Retrying, Partially Refunded | **Proposed** |
| Danger (red) | alert circle | Overdue, Suspended, Failed, Revoked | web rule |
| Danger (red) | alert circle | Expired, Absent, Deactivated (member, 2.5b) | **Proposed** |
| Neutral | dashed circle | Draft, Not Started | web rule |
| Muted (grey) | archive | Archived, Cancelled | web rule |
| Muted (grey) | archive | Superseded, Excused, Refunded, Not Applicable, Pending, Inactive (branch, job role; 2.5c) | **Proposed** |

### Component conventions (Slice 1.3a)

- Gallery: `/design/components` (dev only, same `ENABLE_DESIGN_GALLERY` gate as `/design`).
- Visible text comes from props with English defaults in `apps/web/src/messages/en.ts` (routed through i18n in 1.4).
- `FormField` wires label, "(required)" text, help and error (`aria-describedby`, `aria-invalid`, polite live region);
  controls receive the wiring via a render prop.
- `ConfirmDialog` (Radix AlertDialog) requires an impact statement and a named action label; focus returns to the
  trigger; clicking outside does not dismiss it.
- Dates: `formatDateTime` always shows the zone (`21 Oct 2026, 00:15 IST`; non-Indian zones may render as `GMT-5`
  under the en-IN locale); date-only values (`YYYY-MM-DD`) are never timezone-shifted. Money: integer minor units +
  ISO currency, formatted exactly (`₹1,25,00,000.50`).
- shadcn components are added with `pnpm dlx shadcn@4.22.1 add <name>` and then reviewed (see Slice 1.3a report in
  `docs/progress-log/2026-10.md`): import `cn` from `@/lib/utils`, no `dark:`, solid focus outlines (never
  semi-transparent rings), list highlights with an inset outline, token variables only (a unit test fails on any
  undefined `var(--x)` or default-palette colour class).

### Component conventions (Slice 1.3b)

- **Page structure:** `PageHeader` (one `h1`, breadcrumbs, inline meta such as StatusBadge/DemoBadge, actions with the
  primary last), `Breadcrumbs` (last entry is the current page, `aria-current="page"`, never a link), `Tabs` (`default`
  segmented variant for small toggles, `line` variant for page sections; active tab = bold + 2 px bar, not colour only),
  `Stepper` (display only; state in text: "Details (completed)", "Step 2 of 4"; `error` overrides a step).
- **States:** `EmptyState` (why it is empty + a real next step), `ErrorState` (`role="alert"`, shows the API
  `requestId`, optional retry; never raw server text), `PermissionDenied` (403 only, reveals nothing about the
  resource; scope-hidden resources are 404 and use a not-found page). Heading level is a prop to fit the outline.
- **Demo data:** `DemoBadge` ("Demo") on every fixture-backed card, chart or page; `KpiCard` and `ChartCard` take
  `demo`.
- **KpiCard:** a named group; value and change are pre-formatted server values; change has direction (icon + hidden
  words) and an explicit `sentiment` (up is not always good) for colour.
- **ChartCard:** title, always-visible text summary, Chart/Table tabs (the table is the accessible equivalent), and
  loading / error / empty states — no axes are drawn for data that does not exist. Charts use recharts 3 via the
  restyled shadcn wrapper (`components/ui/chart.tsx`); series colours are typed to `CHART_COLORS` (the chart tokens)
  and passed directly to recharts; the second series in a line chart uses a dash pattern.
- **DataTable (server-driven, no TanStack Table — D-060):** renders one page exactly as the API returned it; never
  sorts or filters locally. Sortable columns name the API's allowlisted sort field; headers expose `aria-sort`.
  Loading keeps the header with skeleton rows (`aria-busy`); error and empty replace the table. Row actions open a
  **non-modal** menu named "Actions for <row>"; destructive actions must open a ConfirmDialog. Selection covers the
  current page only and is cleared when the page, sort or filters change; the selected count is announced.
- **FilterBar** (`role="search"`, visible labels on every control, "Clear filters" only when something is applied)
  and **Pagination** (cursor-based previous/next with "Page N", rows-per-page 25/50/100; no totals, because cursor
  lists do not have them). `lib/table.ts` holds `nextSort`, `ariaSort`, `useCursorPagination` (cursor stack, reset on
  any query change) and `useDebouncedValue` for search. Filter values are hints: the API validates them and applies
  tenant/branch scope, so a filter can never widen access.
- Tables scroll inside a focusable container, so the page itself never scrolls sideways at 360 px (E2E-checked).

### Real sessions in the shell (Slice 2.4d)

- The shell renders the API's session (`GET /api/v1/auth/session`) for signed-in users; the demo fixtures (D-063) only
  when nobody is signed in and demo workspaces are on. A signed-in user lands in the workspace of their most capable
  role, or the one they chose among their real roles (D-096); `/select-workspace` lists their organisations (switching
  is an API call, D-089) and roles. Members of several active organisations who have not chosen one land there; anyone
  else without a role stays on `/welcome` (who is signed in, sign out). With nothing to choose the picker shows an
  empty state and sign-out; otherwise it links back to the current workspace and marks the current organisation and
  role with a visible "Current" label. An ended session (expired, revoked) goes to `/login?expired=1`, never to demo
  data; an unreachable API shows "We could not check your session" with "Try again" and "Sign in again".
- Screens that still render Phase 1 demo data keep their own name as the `h1` and show "Not available yet — arrives in
  Phase N" (N = the phase of the screen's nav slice) to real sessions (D-097); the demo page is never rendered for them
  (the check runs in each page, because layouts persist across navigation).
- Sign-out (user menu and `/welcome`) is shared (`useSignOut`): only a 401 counts as already signed out, other failures
  show an alert below the top bar; repeat clicks are ignored; the workspace choice cookie is cleared. Platform staff
  in a support session see a banner, sticky with the top bar, on every page: the tenant, "read-only, every request
  recorded", the end time and "End support session" (D-037). It takes focus once when the session starts; ending it
  returns to `/platform/support` with a focused "Support session ended" status. `/platform/support` opens one: an
  organisation (none preselected) and a reason (≥ 3 characters), errors on their fields, archived/conflict refusals
  in plain words; permission-denied, load-failure (with retry) and empty states.

### Users and roles (Slice 2.5b, real API)

- `/admin/users` (#17, #31): server-rendered first page, then search (name, email, employee ID), status, branch and
  job-role filters, sorting by name or date added, and cursor paging — all asked of the API through the `/api/v1`
  proxy; the API scopes everything (D-026), so the branch filter lists only branches the viewer sees. Columns: name +
  email (link), status, branches ("(primary)" only for tenant-wide viewers), roles with scope, job role, added.
- `/admin/users/[membershipId]`: header (name, email, status), a note when the viewer can only read (self, D-101, or
  no change permissions), then four sections, each with its own focused success/error message:
  **Organisation details** (employee ID, department, job role — D-047; the person's name is theirs, D-105),
  **Status** (deactivate/reactivate in a dialog that states the impact and requires a reason; the reason is shown
  only to those who can deactivate, D-106), **Branches** (add, make primary, remove with confirmation; refusals such
  as "Revoke their roles on this branch first" shown in plain words, D-104), **Roles** (list, revoke with reason,
  assign role + where — roles and scopes offered follow the viewer's rights; the API applies the granting rules).
  Only actions the viewer can take are offered (a Branch Admin: revoke/assign Learner and Instructor, on the member's
  own branches it manages). Row actions show a short verb ("Make primary", "Remove", "Revoke") with the branch or
  role appended for screen readers, so rows fit at 360 px. After a dialog action focus moves to the section's
  result message; a refusal inside a reason dialog keeps it open with the error; cancelling an edit returns focus to
  "Edit details"; validation refusals sit on their field. Every change re-renders the page from the API. Unknown or
  out-of-scope members show "User not found" (never "forbidden"); a Branch Admin who removes a member from its last
  shared branch returns to the list with a notice. Both routes have loading skeletons. Demo workspaces show "Sign in
  to use this screen" instead of fixtures.
- `/admin/roles`: read-only reference of the fixed roles (D-053, D-107) and where they apply; roles are managed on each
  user's page.

### Branches, settings and job roles (Slice 2.5c, real API)

- `/admin/branches` (#16): list (search name/code, status filter, sort by name or code, cursor paging; the API scopes
  it — a Branch Admin sees its own branches), "Add branch" for Tenant Admins. `/admin/branches/new`: code (fixed once
  created, unique — a clash is shown on the code field), name, time zone (searchable list, the organisation's default
  preselected), address, city, region, country code. `/admin/branches/[branchId]`: details (edit for
  `branch.update`) and status (deactivate/reactivate with reason; deactivation keeps members and history, roles on
  it stop working — D-090, Proposed — so people whose only roles are there lose access; the dialog says so). After
  adding, the new branch's page shows a focused "Branch added.". Branch member counts are not shown yet (no API).
- `/admin/settings` (#30): section links General · Job roles (`aria-current`). General: organisation name, web
  address name (read-only, D-079), default time zone, language tag; edit for `tenant_settings.update`. The time zone
  and language tag are stored now; the help text says dates still show India time (Asia/Kolkata) in `en-IN` until a
  later release wires them into formatting (`lib/format.ts`). Features:
  read-only On/Off list (set by platform staff, D-031). Branding: 3.8.
- `/admin/settings/people` (#53): job roles (D-047) — add (name unique ignoring case, shown on the field), rename
  inline (Escape/Cancel return focus to Rename), deactivate/reactivate with reason; "Show more" pages through the
  list (focus moves to the first new row; rows changed on later pages stay visible), and inactive roles show when
  and why. Read by `tenant_settings.read`, changed by `reference_data.manage`; read-only viewers see a note, no
  controls (tested with a Compliance Viewer).
- All four routes: demo workspaces see "Sign in to use this screen" (no fixtures), permission-denied,
  not-found (detail), error with retry, loading skeletons; results focused after each change.

### Audit log (Slice 2.6a, real API)

- `/admin/audit` (`audit.read`): table — when (date, time, zone), who ("VacheLearn support — name" with the support
  reason, "VacheLearn staff — name", "VacheLearn (system)", or the member's name; never an email — D-099), what
  (plain-language action + the record in words, e.g. "Member · Asha", + branch), details (reason; "Screen: Users" for
  support reads; "Ended because: …" for support ends; expandable "Changes" with field labels and plain values — roles,
  statuses, "changed (value not recorded)", "another branch"; technical keys hidden). The support reason shows once,
  on the row that opened the session. The activity filter lists only actions that can occur in an organisation. Filters: activity (action) and "VacheLearn support only"; cursor paging, newest first.
  Branch-scoped readers get a note that organisation-wide activity is visible to Tenant Admins (D-109). Read-only.

### App shells (Slice 1.4)

- **Route groups:** `(public)` (`/`, `/help`: marketing header + footer, placeholder copy per D-038), `(auth)` (`/login`,
  `/forgot-password`, `/set-password`, `/reset-password`, `/welcome` (2.3d), `/select-workspace`, `/forbidden`,
  `/suspended`: centred card), `(platform)/platform`, `(tenant)/admin`,
  `(instruct)/instructor`, `(learn)/learn` (AppShell), `(account)/account` (AppShell of the user's own workspace); global
  `not-found` and `error`. Every page has a skip link as its first focus stop, one `h1`, and a `· VacheLearn` title.
- **AppShell:** dark sidebar (`surface-dark`, inverse focus ring) with brand lockup (D-064), workspace summary (tenant +
  role · scope; a switcher only with 2+ memberships), permission-driven nav (`lib/nav.ts`, active item filled +
  `aria-current="page"`), help card; top bar with help and a user menu (profile, switch workspace, sign-out shown
  disabled with "arrives with authentication"). Below `lg` the sidebar becomes a left drawer (focus trapped, Escape
  closes, focus returns, following a link closes it). Menus in the shell are non-modal.
- **Navigation:** each item names a permission key from the role matrix; `navFor(workspace, session.permissions)` filters
  it. Unbuilt screens open a "Planned for slice N" page with the Demo badge (D-061); unknown paths are 404; a nav page
  the role lacks shows permission-denied; a role outside a workspace sees permission-denied inside its own shell.
  Feature-flagged screens (classroom, surveys, commerce) are absent until their flag exists.
- **Session contract:** `lib/api/session-types.ts` (`SessionView`: user, role, scope label, memberships, active tenant,
  permissions, `demo`). Phase 1 builds it from `mocks/demo-session.ts`; Phase 2 returns it from the API unchanged.
- **Demo layer (D-063):** demo bar on every workspace page ("Demo workspace — sample data, no sign-in, nothing is saved"
  + "View as" role select, a plain form) and the workspace picker's role list. Gated by `ENABLE_DEMO_WORKSPACES`
  (request-time, `force-dynamic`); demo cookies `vl_demo_role` / `vl_demo_tenant` are httpOnly and never authorize.
- **Learner actions:** `StickyActions` sticks to the bottom below 640 px with `env(safe-area-inset-bottom)` padding
  (root viewport sets `viewport-fit=cover`).
- **i18n (D-028):** all UI copy comes from `getMessages()` in `lib/i18n.ts`; a unit test fails if any other module
  imports a message catalogue. Accessible names contain the visible label (WCAG 2.5.3); extra context is appended as
  screen-reader text, e.g. "Vache (home page)".

## Reference image caveats

- The images were generated as concept art. All names, numbers, ₹ revenue, ratings and dates in them are fictional.
- `10-public-landing-page-reference.png` shows real third-party company logos in a "Trusted by" strip and a customer
  quote. **Do not reproduce either.** Use placeholders until the owner provides permitted logos and real quotes.
- Learner/player images show Achievements, Messages, Calendar, Notes, Discussion, Announcements, ratings and a
  "Quick Quiz". These are out of MVP scope (see MASTER_PROMPT §3.2). Omit them rather than ship inert UI.
- Platform dashboard revenue/plan widgets appear only if tenant subscription billing (D-027) is Confirmed.

## Core layout system
- Left navigation for authenticated workspaces.
- Top bar with help and user menu (Slice 1.4). Global search (Phase 3), notifications (5.6) and the locale menu (second
  language, D-028) are added only when they work (D-062).
- Consistent page title, subtitle and primary action.
- Filterable/paginated tables with explicit empty/loading/error states.
- Cards for key summaries, with accessible labels and chart/table equivalents.
- Confirmation dialogs for destructive actions.
- Responsive layouts; learner flow must work on mobile.
- WCAG 2.2 AA target for primary flows.

## Screen inventory (reconciled in Phase 0, 2026-10-20)

This is the single numbered inventory. Screens 1–46 keep the kit's numbering; 47–58 are screens Phase 0 found were
needed by the spec or the phase prompts but missing from the list. Routes follow the route groups in
`.claude/rules/web.md` and are **Proposed**. "Demo" = Phase 1 builds it on labelled demo data; the later phase
replaces the fixtures with real endpoints. **Flag** = shown only when that tenant feature flag (D-031) or decision
enables it. Reference images are direction only.

Route notes: tenant users never put a tenant id in the URL (tenant comes from the session). Public tenant pages use
`/t/{tenantSlug}` only to look up **public** data (D-021); subdomains/custom domains may replace this later. Secret
tokens (invitation, set-password, password reset) travel in the URL fragment `#token=…` so they never reach server
or proxy logs; the page reads the token once and removes it from the address bar (2.3d). There is no separate
email-verification page: following a set-password link verifies the address (D-083).

### Public and tenant website

| # | Screen | Route | Roles | Primary actions | Data | Phase · release | Ref | Flag / decision |
|---|---|---|---|---|---|---|---|---|
| 1 | Marketing landing | `/` | Public | Go to login, view catalog | Static, placeholder content | Layout 1.4 · content P7 | 10, 05 | D-038 placeholders only |
| 2 | Tenant public catalog home | `/t/[tenantSlug]` | Public | Browse, search | Public courses (marketing fields) | 3.7 · R2 | 05 | D-021 |
| 3 | Catalog search + filters | `/t/[tenantSlug]/courses` · `/learn/catalog` | Public · LRN | Search, filter, paginate | Entitled courses | 3.7 · R2 | 05 | Public variant: D-021. Built 3.7b (see note) |
| 4 | Course detail + enrol | `/t/[tenantSlug]/courses/[slug]` · `/learn/catalog/[courseId]` | Public · LRN | Enrol (D-046) / buy (P6) / sign in | Course version marketing fields, eligibility, price | 3.7 · R2 (+4.1, 6.2) | 05 | D-046, commerce. Built 3.7b without Enrol (see note) |
| 5 | Login · forgot password · set / reset password · signed-in landing · invitation accept · registration | `/login` · `/forgot-password` · `/set-password#token=` · `/reset-password#token=` · `/welcome` · `/invite/accept#token=` · `/register` | Public | Sign in, ask for a link, set a password, sign out, accept | Session, invitation preview | 2.3d, 3.1 · R1–R2 | — | D-083, D-087; `/register` only if D-033 |
| 6 | Checkout result | `/checkout/[orderId]/result` | LRN | View order status (never grants access itself) | Order status from API | 6.2 · R4 | 05 | commerce, D-007 |

**Catalog as built (Slice 3.7b; D-143–D-145).** `/learn/catalog` for every `catalog.browse` holder: search (debounced)
and menus for category and tag (only those on visible courses, `GET /catalog/courses/filters`), level, format,
language, duration and sort (below `md` the menus sit behind a "Filters (n)" toggle). All of them live in the
address bar, so a filtered list can be reloaded, shared and reached with Back; a change re-reads the first page on the
server, and a menu changed while a search is pending keeps the typed text. Clear filters moves focus to the search box.
Course links carry the filters, so "Back to the catalog" returns to the same list. Cards are one link each, named by the title, with
the cover (decorative, through `/catalog/courses/:id/cover`) or the category visual. "Show more courses" adds the next
page and moves focus to the first new card; the count is a polite status. States: loading (route skeleton), empty
(points to My learning), no match (the filter bar's Clear filters), load error with Try again, permission denied.
`/learn/catalog/[courseId]`: back link, cover, description, objectives, audience, prerequisites, the outline (module
h3, lesson title, type, duration, Optional), a details list and "To take this course, ask your manager to assign it to
you" — no Enrol until D-046. A hidden course or a non-id is "This course is not in the catalog". Demo sessions keep
the Phase 1 sample catalog (D-110). Basic information has "Who can find this course" (two radios with what each
means), and the publish confirmation says whether the version will be in the catalog.

### Platform Admin

| # | Screen | Route | Roles | Primary actions | Data | Phase · release | Ref | Flag / decision |
|---|---|---|---|---|---|---|---|---|
| 7 | Platform dashboard | `/platform` | PSA | Filter date range, drill down | Tenant counts by status, learners, published courses, completion rate, activity | Demo 1.5.1 · real 2.2 + 6.4 | 01 | Revenue/plan widgets: D-027; industry widget: D-048 |
| 8 | Tenant list | `/platform/tenants` | PSA | Search, filter by status, create | Tenants | 2.2 · R1 | 01 | — |
| 9 | Tenant create / detail / edit / suspend / reactivate | `/platform/tenants/new` · `/platform/tenants/[id]` | PSA | Create, edit, suspend (reason), reactivate, archive | Tenant, branches summary, audit | 2.2 · R1 | — | — |
| 10 | Platform users and roles | `/platform/users` | PSA | Invite staff, assign platform roles | Platform users | 2.4 · R1 | 01 | — |
| 11 | Global course/content library | `/platform/library` | PSA | — | — | Not scheduled | 01 | D-043 candidate — omit |
| 12 | Integrations and system settings | `/platform/settings` | PSA | View provider status (no secrets) | Provider health | 7.4 · Launch | 01 | — |
| 13 | Audit logs (platform) | `/platform/audit` | PSA | Search, filter | AuditEvent (platform + support sessions) | 2.2 · R1 | 01 | — |
| 14 | Usage and subscription overview | `/platform/usage` | PSA | View | Usage, plans | 6.6 · R4 | 01 | D-027 |

### Tenant Admin

| # | Screen | Route | Roles | Primary actions | Data | Phase · release | Ref | Flag / decision |
|---|---|---|---|---|---|---|---|---|
| 15 | Tenant dashboard | `/admin` | TA (also BA/LM/CV, scope-aware — see 31) | Drill down | Learners, active courses, completion, compliance, deadlines, activity | Demo 1.5.2 · real 4.7 + 5.2 | 07 | Compliance tiles from P5 |
| 16 | Branch list / detail / create / edit | `/admin/branches` · `/admin/branches/[id]` | TA (BA read) | Create, edit, deactivate | Branches, counts | 2.5 · R1 | 07 | Map widget: D-043 — omit |
| 17 | Users and memberships | `/admin/users` · `/admin/users/[id]` | TA, BA | Search, filter, deactivate, reactivate, manage branches | Memberships (D-047 fields) | 2.5 · R1 | 07 | Bulk import button: D-044 |
| 18 | Groups and membership | `/admin/groups` · `/admin/groups/new` · `/admin/groups/[id]` | TA, BA, LM (manage); CV (read) | Create, edit, archive/reactivate, add/remove members (with reason; history view) | Groups, members, people search | 3.2 (built) · R2 | 07 | D-119–D-122 |
| 19 | Role assignments | `/admin/roles` | TA, BA (limited) | Assign, revoke | RoleAssignments | 2.4 · R1 | — | D-053 fixed roles |
| 20 | Invitations | `/admin/invitations` | TA, BA | Invite, resend, revoke | Invitations | 3.1 · R2 | 07 | D-050 |
| 21 | Course management | `/admin/courses` | TA (BA/LM/INS read) | Search, filter (category, level, format, status), create, archive | Courses + current version | Demo 1.5.3 · real 3.3 (list, filters, create; drafts read-only for BA/LM/CV, D-127) | 02 | "Under Review" tab: D-022; "Import": D-043 — omit |
| 22 | Course builder (Basic info → Content → Assessment → Settings → Publish; Pricing when commerce) | `/admin/courses/[id]/build/[step]` | TA | Save draft, reorder, preview, publish | Draft CourseVersion, modules, lessons, assets | Demo 1.5.3 · real 3.3 (basics at `/admin/courses/[id]`, version check + reload on conflict) · 3.4 (cover image: upload checked by content, preview through the API's signed-link redirect, saved with the draft; list thumbnail) · 3.5b (content at `/admin/courses/[id]/content`, linked from the basics page: modules and lessons saved one change at a time with the draft token, 409 + reload; Move up/down, "Move to module" menu and drag handle (pointer only, `aria-hidden`; every move announced, focus kept, D-139); lesson side panel per type — text, https address, video/PDF upload — D-136; readers see it without controls) · 3.5c (preview at `/admin/courses/[id]/preview` for every course reader: "Preview: progress is not recorded", lessons in the saved order, `?lesson=` in the URL, Previous/Next; text as React text nodes (`## `, `- `, paragraphs only); link lessons open only a checked `https:` address in a new tab, host shown in punycode; video/PDF through the asset route; processing, failed or unplayable files say so with "Try again" and, for editors, "Fix in Content" (opens that lesson's panel); outline below the lesson at 360 px) · 3.6b (Publishing at `/admin/courses/[id]/publishing`, the fourth course section: the D-140 problems in plain words, each with "Go to basic information", "Go to content" or "Edit this lesson"; when none, an optional one-line note and "Publish version N" behind a confirmation stating the impact; "Discard changes" (confirmation) when a published version exists; version history as a table (number, "Current" as text, title, time with timezone, publisher, note; 25 at a time, "Show older versions"); course status with Archive / Restore and a required reason; every course page's header shows status, "Version N published" and "Unpublished changes"; with no draft, Basic information, Content and Preview show the published version read-only with "Edit course"; results that remove their button land on the page with `?notice=` and a focused message) – 4.4, 6.1 | 02 | Pricing: commerce; categories and tags at `/admin/settings/catalog` (3.3) |
| 23 | Assignments and enrollments | `/admin/assignments` · `/admin/assignments/[id]` · `/admin/enrollments/[id]` | TA, BA, LM | Create assignment, cancel, change due date, see "why this enrollment exists" | Assignments, targets, enrollments | 4.1 · R2 | 07 | D-004, D-032, D-045 |
| 24 | Assessment builder, question bank, results | `/admin/assessments` · `/admin/question-bank` | TA (results: BA, LM, CV) | Build, version, review results | Assessments, attempts | 4.4 · R2 | 07 | D-023 |
| 25 | Certificate templates and issued certificates | `/admin/certificates` | TA (search: BA, LM, CV) | Edit template, search, revoke, reissue | Templates, awards | 4.6 · R2 | 07 | "Expiring soon" tab from P5 |
| 26 | Compliance requirements and status | `/admin/compliance` | TA (status: BA, LM, CV) | Define requirement, view status, drill down | Requirements, computed status | 5.1–5.2 · R3 | 07 | D-018 |
| 27 | Surveys and results | `/admin/surveys` | TA (results: LM, CV) | Build, publish, close, view results | Surveys, aggregates | 5.4 · R3 | — | surveys flag, D-020 |
| 28 | Classroom sessions and attendance | `/admin/classroom` | TA, BA, LM | Create session, manage roster, cancel/reopen | ClassSessions, registrations | 5.5 · R3 | 05 | classroom flag, D-019 |
| 29 | Reports, filters and exports | `/admin/reports` · `/admin/reports/[reportKey]` | TA, BA, LM, CV | Filter, view scope banner, export CSV | Report rows + totals | Demo 1.5.8 · real 4.7, 5.2–5.3 | 07 | — |
| 30 | Branding and settings | `/admin/settings` · `/admin/settings/branding` | TA | Edit general settings, logo, colour (contrast-checked) | TenantSetting, TenantBranding | 2.5 (general) · 3.8 (branding: `/admin/settings/branding`, a settings tab; logo upload checked by content, previewed, saved with the form, removable; primary colour as hex text + native picker, contrast against white shown as typed ("Contrast against white: N:1", passes/too low in text), the nearest darker passing shade with "Use #rrggbb", a text preview only for a passing colour, "Use VacheLearn’s colour"; a failing colour is refused on the field before sending (the API refuses it too, D-146); version check + Reload on conflict; Branch Admins and other readers see it read-only. The logo shows in the sidebar next to the organisation name for every member, decorative, on a white tile, D-147) | 07 | Website/page builder, email-template tabs: D-043 / 5.6 |

### Branch Admin / Learning Manager

These reuse the tenant admin routes; navigation and data are filtered by the actor's scope (permission-driven nav).

| # | Screen | Route | Roles | Primary actions | Data | Phase · release | Ref | Flag / decision |
|---|---|---|---|---|---|---|---|---|
| 31 | Branch dashboard and scoped people | `/admin` · `/admin/users` (scoped) | BA, LM | As 15 and 17 within scope | Scoped | 2.5, 4.7 | 07 | D-026 |
| 32 | Team / group learning progress | `/admin/progress` | BA, LM, INS (assigned) | Filter, drill down | Enrollments + progress | 4.7 · R2 | 07 | — |
| 33 | Assignment creation and overdue follow-up | `/admin/assignments?status=overdue` | BA, LM | Assign, follow up | Overdue (derived, D-054) | 4.1 · R2 | 07 | Reminders: 5.6 |
| 34 | Compliance dashboard and scoped reports | `/admin/compliance` (scoped) | BA, LM, CV | View, export | Scoped compliance | 5.2 · R3 | 07 | — |

### Instructor

| # | Screen | Route | Roles | Primary actions | Data | Phase · release | Ref | Flag / decision |
|---|---|---|---|---|---|---|---|---|
| 35 | Instructor dashboard | `/instructor` | INS | Go to sessions, results | Own sessions, learners | 5.5 · R3 | — | classroom flag |
| 36 | Assigned courses and permitted content editing | `/instructor/courses` | INS | View (edit off by default) | Courses linked to own sessions | 5.5 · R3 | — | Editing: owner decision (matrix note) |
| 37 | Session calendar, roster and attendance | `/instructor/sessions` · `/instructor/sessions/[id]` | INS | Mark attendance (audited) | Own sessions | 5.5 · R3 | 05 | — |
| 38 | Assessment results and learner progress | `/instructor/results` | INS | Review attempts | Assigned learners | 4.4 (read) / 5.5 · R2–R3 | — | D-023 |

### Learner

| # | Screen | Route | Roles | Primary actions | Data | Phase · release | Ref | Flag / decision |
|---|---|---|---|---|---|---|---|---|
| 39 | Learner dashboard | `/learn` | LRN | Continue, start, view deadlines | Own enrollments, deadlines, recent certificates | Demo 1.5.4 · real 4.2 | 03 | Achievements, announcements, ratings, "learning plan": omit (D-043, D-025) |
| 40 | My Learning (assigned, in progress, completed, overdue, available) | `/learn/my-learning` | LRN | Filter, continue | Own enrollments | 4.2 · R2 | 03 | Available: D-046 |
| 41 | Course detail and learning player | `/learn/courses/[enrollmentId]` · `/learn/courses/[enrollmentId]/lessons/[lessonId]` | LRN | Play, resume, prev/next, mark complete (if allowed) | Pinned course version, progress | Demo 1.5.5 · real 4.3 | 13 | Notes, discussion, resources, bookmarks, quick quiz: omit (D-043) |
| 42 | Assessment taking and results | `/learn/attempts/[attemptId]` | LRN | Answer, submit, see result | Attempt, timer from server | Demo 1.5.6 · real 4.4 | 05 | D-023, D-055 |
| 43 | Certificates and public verification | `/learn/certificates` · `/verify/[verificationId]` | LRN · Public | Download PDF · verify | Own awards · minimal verification data | Demo 1.5.7 · real 4.6 | 05 | D-017 |
| 44 | Classroom session discovery / registration | `/learn/sessions` | LRN | Register, cancel | Eligible sessions | 5.5 · R3 | — | classroom flag |
| 45 | Surveys and feedback | `/learn/surveys` | LRN | Respond | Eligible surveys | 5.4 · R3 | — | surveys flag |
| 46 | Profile and notifications | `/account` · `/account/notifications` | All signed-in | Edit profile, change password, preferences | Own user, notifications | 2.3 (account) · 5.6 (notifications) | 03 | — |

### Added in Phase 0

| # | Screen | Route | Roles | Why it is needed | Phase · release | Flag / decision |
|---|---|---|---|---|---|---|
| 47 | Workspace (tenant) picker | `/select-workspace` (+ switcher in the top bar) | Multi-tenant users | MASTER_PROMPT §2: one user, several tenants | 1.4 shell · 2.4 real | — |
| 48 | Commerce admin: offers, orders, refunds, reconciliation | `/admin/commerce` | TA | Spec §14 admin reconciliation; screen 22 only covers pricing | 6.1–6.3 · R4 | commerce, D-007/D-008/D-029 |
| 49 | Learner order history | `/learn/orders` | LRN | Spec §14 "visible to learner" | 6.3 · R4 | commerce |
| 50 | Analytics dashboards and governed report builder | `/admin/analytics` | TA, BA, LM, CV (read) | Spec §15 saved reports; screen 29 covers basic reports only | 6.4–6.5 · R4 | — |
| 51 | Export jobs | `/admin/exports` | Requester | Spec §11 "failed exports visible and retryable" | 5.3 · R3 | — |
| 52 | Categories and tags | `/admin/settings/catalog` | TA | Phase 3.3; image 02 "Manage Categories" | 3.3 · R2 | — |
| 53 | Departments and job roles | `/admin/settings/people` | TA | Spec §11 applicability by department/job role | 2.5 · R1 | D-047 |
| 54 | Notification templates | `/admin/settings/notifications` | TA | Phase 5.6 tenant templates | 5.6 · R3 | — |
| 55 | Support access session | `/platform/tenants/[id]/support` + banner | PSA | D-037 audited support access | 2.4 · R1 | D-037 |
| 56 | System states: 403, 404, 500, session expired, tenant suspended | `/forbidden`, `not-found`, `error`, `/suspended` | All | Required states (spec §16) | 1.4 · 2.3 | — |
| 57 | Dev-only design system gallery | `/design` (excluded from production builds) | Developers | Phase 1.2–1.3 gallery | 1.2 | — |
| 58 | Branch compliance comparison | `/admin/reports/branch-comparison` | TA, LM, CV | Spec §11 "branch comparison" report | 5.2 · R3 | D-026 (grouping) |

Compliance Viewer has no workspace of its own: it uses `/admin/*` with a read-only, scoped navigation.

## Platform Admin Dashboard
- KPI row: tenant count/status, learners, published courses, completion rate, recurring revenue only when commerce/subscriptions are actually implemented.
- Analytics: tenant growth, enrollment trend, plan/revenue breakdown if real data exists.
- Tables: recent tenants, expiring subscriptions.
- Activity feed with actor and timestamp.
- Date range and filters.
- All displayed values must be computed from API/data, not hardcoded in production.

**Built in Slice 1.5.1 (demo data), `/platform`:** period filter in the URL (`?period=30d|90d|12m`, junk falls back
to 30d); KPI cards Tenants (active + suspended, status split in helper), Learners, Published courses (change since
period start), Completion rate (D-065, basis points, "No enrollments" when the denominator is 0); Tenant growth (bars
on the left axis, running total line on the right), Enrollment trend (completions dashed), Tenants by status (donut,
D-066 statuses); platform activity feed (actor, action, tenant, time in IST); five recent tenants. Each chart has a
summary and a table view; definitions in `docs/METRICS.md`. **Omitted until decided:** revenue/MRR, revenue by plan,
expiring subscriptions (D-027), top industries (D-048), export (Phase 5). Demo states: `?demoState=loading|empty|
error|forbidden` (only while demo workspaces are enabled). Data flows through `lib/api/platform.ts` and is parsed with
the shared contract `@vachelearn/contracts` (`PlatformDashboard`). Charts render without animation (recharts' JS
animation ignores `prefers-reduced-motion`, WCAG 2.3.3).

## Tenant Admin Dashboard

**Built in Slice 1.5.2 (demo data), `/admin`** for Tenant Admin, Branch Admin, Learning Manager and Compliance Viewer
(UI spec #15 / #31, ref 07 panel 1). The scope line under the title ("Scope: whole organisation" / "Scope: Example
Branch A1") comes from the response, which the server computes from the session (D-026 Proposed: any of the learner's
branches); the request carries no tenant or branch. KPI cards: Learners (in scope), Published courses (organisation-
wide), Completion rate (D-065), Overdue enrollments (D-054, replaces the reference's compliance rate); Learning
progress chart (+ table); Upcoming deadlines (next 30 days, top 5, "in N days" in tenant calendar days); Recent
activity (in scope; organisation-wide events such as course publishing appear for every scope). "View audit log" /
"View assignments" links show only with `audit.read` / `assignment.create`. **Compliance** shows the compliance report's
totals by status for the same scope, with "View compliance report" (only with `compliance.read`; since the exit gate). **Omitted:** the reference's "Create" menu (nothing to create yet). Same period filter and
`?demoState=` states as `/platform`. Contract `TenantDashboard` in `@vachelearn/contracts`; metrics `tenant.*` in
`docs/METRICS.md`.

## Course Management & Builder
- Course list: search, category, level, format, instructor, status, sorting, pagination.
- Builder steps: Basic Information → Content Builder → Assessment → Settings → Publish.
- Metadata: title, description, thumbnail, category, level, delivery mode, duration, language, learning objectives, audience, prerequisites.
- Content builder: reorder modules/lessons, add supported lesson types, preview and save.
- Draft changes persist; publish validates metadata/content/policy and creates immutable version.
- Published version is never silently mutated.

**Built in Slice 1.5.3a (demo data), `/admin/courses`:** server-driven DataTable for every role with `course.read`
(courses are tenant-wide, so TA/BA/LM/CV see the same catalogue). Search (debounced, server-side), filters Status
(Published / Draft / Archived — no "Under Review", D-022), Category, Level and Delivery mode (D-068 values), sort by
title / duration / updated (default newest first), cursor pagination 25/50/100. Rows show title + category, status
badge with published version and an "Unpublished changes" marker when a draft exists alongside the published version,
level, delivery mode, modules · lessons, duration, last updated. First page is rendered on the server; later queries
go through a server action that re-checks the session. Cursors are opaque and bound to their query and tenant
(reusing one with other filters is a 422). Read-only until 1.5.3b adds "Create course" and "Open builder" for
`course.create` / `course.update`. Empty: "No courses yet" vs "No courses match" when filters are applied.
Contract `CourseListQuery` / `CourseListPage` in `@vachelearn/contracts`. Known gap: on phones the four filters stack
above the table; a collapsible filter drawer is a candidate follow-up.

**Built in Slice 1.5.3b (demo data), `/admin/courses/[id]/build?step=…` (`new` for a new course):** for
`course.update` / `course.create` only (others: permission-denied; a course of another tenant: 404; archived: read-only
notice). "Create course" on the list and title links appear only for those roles. Persistent banner "Demo — changes you
make here are not saved" (D-067); "Save draft" and "Publish version N" answer "Not yet connected … Nothing was saved",
never a success message. Steps (clickable stepper + Back/Continue; step in the URL, focus moves to the step heading):
**Basic information** (title, summary, description, category, level, delivery mode, language fixed to English,
objectives one per line, audience, prerequisites); **Content** (modules and lessons with visible labels: title, type,
minutes, Required; Move up / Move down buttons keep focus on the moved item and announce "moved to position N of M";
remove via ConfirmDialog stating the published version is unaffected; each lesson shows its D-041 completion rule);
**Assessment** (choose an existing assessment or none; building assessments is Phase 4.4); **Settings** (visibility
assigned-only or organisation catalogue — no public option until D-021; self-enrollment off by default, D-046;
completion policy = all required lessons + optional passing assessment, D-016); **Publish** (checklist from the shared
`publishIssues` rule with "Go to <step>" links; failing steps turn red in the stepper only on this step; version note
per D-011). Drag-and-drop reordering and moving lessons between modules are not built (buttons only). Contract
`CourseDraft`, `publishIssues`, `nextVersionNumber`, `LESSON_COMPLETION_RULE` in `@vachelearn/contracts`.

## Learner Dashboard
- Summary of assigned, in progress, completed and overdue courses.
- Continue Learning cards with progress and resume action.
- Upcoming deadlines and sessions.
- Recently completed courses and certificates.
- Recommended courses only when eligibility and catalog policy permit.
- Announcements and achievements are optional modules and must not block core learning.

**Built in Slice 1.5.4 (demo data), `/learn`:** own records only (`enrollment.read` scope O; the session decides
whose — the demo fixture includes another learner's enrollments and tests prove they never appear). "Welcome back,
<name>"; summary cards Not started / In progress / Overdue / Completed (overdue derived per D-054 with the shared
`enrollmentDisplayStatus`; due date met through the end of the day in the tenant zone); Continue learning cards
(pinned version, `progressbar` + "N% of required lessons done" per D-016, next lesson, due/overdue in words,
"Continue <course>"); Upcoming deadlines (overdue + next 30 days); Recently completed, showing completion and
certificate issuance separately ("No certificate for this course"). Phones: sticky "Continue <course>" via
`StickyActions`. "Continue" goes to `/learn/courses/[enrollmentId]`, which opens the player (1.5.5); another
learner's enrollment id is a 404. **Omitted until decided/built:** recommendations (D-021/D-046),
achievements and announcements (D-043), learning plans (D-025), instructor-led sessions (classroom flag). Contract
`LearnerDashboard`, metrics `learner.*` in `docs/METRICS.md`.

## Course Learning Player
- Left lesson/module navigation with completion indicators and durations.
- Main content player for video, text or documents.
- Course progress and due date.
- Tabs/areas for lesson notes, resources and discussion only if implemented.
- Previous/next lesson, save progress, mark complete and optional quick quiz.
- Right panel for notes/resources only if those features are supported.
- Never mark complete merely on lesson open unless explicit content policy permits it.
- Server owns progress and completion state.

**Built in Slice 1.5.5 (demo data), `/learn/courses/[enrollmentId]` → `/lessons/[lessonId]`:** the course URL
redirects to the server's resume lesson (D-070). Own enrollment only; someone else's, a cancelled one, or a lesson
outside the enrolled (pinned) version is a 404. Header: course title, enrollment status badge, version, Demo badge;
progress bar + "N% complete · x of y required lessons" (D-016) and due date / overdue in words (D-054). Left: lesson
tree (`<nav aria-label="Course content">`) with module "x of y done", per-lesson state by icon shape **and**
screen-reader text, duration, "Optional", `aria-current` on the open lesson; on phones it is a closed disclosure
("Course content · x of y done") above the lesson so the lesson comes first. Lesson: module + "Lesson n of N", numbered
title, summary, type / duration / requirement, the player area per type (text; mock video panel with saved position,
% watched and captions flag — no media in Phase 1; document card without file; https-only external link opening in a
new tab with `noopener noreferrer`; assessment summary with the learner's attempts — continue / view result — and
"Start attempt n of N" only when D-073 allows, not connected), then how the lesson completes (D-041,
labelled proposed) and the completion action only where the rule allows it — not connected (D-069). Previous / Next
lesson cross module boundaries, are disabled at the ends, and sit in `StickyActions` on phones. **Omitted (D-043):**
notes, discussion, resources, bookmarks, lesson search, quick quiz, the right-hand panel. Contracts `CoursePlayer`,
`LessonView`; shared `courseProgress`, `resumeLesson`.

## Assessment Taking and Result

**Built in Slice 1.5.6 (demo data), `/learn/attempts/[attemptId]` (ref 05 panel 6):** the learner's own attempts only;
anyone else's or another tenant's attempt id is a 404 in every demo state. Header: assessment title, attempt status
badge, Demo badge, "Attempt n of N · Version v · pass mark p%"; breadcrumb back to the course lesson.
**Open attempt:** persistent "Demo — answers are not saved" banner (D-071); "x of y answered" with a progress bar; a
countdown anchored to the server's `generatedAt`/`deadlineAt` (`role="timer"`, announced only at 5 min, 1 min and time
up; turns red in the last minute); when time is up answering locks and the page states D-055's proposed rule. Question
navigator (`<nav aria-label="Questions">`, answered state by icon **and** name, `aria-current="step"`). One question at
a time: "Question n of N · k points", the stem as the heading (focused on change), "Select one answer." / "Select all
that apply.", single choice and true/false as a labelled radio group (arrow keys), multiple select as checkboxes,
option letters decorative. Previous / Next question in `StickyActions`; the last question leads to **Review**: every
question answered / not answered with "Go to question n", "Unanswered questions score 0", Submit through ConfirmDialog
stating the impact (no changes after submitting, attempt n of N, unanswered count), then "Not yet connected … Nothing
was submitted." Selections start from the answers the server holds.
**Result:** status badge, score as "58.3%" (D-042, one decimal) and "7 of 12 points", pass mark, submitted time with
zone, a timed-out notice (D-055), "You passed. Passing this assessment is one requirement for completing <course>…"
(not course completion, not a certificate), "Individual answers and correct options are not shown" (D-023 — no
questions or per-question correctness are sent), "Start attempt n of N" only when D-073 allows (not connected), and a
table of every attempt (a retake never overwrites a result). Contract `AttemptView`; shared `scoreAttempt`,
`answerIssues`, `canStartAttempt`.

## Certificates and Public Verification

**Built in Slice 1.5.7 (demo data):**
- `/learn/certificates` — the learner's own awards (newest first; `certificate.read` scope O). Each card: course,
  version, status badge (Valid / Expired / Revoked / Superseded — expired derived from `expiresAt`), issued date,
  "Valid until" / "Expired" / "Does not expire", certificate ID, "View certificate" (name includes course and status).
  Revoked and superseded awards stay listed. Empty, loading, error and permission states.
- `/learn/certificates/[awardId]` — own award only (anyone else's is a 404 in every demo state). A not-valid status is
  stated in words above the preview (revoked/expired/replaced on <date>; superseded links to the current award) and
  stamped on the preview. On-screen preview (issuer, "Certificate of completion", the holder's full name, course,
  version, completed/issued/valid-until, certificate ID) captioned "Demo preview — the PDF is the official copy"
  (D-074). Details card; "Download PDF" not connected; "Copy verification link" (clipboard, result announced); link to
  the public page.
- `/verify` — public GET form (works without JavaScript): typed ids are normalised (case, spaces, dashes, optional
  prefix; D-075) and redirected to the canonical result; anything else gets an inline, linked error. `noindex`.
- `/verify/[verificationId]` — public result (no session): status in words first, then only D-017 fields — masked
  holder name ("D. U***", "shown as initials to protect privacy"), course, issuer, issued on, valid until, certificate
  ID, checked at. Revoked: the date only, never the reason. Malformed and unknown ids: the same 404 ("No certificate
  matches this ID"). Labelled demo data; both public pages are off in production builds unless `ENABLE_DEMO_VERIFICATION`
  (D-074; generic 404 when off), take no demo states, and typed id variants redirect to one canonical URL. Contracts `MyCertificates`, `CertificateDetail`, strict `CertificateVerification`.

## Reports and Compliance Status

**Built in Slice 1.5.8 (demo data):**
- `/admin/reports` — lists only the reports the role may open (`report.read`; the compliance report also needs
  `compliance.read`); with none, an empty state. No placeholders for unbuilt reports.
- `/admin/reports/compliance` (ref 07) — one row per learner × required course: learner (+ their in-scope branches;
  primary marked for tenant-wide viewers only), course, status badge (D-018), due, completed, valid until, progress. **Scope banner** (one line,
  `role="note"`, from the server's echo): "Scope: <branch(es) or tenant (all branches)> · Filters: … · Generated
  <date time zone> · N rows". **Totals by status** (all five, text + badge + count; the status filter does not narrow
  them). Filters: branch (only branches in scope), course (requirements whose audience reaches the scope), status; sort by status severity (default),
  learner, due date; cursor pagination — all server-side; a branch outside scope is a 422 identical to an unknown one.
  "Export CSV" (only with `report.export`) is disabled with its reason written beside it ("arrives in Phase 5") —
  not a tooltip, which keyboard and touch users cannot reach on a disabled button. Contract `ComplianceReport`.

## Phase 1 exit-gate review (2026-10-26)

Independent `ux-accessibility-reviewer` pass over the gallery and the eight screens (axe: 0 WCAG violations at 360,
768 and 1440 px and in every demo state). Fixed: `/verify` rendered per request (a flagless build had baked it as a
static 404) with outcome-based titles and one `<main>`; charts no longer an unnamed keyboard stop
(`accessibilityLayer={false}`; the Table tab is the alternative) and visible focus if focusable; focus and "current"
cues in the question navigator and lesson tree use outlines/borders that survive forced colours; the tenant
dashboard's compliance card shows the compliance report's totals (same scope) and links to it (only with
`compliance.read`); page-level errors are `h1` with "Try again" and a way back; the builder's publish checklist names
each fix ("Fix the title (Basic information)") and lands on the field, which shows the problem as a linked error;
the player focuses the lesson heading on lesson change; tables announce "N rows shown" (or the empty title) after a
change and their scroll container is a named region; decision ids removed from user-facing copy; certificate preview
prints the full verification address and "Validity: Does not expire"; page titles follow the same result as the page;
the desktop sidebar is an `<aside>` landmark; compliance Status column moved next to the learner (visible at 360 px);
the player and attempts highlight "My learning" in the nav. Logged, not fixed: see `docs/PROGRESS.md` §Known issues.

## Screen implementation order
1. Design system and responsive shell.
2. Platform Admin dashboard.
3. Tenant Admin dashboard.
4. Course Management & Builder.
5. Learner Dashboard.
6. Course Learning Player.
7. Assessment.
8. Certificate.
9. Compliance and reports.
10. Classroom, commerce and advanced analytics.
