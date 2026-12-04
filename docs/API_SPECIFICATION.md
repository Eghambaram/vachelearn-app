# VacheLearn API — conventions

The endpoint list is generated from code: OpenAPI at `/api/docs` (UI) and `/api/docs-json` (JSON) in every
environment except production. This document records the conventions and non-obvious behaviours that OpenAPI does not
show. Request and response shapes are the shared Zod schemas in `packages/contracts` (D-035), validated on the server
by `ZodValidationPipe` and turned into OpenAPI by Zod's built-in JSON Schema output (D-077).

Status: established in Phase 2 Slice 2.1 (2026-10-27). Endpoints are added slice by slice.

## Base paths

| Path | Purpose |
|---|---|
| `/api/v1/**` | Every API route |
| `/health` | Liveness: the process is up. Always 200 `{ "status": "ok" }` |
| `/ready` | Readiness: the database answers within 2 s and the storage bucket within 3 s (3.4). 200 `{ "status": "ready", "checks": { "database": "up", "storage": "up" } }`, otherwise 503 `NOT_READY` |
| `/api/docs`, `/api/docs-json` | OpenAPI, development only by default (see below); 404 in production |

## Errors

Every non-2xx response is the envelope (contract `ApiErrorBody`):

```json
{ "error": { "code": "VALIDATION_FAILED", "message": "Invalid request", "requestId": "req_…",
             "fieldErrors": [{ "field": "name", "code": "too_small", "message": "…" }] } }
```

| Status | Code | When |
|---|---|---|
| 400 | `BAD_REQUEST` | Malformed request (e.g. invalid JSON) |
| 401 | `UNAUTHENTICATED` | No valid session (from Slice 2.3) |
| 403 | `FORBIDDEN` | Signed in, not permitted |
| 404 | `NOT_FOUND` | Missing **or hidden by tenant/branch scope** — same response, so existence never leaks |
| 409 | `CONFLICT` | State conflict (e.g. optimistic-concurrency version mismatch) |
| 422 | `VALIDATION_FAILED` | Params, query or body fail the contract; one `fieldErrors` entry per problem. Unknown fields are rejected (`code: "unrecognized_keys"`, `field: "(root)"`) — a client can never send `tenantId` or other server-owned fields |
| 429 | `RATE_LIMITED` | Rate limit hit (from Slice 2.3) |
| 500 | `INTERNAL` | Unexpected error. Message is always "Internal error"; details and stack go to the server log only |
| 503 | `NOT_READY` | `/ready` while a dependency is unavailable |

Framework errors use fixed messages (never the framework's wording or echoed input).

## Authorization (deny by default)

Every route is `@Public()` (`/health`, `/ready`, `POST /auth/login`), `@Authenticated()` (any signed-in caller, for
their own session: `/auth/me`, `/auth/logout`) or names the permission it needs. No signed-in caller → 401; signed in
without the permission → 403; a record outside the caller's tenant or branch scope → 404. Platform routes
(`/api/v1/platform/**`) take platform permissions only — tenant roles never pass, and platform roles never imply
tenant access (D-037). Until roles and memberships exist (Slice 2.4), a signed-in user holds no permission, so
permission routes answer 403.
A declared permission always wins over `@Public()`, and a route test (`test/routes.isolation.test.ts`) fails when a
handler declares both or neither, or when a `platform/**` route names a tenant permission (or the reverse).

## Sessions and cross-site protection (Slice 2.3b)

- The browser calls the API through the web app's origin (`/api/v1/*` proxied by Next.js, D-085). Sign-in sets
  `__Host-vl_session` (HttpOnly, Secure, SameSite=Lax, Path=/, expires with the session): 32 random bytes; the database
  stores only their SHA-256. Sessions end after 8 hours idle or 7 days (D-084), and on the next request after the user
  is deactivated (D-049); the end reason is recorded.
- `POST /auth/login` `{ email, password }` → 200 `AuthSessionView` `{ user, csrfToken, expiresAt }`. Every failure
  (unknown email, wrong password, no password yet, unverified, deactivated) is the same 401 `INVALID_CREDENTIALS` after
  one Argon2id verification; a failure is logged as `auth.sign_in_failed` with a keyed hash, never the address. Rate
  limits (D-112): 10 attempts per account per client network (by user id when the address exists, so case variants
  share it; never per account alone, so nobody can lock an owner out) and 50 per client IP (IPv6 per /64) per 15 minutes → 429 `RATE_LIMITED` with `Retry-After`; keys are HMACs. At most
  2 hashes run at once with 32 waiting, beyond that 503 `BUSY` with `Retry-After`. Bodies over 4 KB on `/auth/*` → 413.
  Signing in from a browser that already holds a session ends that session.
- `GET /auth/me` → `AuthSessionView`; `POST /auth/logout` → 204 and the cookie is cleared.
- Every POST/PUT/PATCH/DELETE must come from the web origin (`Origin` equal to `WEB_ORIGIN`, or `Sec-Fetch-Site:
  same-origin` when a browser sends no `Origin`); otherwise 403 `CROSS_ORIGIN`. A session-authenticated mutation also
  needs `x-csrf-token` equal to its session's token (HMAC of the session id with `SESSION_SECRET`) → else 403 `CSRF`.
  A mutation with a body must send `application/json` → else 415 `UNSUPPORTED_MEDIA_TYPE` (HTML forms cannot).
  Deviation from the 2.1 review's "no-Origin mutations refused": `Sec-Fetch-Site: same-origin` is accepted in place
  of `Origin` (browsers cannot forge it). Future signature-verified webhooks will need an explicit exemption.
- Client IP (rate limits) honours exactly `TRUST_PROXY_HOPS` proxies (required in production). The web app's
  `/api/v1` proxy forwards the client's `X-Forwarded-For` unchanged and appends nothing (checked 2026-10-28), so the
  count is the number of proxies **in front of the web app** that append the client address: 0 locally, at least 1
  in production (refused otherwise — with 0 every user would share the web server's address). Both the API and the
  web app must be reachable only through that appending proxy, or clients choose their own IP. Responses carry
  `Content-Security-Policy: default-src 'none'; frame-ancestors 'none'`, `X-Frame-Options: DENY`, `nosniff`,
  `Referrer-Policy: no-referrer`, `Cache-Control: no-store` (helmet); HSTS in production only. `/api/docs` (never in
  production) has its own CSP so Swagger UI loads.

## Memberships and the active tenant (Slice 2.4a)

- A session works in one tenant: its **active membership** (D-089), never a header, URL, slug or body. One usable
  membership → selected at sign-in (and on the next request if it appears later); several → `activeTenant` is null
  until the user chooses. `AuthSessionView.activeTenant` = `{ membershipId, tenantId, slug, displayName }` or null.
- `GET /me/memberships` → `{ data: MembershipSummary[] }`: the caller's active memberships in active or suspended
  tenants, with live roles (and their branch) and which one is active.
- `POST /auth/session/tenant` `{ membershipId }` → `AuthSessionView`: switch to one of the caller's own memberships
  (audited `auth.tenant_switched`). Someone else's, inactive or unknown membership → 404; suspended or archived tenant →
  403 `TENANT_SUSPENDED` / `TENANT_ARCHIVED`.
- Tenant routes: no active tenant or no grant → 403; active tenant suspended/archived → 403 `TENANT_SUSPENDED` /
  `TENANT_ARCHIVED` (the account itself still works). Revoked roles, deactivated memberships, deactivated branches
  (D-090, Proposed) and tenant status apply on the next request (D-049). Platform roles reach platform routes only
  (D-037). Automatic selection is audited `auth.tenant_selected`; a switch records the previous membership.

## Session context for the web shell (Slice 2.4d)

- `GET /auth/session` (`@Authenticated`) → `SessionContextView`: user, active tenant, support session, the caller's
  memberships (active/suspended tenants, which one is active), live roles in the active tenant (with branch), platform
  roles, and the tenant and platform permission keys this request resolved. Inside a support session the roles are
  empty and the tenant permissions are the SS set. Computed by the API only; the web shows it and the API re-checks
  every call.

## Support sessions (Slice 2.4c)

- `POST /platform/support-sessions` `{ tenantId, reason }` → 201 `SupportSessionView` (`platform.support_access.start`):
  active or suspended tenants (D-098), archived → 409, unknown → 404. Opening another ends the previous one.
  `GET /platform/support-sessions/current` → `{ data: SupportSessionView | null }`; `POST …/:id/end` → 204.
- While live (60 minutes at most, D-037), the browser session that opened it works in that tenant with exactly the
  matrix's `SS` permissions (all reads), never from a membership. Every state-changing tenant request → 403
  `SUPPORT_READ_ONLY`; permissions outside `SS` → 403. Every allowed tenant request writes `support.accessed`
  (tenant, support session id, method, handler and permission — no URL or query). Opening and ending are audited
  (`support_session.started|ended|expired`) with the tenant, so the tenant's audit log shows them.
- It ends when ended, after 60 minutes, on sign-out or any other end of the browser session (idle or absolute expiry,
  password change, deactivation), when the tenant is archived or when the staff member loses
  `platform.support_access.start` — checked on every request, and abandoned sessions are closed by a sweep every
  minute (`expired`). Every end is audited.
- While in support, every mutation except sign-out and starting/ending support → 403 `SUPPORT_READ_ONLY` (switching
  tenant included); refused tenant requests are audited `support.denied` (method, handler, permission, code);
  non-tenant routes never see the support tenant. `current` and `AuthSessionView.support` report the session of this
  browser session only. Two starts at once → one 201, one 409. A route test keeps every SS-permission route a GET.

## Role assignments (Slice 2.4b)

- `GET /role-assignments?membershipId=…`, `POST /role-assignments` `{ membershipId, role, branchId | null }` → 201,
  `POST /role-assignments/:id/revoke` `{ reason }` → 200 — all need `role.assign`, all audited (`role.assigned`,
  `role.revoked`, `membership.branch_added`, `membership.primary_branch_set`).
- Tenant Admin: any tenant role, tenant-wide or on an active branch; a member not yet in that branch is added to it
  (D-093); other Tenant Admins too (D-094). Branch Admin: Learner or Instructor only, on its own branches only, for
  members already in one of them; it sees and revokes only assignments on its branches.
- Nobody changes their own roles (403 `SELF_CHANGE`); the last usable Tenant Admin (D-095) cannot be revoked (409
  `LAST_TENANT_ADMIN`, D-091). Every change runs under a per-tenant lock and re-reads the actor's own live roles, so an
  actor revoked a moment ago gets 403. Deactivated or platform-staff accounts get no roles (409 `INVALID_STATE`,
  D-095); duplicate (also when sent twice at once) → 409 `ALREADY_ASSIGNED`; Tenant
  Admin on a branch / Branch Admin without one → 422; another tenant's or out-of-reach membership, branch or
  assignment → 404. Changes apply to the holder on the next request.
- `POST /platform/tenants/:id/first-admin` `{ email, displayName }` (platform, `tenant.update`) → 201
  `{ userId, membershipId, assignmentId, accountCreated }` (D-092): creates the account if needed (set-password email),
  the membership and a whole-tenant Tenant Admin; 409 `TENANT_HAS_ADMIN` once the tenant has a usable one (D-095: an
  admin who never set a password does not count); never the caller's own or any platform staff account (one generic
  409 `INVALID_STATE`); reusing an existing account is audited (`accountReused`).

## People, job roles and tenant settings (Slice 2.5a)

- `GET /people` (`user.read`): `status`, `branchId`, `jobRoleId`, `search` (name, email, employee id), `sort`
  `name|email|createdAt`, keyset cursor. Tenant-wide callers see every member, all their branches and the primary
  marker; branch-scoped callers see members sharing one of their branches, only those branches, the roles on them and
  whole-organisation roles, no primary marker (D-026). A `branchId` outside the caller's scope lists nobody (it never widens the scope); a
  cursor is bound to tenant, scope and filters (422 elsewhere) and carries no name or email (for those sorts only the
  anchor id; the value is read back in the tenant). Instructors see nobody until Phase 4 assigns learners.
- `GET /people/:membershipId` → `PersonView` with `canManage` (may this caller change the member; the API re-checks).
  A branch-scoped caller who manages all the member's branches (D-101) also gets the primary marker here (nothing
  outside its scope is revealed), so it can act on `PRIMARY_BRANCH`; the list never shows it to branch-scoped callers.
  `deactivatedReason` only for callers who may deactivate or reactivate members (D-106).
- Changes — all under the tenant lock, the caller's live roles re-read, audited: `PATCH /people/:id`
  `{ version, employeeId?, department?, jobRoleId? }` (`user.update`; D-047; the account name is not editable here,
  D-105) · `POST /people/:id/deactivate|reactivate` `{ reason }` (`user.deactivate`/`user.reactivate`; D-102: the
  member's sessions in this tenant end, roles kept) · `POST /people/:id/branches` `{ branchId }` → 200 ·
  `POST /people/:id/branches/:branchId/remove` → 204 · `POST /people/:id/primary-branch` `{ branchId }` → 200
  (`membership.branch.manage`).
- Refusals: own membership → 403 `SELF_CHANGE`; a Branch Admin acting on a member who also belongs to a branch it does
  not manage, or holds any role it may not grant (anything but Learner/Instructor on a branch) → 403
  `OUTSIDE_BRANCH_SCOPE` (D-101 + amendment); out-of-reach member or branch,
  or another tenant's → 404; stale `version` → 409 `CONFLICT`; already in that state → 409 `INVALID_STATE`; last
  usable Tenant Admin → 409 `LAST_TENANT_ADMIN`; removing a branch with a live role on it → 409 `BRANCH_HAS_ROLE`, the
  primary branch while others remain → 409 `PRIMARY_BRANCH` (D-104); duplicate employee id → 422 `employeeId`
  `taken` (checked across the tenant, so a Branch Admin learns that an id is in use elsewhere — accepted); a job role
  that is not an active one of this tenant → 422 `jobRoleId` `unknown` (same answer for another tenant's role). The
  `PRIMARY_BRANCH` refusal can reach a Branch Admin only for members wholly inside its branches (D-101), so it reveals
  nothing outside its scope. Deactivation also ends any support session bound to the ended browser sessions.
- `GET /job-roles` (`tenant_settings.read`), `POST /job-roles` `{ name }`, `PATCH /job-roles/:id` `{ version, name }`,
  `POST /job-roles/:id/deactivate|reactivate` `{ reason }` (`reference_data.manage`, matrix "Departments, job roles"): names unique per tenant
  ignoring case (422 `name` `taken`); audited `job_role.*`.
- `GET /tenant-settings` (`tenant_settings.read`), `PATCH /tenant-settings` `{ version, displayName?,
  defaultTimezone?, defaultLocale? }` (`tenant_settings.update`): the caller's own tenant; feature switches read-only
  (D-031); audited `tenant_settings.updated`.

## Tenant audit log (Slice 2.6a)

- `GET /audit-events` (`audit.read`): the caller's tenant only, newest first by `(occurred_at, id)`, keyset cursor
  bound to tenant, scope and filters; filters `action` (exact key) and `support=true|false`. Branch-scoped readers
  see only events tagged with one of their branches; organisation-level events are for tenant-wide readers (D-109). Instructors, Learners and Learning Managers: 403.
- Actor: `user` (display name), `support` ("VacheLearn support" + display name + the support session's reason),
  `staff` (VacheLearn staff outside a support session), `system` (operator commands, jobs). Emails are never returned
  (D-099). "support" only when the actor is the session's own staff member (anyone else ending a session reads as
  `system`). `entityLabel`: the record in words, resolved in the tenant (member name, branch / job role name,
  `role·member` for a role, organisation name), else null. `before`/`after` are the safe subsets recorded (personal
  values as `[changed]`); for branch-scoped readers, branch ids outside their reach read `[other branch]`; tenant
  switches carry no ids. Deactivation reasons (`membership.deactivated|reactivated`) only for readers who may
  deactivate members, never in support sessions (D-106). Indexes `(tenant_id, occurred_at desc, id desc)` and
  `(tenant_id, branch_id, occurred_at desc, id desc)` serve both scopes.
- Support sessions: every request is audited by the guard (`support.accessed` / `support.denied`); detail reads marked
  `@RecordSupportView` (`GET /people/:id`, `GET /branches/:id`) also record `support.viewed` with the record id taken
  from the answer — which exists only because the scoped lookup found it — never from the URL (D-099).

## Invitations (Slice 3.1)

- Inviter routes act in the session's tenant: `GET /invitations` (`invitation.read`), `POST /invitations`
  (`invitation.create`), `POST /invitations/:id/resend` (`invitation.create`), `POST /invitations/:id/revoke`
  (`invitation.revoke`, reason required). Granting rules as role assignment: a Tenant Admin invites with any tenant role
  (Tenant Admin whole-tenant only, Branch Admin on a branch only); a Branch Admin only Learner/Instructor on its own
  branches. A branch outside the caller's reach, in another tenant or inactive → 404; a role the caller cannot grant
  → 403; a Branch Admin managing a Branch Admin invitation → 403 (it can see it, `canManage: false`).
- Refusals on create (409): `ALREADY_MEMBER` — the address has a membership in this tenant, active or deactivated
  (D-115; the message points to the profile); `INVITATION_PENDING` — an unexpired pending invitation exists (resend it
  instead; also the answer to two simultaneous creates). An expired pending one is replaced. Resend/cancel of an
  accepted or cancelled invitation → 409 `INVALID_STATE`. A platform-staff or closed account is **not** refused
  visibly (D-118): the invitation is created and answered like any other, its email job ends without sending
  (`failed`, no delivery, no token), and an acceptance with any link is 400 `INVALID_LINK` (D-037).
- Lists: newest first, `status` (`pending`, `expired` — derived from the expiry —, `accepted`, `revoked`), `branchId`
  (narrows, never widens), `search` (part of the address), signed cursor bound to the caller's scope (another
  tenant's or a wider scope's cursor → 422). Each row says `canManage`.
- The email (job `email.invitation`): ids only in the payload; the token is minted when the email is built and only
  its SHA-256 stored; the link is `${WEB_ORIGIN}/accept-invite#token=…` (fragment: never in a log or `Referer`); the
  subject carries no personal data. A resend clears the stored hash at once and bumps `send_count`, so only the newest
  email's link works; the validity restarts (tenant setting, D-050: 1–30 days, default 7).
- The invited person: `POST /invitations/preview` `{ token }` (public) → organisation, role, branch name, the invited
  address, `accountExists`, expiry. `POST /invitations/accept` `{ token, displayName, password }` (public) creates the
  account (address verified by the link), membership, branch, primary branch and role, and claims the invitation in one
  transaction; it never opens a session — the person signs in (D-116). An account already exists → 409
  `SIGN_IN_REQUIRED`. `POST /me/invitations/accept` `{ token }` (`@Authenticated`, signed in as the invited address;
  another address → 403 `WRONG_ACCOUNT`; inside a support session → 409 `SUPPORT_ACTIVE`). Unknown, used, cancelled,
  expired link, suspended/archived tenant, deactivated branch, or an inviter who no longer holds the authority → the
  same 400 `INVALID_LINK`. Password policy → 422 on `password` as for set-password.
- Audit: `invitation.created`, `invitation.resent`, `invitation.revoked`, `invitation.accepted` (the invited person);
  the membership, branch and role rows created on acceptance are audited with the **inviter** as actor and reason
  "Invitation accepted". No address appears in audit `after` values (the log shows it as the record's label).
- Resend of an invitation whose inviter can no longer grant it (role revoked, membership deactivated) → 409
  `INVITER_CANNOT_GRANT`: the link stays the inviter's grant and would fail at acceptance; cancel it and invite again.
  Replacing an expired pending invitation needs the right to cancel it (a Branch Admin cannot replace another
  branch's or a tenant-wide one: 409 `INVITATION_PENDING`). Support sessions see no invited address as an audit-log
  label (matrix: support sees no invitations).
- Rate limits (D-117, Proposed): sending (create + resend) 100 per inviter and 300 per tenant per hour, 5 resends per
  invitation per day; link use (preview + both accepts) 10 per link per 15 minutes plus 300 per client network per
  15 minutes → 429 `RATE_LIMITED`. Residual (accepted with D-116): whoever holds a forwarded link can create the
  account for an address that has none yet; the owner recovers it through "Forgot your password?" (D-087, D-049).

- D-122 (Slice 3.2): `POST /invitations` takes an optional `groupId`. The group must be active, visible in the
  inviter's live `group.member.manage` reach (else 404, as for any id they cannot see), and whole-organisation or on
  the invited branch (else 422 `groupId` `branch_mismatch`; archived → 422 `archived`). The view shows `group`. On
  acceptance the person is added to the group (audited `group.member_added`, the inviter as actor) only while the group
  is still active and the inviter still manages it; otherwise they join without it (D-123), recorded as
  `invitation.group_skipped` with a reason code (`group_unavailable` / `inviter_cannot_manage`). An invitation's `group`
  is shown only to readers whose `group.read` reach covers that group (a Branch Admin sees `null` for a
  whole-organisation group).

## Tenant branding (Slice 3.8)

- `GET /tenant/branding` (`branding.read`: every tenant role, any scope — one record per tenant; support sessions
  read it): `{ primaryColor, logo: { assetId, fileName, contentType } | null, version, updatedAt }`. No row yet →
  `primaryColor: null`, `logo: null`, `version: 1`, `updatedAt: null`. The tenant is the session's.
- `PATCH /tenant/branding` `{ version, primaryColor?, logoAssetId? }` (`branding.update`, Tenant Admin, checked live):
  `primaryColor` is `#rgb`/`#rrggbb` (stored lower-case `#rrggbb`) or null for VacheLearn's own colour; below **4.5:1
  against white** → 422 `primaryColor` `low_contrast`, message naming the ratio (rounded down) and a passing darker shade
  (D-146; the formula is `contrastRatio` in `packages/contracts`). `logoAssetId` must be a ready `tenant_logo` image of
  this tenant, else 422 `logoAssetId` `not_found` (another tenant's, a course cover, a lesson file). Stale version or two
  first changes at once → 409. Audited `branding.updated` with before/after when something changed.
- `POST /tenant/branding/logo` (multipart `file`, `branding.update`): PNG, JPEG or WebP up to 5 MB, type from the
  contents (D-132) → 201 `AssetView` with `purpose: tenant_logo`; becomes the logo when saved with PATCH.
- `GET /tenant/branding/logo` (`branding.read`): 302 to a 5-minute signed link for the **current** logo
  (`Cache-Control: no-store`, `Referrer-Policy: no-referrer`); none → 404. One query decides it, so it signs nothing else.
- Asset purpose (D-149): `POST /assets` now records `course_cover` for images and `lesson_file` for documents and videos;
  `AssetView.purpose` is returned everywhere. A cover must be a `course_cover` and a lesson file a `lesson_file` (else
  422 `not_found`, after the kind checks `not_image` / `wrong_kind`).

## Course catalog (Slice 3.7)

- `GET /catalog/courses`, `GET /catalog/courses/:id`, `GET /catalog/courses/:id/cover` (`catalog.browse`: Tenant Admin,
  Branch Admin, Learning Manager, Instructor, Learner; Compliance Viewers and support sessions → 403). The tenant comes
  from the session. Every holder sees the same set (D-143): the **current published version of active courses whose
  version visibility is `catalog`**; drafts, earlier versions, archived and `assigned_only` courses never appear, and
  any id that is not visible (or not a UUID) is 404.
- List query (`CatalogCourseQuery`): `q` (1–100 characters, contains-match on title or summary, case-insensitive),
  `categoryId`, `tagId`, `level`, `deliveryMode`, `language`, `duration` (`max15` ≤ 15 min, `max60` 16–60, `max240`
  61–240, `over240` > 240; a course without a duration matches none), `sort` `title` (A→Z, default) or `newest`
  (published, newest first), `cursor`, `limit` 1–100 (default 25). Unknown parameters, `tenantId` included, → 422; the
  cursor is signed and bound to tenant, filters, sort and limit (another query → 422 `cursor` `invalid`). A filter naming
  another tenant's category or tag matches nothing. Search is a plain contains-match (fine at tenant scale; a trigram
  index or full text if catalogs grow).
- Card: `id` (the course id), title, summary, category, level, delivery mode, language, duration, `hasCover`,
  `publishedAt`. Detail adds description, tags, objectives, audience, prerequisites, `versionNumber`, and an outline of
  module titles with lesson title, type, required and duration — never lesson text, addresses or file ids (D-145).
- Cover: 302 to a 5-minute signed link (`Cache-Control: no-store`, `Referrer-Policy: no-referrer`) for the cover of a
  visible course's current version; no cover or not visible → 404. The asset routes stay course readers' (D-133).
- `GET /catalog/courses/filters` (3.7b, `catalog.browse`): `{ categories, tags }` — the `{ id, name }` of every
  category and tag on at least one visible course, by name; never one only a hidden, draft or archived course uses, and
  never another tenant's. Learners cannot read the category and tag lists themselves, so the catalog's menus use this.
- Visibility is a draft field (`visibility`: `assigned_only` default, or `catalog`) on `PATCH /courses/:id/draft`,
  audited with the other basics, copied by Edit course and frozen when published (D-144).

## Publishing, versions and archive (Slice 3.6)

- Routes in the session's tenant (D-022, D-140–D-142). Reads (`course.read`, every course reader per D-127; support
  sessions too): `GET /courses/:id/publish-check` (`{ draftId, version, nextVersionNumber, issues[] }`; no draft →
  409 `NO_DRAFT`), `GET /courses/:id/versions` (published versions, newest first, `{ data, page }`; the cursor is bound
  to the course — another course's cursor → 422).
- `POST /courses/:id/versions/:versionId/publish` `{ version, note? }` (`course.publish`, Tenant Admin, live): the
  named version must be this course's draft (else 404; already published → 409 `VERSION_PUBLISHED`); a stale token →
  409 `CONFLICT`; archived → 409 `COURSE_ARCHIVED`; any D-140 problem → **422 with one field error per problem**
  (`field` = `summary` · `categoryId` · `objectives` · `modules` · `modules.<id>` · `lessons.<id>`, `code` from
  `CoursePublishIssueCode`). The number is the highest published + 1 under a lock on the course row; two concurrent
  publishes of one draft → one 200, one 409. The course then points at the new version and its listing title follows it.
- `POST /courses/:id/draft` (`course.update`): "Edit course" — copies the current published version (basics, tags,
  cover, modules, lessons and their file references; new ids) into a new draft. A draft exists → 409 `DRAFT_EXISTS`;
  never published → 409 `NOT_PUBLISHED`. `DELETE /courses/:id/draft?version=N` (`course.update`): discards the draft
  and its outline; never published → 409 `NEVER_PUBLISHED` (archive it instead); the listing title goes back to the
  published version's.
- `POST /courses/:id/archive` · `/restore` `{ reason }` (`course.archive`): 3–500 characters; same state → 409
  `INVALID_STATE`. While archived every draft change, publish, new draft and discard → 409 `COURSE_ARCHIVED` (and the
  database refuses them, waiting on the course row so a change in flight cannot slip past an archive). New enrolments are refused from Phase 4 on.
- `CourseAdminView` gains `canStartDraft`, `canPublish`, `canArchive` and `archived: { at, reason } | null` (the reason
  only for `course.archive` holders). With no draft, `GET /courses/:id/draft/content` and `…/lessons/:lessonId` read
  the current published version (`source: { status: 'published', versionNumber }`, `canEdit` false); changes still
  need a draft (409 `NO_DRAFT`).
- Audited: `course.published` (version id and number, note `[set]`), `course.draft_created` (draft id, from number),
  `course.draft_discarded`, `course.archived` / `course.restored` (the reason in the entry's reason field, as for categories and tags). Another tenant's
  course or version → 404 on every route.

## Course content (Slice 3.5)

- Routes under `/courses/:id/draft` in the session's tenant. Reads (`course.read`, every course reader per D-127;
  Instructors 404 until 5.5): `GET content` (the outline: modules, lessons with type, completion rule, link address,
  file `{id, kind, fileName, status}` and `missing` — `body`/`url`/`file`/`assessment` or null — plus totals and
  `canEdit`, false for readers, support sessions and archived courses), `GET lessons/:lessonId` (one lesson with its text). Changes (`course.update`, Tenant Admin, live and
  tenant-wide): `POST modules`, `PATCH modules/:moduleId`, `DELETE modules/:moduleId?version=N` (its lessons go too),
  `PUT modules/order`, `POST modules/:moduleId/lessons`, `PUT modules/:moduleId/lessons/order`,
  `PATCH lessons/:lessonId`, `POST lessons/:lessonId/move` (`{moduleId, position}`, 200), `DELETE lessons/:lessonId?version=N`.
- Every change names the draft `version` (the basics form's token too, D-137) and answers with the whole outline and
  the new token; stale → 409 `CONFLICT`. No draft → 409 `NO_DRAFT`; archived → 409 `COURSE_ARCHIVED`; over a limit
  (50 modules, 100 lessons per module, 500 per course) → 409 `CONTENT_LIMIT`. A reorder names every item exactly once
  (422 `ids`/`not_a_permutation`). Content fields that do not fit the lesson's type → 422 `not_for_type`; the type is
  fixed (an unknown field). Text: plain text ≤ 20,000 characters, no invisible or control characters except new
  lines and tabs; links: `https://` without credentials, normalised; files: this tenant's, of the lesson's kind, not
  failed (`not_found`/`wrong_kind`/`failed`). Ids from another tenant, course or version → 404.
- Audited: `course_module.created|renamed|deleted|lessons_reordered`, `course.modules_reordered`,
  `lesson.created|updated|moved|deleted`; text and addresses as set/changed, never by value.

## Assets (Slice 3.4)

- Routes in the session's tenant: `POST /assets?kind=image|document|video` (`asset.upload`, Tenant Admin; the only
  route that accepts `multipart/form-data`, one part named `file` — every other route answers 415 to a non-JSON body;
  same-origin and CSRF checks still apply). `GET /assets/:id` (details), `GET /assets/:id/access`
  (`{ url, expiresAt }`), `GET /assets/:id/content` (302 to the signed link, `Cache-Control: no-store`,
  `Referrer-Policy: no-referrer`; what `<img>` uses) — all route permission `course.read`, then D-133 (and D-138 for lesson files) in the service.
- Upload (D-131, D-132): streamed to a private temporary file (never held in memory), stopped past the kind's limit
  (422 `file` `too_large`); the type is detected from the contents (422 `type_not_allowed` for SVG, Office files,
  executables or a mismatch); empty → 422 `empty`. Image: PNG/JPEG/WebP ≤ 5 MB · document: PDF ≤ 25 MB · video:
  MP4/WebM ≤ 500 MB. Stored under `tenants/{tenantId}/{kind}/{random UUID}`; the key is never returned. SHA-256 and
  the cleaned file name (no path, control or bidi characters) are recorded. `scanStatus` is `not_scanned` (D-134).
  Live tenant-wide `asset.upload` is re-checked before reading and before recording (support sessions 403).
  A declared `Content-Length` far over the limit is refused before the body is read; past the limit the API stops
  reading and closes the connection (`Connection: close`). An upload cut off midway leaves no temporary file or
  record. At most two uploads per person at once (429 `TOO_MANY_UPLOADS`; per API process). Node's default 5-minute
  request timeout applies, so a 500 MB video needs about 14 Mbit/s upstream — larger or slower uploads wait for direct
  upload with the real video provider (D-006).
- Videos (D-006 `mock`): created `processing`; the job `asset.video_check` (one per asset) marks them `ready` (or
  `failed` with a reason); `/access` before then → 409 `ASSET_NOT_READY`.
- Reading (D-133): Tenant Admins read every asset of the tenant; course readers (D-127: TA, BA, LM, CV, support
  sessions) read an asset that is a course's cover; everyone else — other tenants, Instructors, learners (until
  Phase 4) — gets 404, the same as a missing asset. Links last 5 minutes (D-135); documents download as attachments,
  images and video display inline, always with the detected content type; the download name's extension follows the
  detected type (a PDF named `x.html` downloads as `x.pdf`).
- Signed links are secrets while they live: never logged (request log: path only; `location` redacted), never stored.
- `PATCH /courses/:id/draft` accepts `coverAssetId` (null removes it): a ready image of this tenant, else 422
  `coverAssetId` `not_found` / `not_image` / `not_ready`. The draft view returns `cover { id, fileName }`; list rows
  `coverAssetId`. Audit: `asset.uploaded` (kind, type, size); cover changes inside `course.draft_updated` (ids).

## Categories, tags and courses (Slice 3.3)

- Routes in the session's tenant: `GET /categories`, `GET /tags` (`course.read`); `POST /categories|tags`,
  `PATCH /categories|tags/:id`, `POST /categories|tags/:id/archive|reactivate` (`catalog.manage`). `GET /courses`,
  `GET /courses/:id` (`course.read`); `POST /courses` (`course.create`); `PATCH /courses/:id/draft` (`course.update`).
- Who sees courses (D-127): every `course.read` caller with tenant or branch reach sees every course of the tenant,
  drafts included, read-only (`canEdit` false); an Instructor (assigned reach) gets an empty list and 404 on a course
  until class sessions exist (5.5). Creating and editing re-check the caller's live tenant-wide reach (else 403).
- Categories and tags (D-128): names unique per tenant ignoring case (422 `name` `taken`); rename names `version`
  (stale → 409 `CONFLICT`); archive/reactivate with a reason (already in that state → 409 `INVALID_STATE`); never
  deleted. The lists follow D-127 (an Instructor gets an empty list); `archivedReason` is returned only to catalog
  managers (null for other readers). Every change re-checks the caller's live tenant-wide `catalog.manage`.
- Names and titles are NFC-normalised; control, bidi-override and zero-width characters are refused (422). Course
  titles may keep the zero-width joiner and non-joiner, which Indic scripts need (D-129).
- `POST /courses` (`{ title, summary?, categoryId?, level?, deliveryMode?, language? }`) creates the course and its
  first draft; the slug comes from the title, then `-2` … `-5` when taken, then a random six-character suffix; a title
  without Latin letters or digits gets `course-<random>` (D-130, one bounded lookup). `PATCH /courses/:id/draft` names the
  draft `version` and any basics to change (stale → 409 `CONFLICT`, nothing written; no change → 200 with the same
  version). `categoryId` / `tagIds` (≤ 10, no duplicates) must be this tenant's — another tenant's id or an unknown one
  is 422 `not_found` — and active, unless already on the draft (422 `archived`). An archived course → 409
  `COURSE_ARCHIVED`; a course without a draft → 409 `NO_DRAFT` (drafts of published courses come with 3.6).
- `GET /courses`: `search` (title), `status` (`draft`/`published`/`archived`), `categoryId`, `level`, `deliveryMode`,
  `language`; `sort` `title`/`updatedAt`; cursors bound to the tenant and query (422 otherwise). Metadata filters apply
  to the draft, else a published version (3.6 narrows this to the current published version).
- Audit: `category.*` / `tag.*` (`created`, `renamed`, `archived`, `reactivated`), `course.created`,
  `course.draft_updated` (changed field names; title, category, tags, level, language and duration by value; summary,
  description, audience, prerequisites and objectives only as `[changed]`). The audit log labels courses by title and
  categories and tags by name (also inside support sessions: matrix `course.read` SS).

## Groups (Slice 3.2)

- Routes in the session's tenant: `GET /groups`, `GET /groups/:id`, `GET /groups/:id/members` (`group.read`);
  `POST /groups`, `PATCH /groups/:id`, `POST /groups/:id/archive`, `POST /groups/:id/reactivate` (`group.manage`);
  `POST /groups/:id/members`, `POST /groups/:id/members/:memberId/remove` (`group.member.manage`).
- Scope (D-121): a tenant-wide caller reaches every group; a branch-scoped one (Branch Admin, branch-scoped Learning
  Manager or Compliance Viewer) only groups on its branches — never whole-organisation groups. Anything out of reach is
  a 404; creating a whole-organisation group without tenant-wide reach is a 403. `branchId` and `scope` list filters
  narrow the reach, never widen it; cursors carry the reach in their key (another scope → 422).
- The scope (`branchId`) is fixed at creation; `PATCH` changes name and description only, naming `version` (stale →
  409 `CONFLICT`). A taken active name → 422 `name` `taken` (also on reactivate). Archive/reactivate of a group already
  in that state → 409 `INVALID_STATE`.
- Adding members (`{ membershipIds: [...] }`, 1–100): active members of the tenant, and of the group's branch for a
  branch group (D-120). One id the caller may not add → 404 and nothing is added; a branch-scoped caller adds or
  removes only members within D-101 reach (all their branches among the caller's, only Learner/Instructor roles), else
  403 `OUTSIDE_BRANCH_SCOPE` and nothing changes (D-125); member rows carry `canRemove` for the screen; a deactivated member → 422
  `membershipIds` `deactivated`; an archived group → 409 `GROUP_ARCHIVED`; a group on an inactive branch → 409
  `BRANCH_INACTIVE`. Already-current members are skipped:
  `{ added, alreadyMembers }` (a retry adds nothing). Removing ends one spell with a reason (already removed → 409
  `INVALID_STATE`); history is listed with `state=removed`. Removing a member from a branch
  (`POST /people/:id/branches/:branchId/remove`) first ends their spells in that branch's groups with the reason
  "Left the branch".
- Audit: `group.created`, `group.updated` (the description recorded as changed, never by value), `group.archived`,
  `group.reactivated` (with reason), `group.member_added`, `group.member_removed` (reason; `after.membershipId`). The
  audit log labels groups by name (not inside support sessions, which do not see groups). Accepted: a taken name
  reveals that an unseen group has it (D-124); removed spells keep former branch members' name and email (D-126).

## Password links (Slice 2.3c)

- Accounts start without a password (D-083): `pnpm --filter api user:create --email … --name … --reason …` creates one and sends
  its set-password email (invitations, Slice 3.1, create the account on acceptance instead). Links are single-use, minted when the email is sent
  (only the SHA-256 is stored, D-081), carry the token in the URL **fragment** (`/set-password#token=…`,
  `/reset-password#token=…`) so it never reaches a server log or `Referer`, and expire after 7 days (set) or
  30 minutes (reset) (D-087). A newer link of the same kind revokes the older one.
- `POST /auth/password/forgot` `{ email }` → always 202, empty body (no account enumeration). Active account with a
  password → reset link; without one yet → a fresh set-password link; unknown or deactivated → nothing. The account
  lookup runs after the 202 is sent, so response time does not reveal registered addresses. Limits
  (D-112): 3 per address per client network and 20 per IP per hour → 429, the same for known and unknown addresses.
- `POST /auth/password/set` `{ token, password }` → 204. Policy problems → 422 on `password` (`too_short`,
  `too_long`, `too_common`; the link stays usable). Unknown, used, revoked or expired link, or a deactivated account →
  400 `INVALID_LINK`. Success sets the password, verifies the address, revokes the user's other links and ends every
  session (D-049); the user then signs in. 30 attempts per IP per 15 minutes. A set-password link is refused once the
  account has a password. Minting, consuming and the email's delivery record run under the user's row lock and in
  the delivery transaction (D-081); each send attempt has its own Message-ID, because a resend carries a new link.

## Tenancy (Slice 2.2)

- Platform: `POST /platform/tenants` (duplicate slug → 422 `fieldErrors: [{ field: "slug", code: "taken" }]`),
  `GET /platform/tenants` (cursor list: `status`, `search`, `sort=createdAt|displayName`, `direction`), `GET` /
  `PATCH /platform/tenants/:id`, `POST /platform/tenants/:id/suspend|reactivate|archive` with `{ "reason" }`.
- Tenant: `GET /branches` (cursor list: `status`, `search`, `sort=name|code|createdAt`), `POST /branches`,
  `GET` / `PATCH /branches/:id`, `POST /branches/:id/deactivate|reactivate` with `{ "reason" }`. No tenant id
  anywhere: the tenant is the caller's.
- Edits carry the `version` they read: a stale version is 409 `CONFLICT` and nothing changes. Invalid lifecycle
  transitions are 409 `INVALID_STATE`; archived tenants are final and cannot be edited either (D-080, Proposed).
  The tenant slug cannot be changed (D-079).
- `POST /branches` needs `branch.create` **and** tenant-wide scope: a branch-scoped caller gets 403 even with the
  permission (they could never see the new branch). Updates and lifecycle actions re-apply the caller's branch scope
  in the write itself.
- Cursors are opaque, HMAC-signed with `CURSOR_SECRET` (required in production; random per process elsewhere) and
  bound to the query and the caller's scope: a forged, altered or malformed cursor, or one reused with other filters,
  another tenant or another scope, is 422 (`field: "cursor"`), never a 500. They hold a sort value and an id, never
  personal data. Malformed ids are 404, like missing ones.
- Every change writes an `audit_events` row in the same transaction (actor, tenant, branch, action, reason,
  request id, changed fields before/after). Personal fields (the tenant contact email) are recorded as
  `"[changed]"`, never by value, because audit rows can never be erased. A stale `version` fails before the diff.

## Request IDs

Every response carries `x-request-id` (`req_<uuid>`), and every error envelope and log line carries the same value.
The ID is always generated by the API, so a client cannot reuse another request's ID to confuse correlation or support
lookups. A client's own `x-request-id`, if it is 8–64 characters of `[A-Za-z0-9._-]`, is logged as `clientRequestId`
only.

## CORS

Only the web origin (`WEB_ORIGIN`) receives CORS headers, with credentials (the session cookie from Slice 2.3). Other
origins get no `Access-Control-Allow-Origin` at all.

## Logging

Structured JSON (pino) with the request ID. Request headers are logged from an allowlist only (`user-agent`,
`content-type`, `content-length`, `origin`) — never `Authorization`, `Cookie`, `Referer`, API keys or signatures.
Credential-like fields (`password`, `token`, `secret`, `inviteToken`, `signedUrl`, `answers`…) are redacted at any of
the first three levels. Errors are logged as type, code, message and stack only, with connection-string credentials
and `key=value` secrets scrubbed — never other error properties or `cause`. Request bodies are never logged; URLs are
logged without their query string. Successful `/health` and `/ready` probes are not logged.

## OpenAPI

Served at `/api/docs` when `ENABLE_API_DOCS=true`, or by default when `NODE_ENV=development`. Never in production
(configuration refuses it). `NODE_ENV` has no default, so a misconfigured deploy cannot fall back to development.
