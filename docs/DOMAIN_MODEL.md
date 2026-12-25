# VacheLearn Domain Model

Status: conceptual model (§1–§7) **Proposed** (Phase 0, 2026-10-20); the R1 tables are built (Phase 2, see "Physical
schema" below, checked against `schema.prisma` at the Phase 2 exit gate, 2026-11-11). The physical schema is written
slice by slice and this file is updated in the same change. Sources: MASTER_PROMPT §6, spec §3
and §4–§15, `docs/LEGACY_CAPABILITY_INVENTORY.md`. Decision IDs refer to `docs/DECISIONS.md`.

## 1. Classification rules

- **Global** — not owned by one tenant. Never reachable through a tenant route except via the actor's own record.
- **Tenant-owned** — `tenant_id NOT NULL`, `@@unique([tenantId, id])`, every relation to another tenant-owned model
  is a composite FK `(tenant_id, x_id) → x(tenant_id, id)` (`.claude/rules/database.md`).
- **Branch-scoped** — tenant-owned **and** visibility to branch-scoped actors depends on a branch. Either the row
  stores `branch_id` directly (*direct*), or branch is derived through the learner's branch memberships (*derived*,
  semantics pending **D-026**).
- **Evidence** — insert-only from the application; corrections are new rows referencing the old one.

Naming: auth sessions are `AuthSession`; classroom sessions are `ClassSession` (MASTER_PROMPT §6).
Spec §3 names that differ: `ProgressRecord` → `LessonProgress`; `SessionEnrollment` → `SessionRegistration`;
`InstructorAssignment` → `SessionInstructor`; `Product/Offer` → `Offer`. `GradingResult` (spec) is folded into
`Attempt` (score, passed, grading status) until manual grading exists. `ContentProviderRef` (spec) becomes
`Asset.provider` + `Asset.providerRef`.

## Physical schema (built so far)

`apps/api/prisma/schema.prisma` + `apps/api/prisma/migrations/` are the source of truth; this section records what is
built and the guarantees the database itself enforces.

| Table | Slice | Class | Database guarantees |
|---|---|---|---|
| `tenants` | 2.2 | Global | `slug` unique and CHECK-formatted (D-079); suspended/archived rows must record when and why (CHECK); `version` for optimistic concurrency; UUID v7 ids (`uuidv7()`, Postgres 18) |
| `tenant_settings` | 2.2 | Tenant-owned (1:1) | Five feature flags, all false by default (D-031) |
| `branches` | 2.2 | Tenant-owned | `(tenant_id, id)` unique (target of composite FKs); `(tenant_id, code)` unique; code CHECK-formatted, uppercase; inactive rows must record when and why |
| `audit_events` | 2.2 (indexes 2.6a) | Evidence | Read newest first by `(tenant_id, occurred_at desc, id desc)` and `(tenant_id, branch_id, …)` (D-109); insert-only (trigger rejects UPDATE/DELETE); `(tenant_id, branch_id) → branches(tenant_id, id)` composite FK plus CHECK `branch_id IS NULL OR tenant_id IS NOT NULL` (a NULL would skip the FK); `actor_user_id` gets its FK to users in 2.3 |
| `jobs` | 2.3a | Global (platform-internal; optional `tenant_id` FK) | `(type, business_key)` unique (enqueue is idempotent); status enum `queued/running/retrying/succeeded/failed`; CHECKs: `running` ⇔ locked, `succeeded/failed` ⇔ `completed_at`, `attempts` between 0 and `max_attempts` (1–20), `type` formatted `resource.action`; `last_error` ≤ 500 characters, sanitised by the runner; payload never holds secrets (D-081) |
| `email_deliveries` | 2.3a | Global (one per email job) | `job_id` unique (one delivery per job → a retry after sending does not resend); `sent` ⇔ `sent_at` (CHECK); holds Message-ID and provider only — no address or body |
| `users` | 2.3b | Global | `email` CITEXT unique (case-insensitive) and CHECK-formatted; deactivated ⇔ `deactivated_at` (CHECK); never deleted; `audit_events.actor_user_id` → `users` |
| `user_credentials` | 2.3b | Global (1:1 user) | Argon2id PHC hash only (CHECK prefix `$argon2id$`); kept apart so ordinary user queries never select it |
| `auth_sessions` | 2.3b | Global | `token_hash` = SHA-256 hex, unique (CHECK); `expires_at > created_at`; ended ⇔ `end_reason` (CHECK); rows are kept after ending |
| `rate_limit_buckets` | 2.3b | Global (operational) | Fixed-window counters keyed by a hash of the subject (no address or IP in clear); `count ≥ 1` |
| `password_links` | 2.3c | Global (per user) | `token_hash` SHA-256 hex unique; `expires_at > created_at`; never both used and revoked (CHECK); **at most one live link per user and purpose** (partial unique index); purpose `set_password` / `reset_password` |
| `memberships` | 2.4a | Tenant-owned | `(tenant_id, user_id)` unique; `(tenant_id, id)` and `(user_id, id)` unique (composite FK targets); deactivated ⇔ `deactivated_at`; primary branch must be one of the member's branches (deferred constraint trigger, D-026) |
| `membership_branches` | 2.4a | Tenant-owned | Composite FKs to the membership and the branch in the same tenant; PK `(membership_id, branch_id)`; insert/delete only; deleting one is refused while the member holds a live role on that branch (trigger, D-104) |
| `role_assignments` | 2.4a | Tenant-owned | Fixed role enum (D-053); `branch_id` null = whole tenant; composite FKs; Branch Admin needs a branch (CHECK); revoked with reason, never deleted; one live assignment per member + role + scope (partial unique, NULLS NOT DISTINCT); a live branch role needs the member to belong to that branch (deferred constraint trigger since 2.5a, replacing the 2.4a FK so revoked roles do not pin a member to a branch, D-104) |
| `memberships` (2.5a fields) | 2.5a | Tenant-owned | D-047: `employee_id` CITEXT, 1–40 characters (CHECK), unique per tenant ignoring case; `department` free text ≤ 100 (D-103); `job_role_id` composite FK `(tenant_id, job_role_id) → job_roles(tenant_id, id)` |
| `job_roles` | 2.5a | Tenant-owned | Name CITEXT 2–80 characters (CHECK), unique per tenant ignoring case; `(tenant_id, id)` unique (FK target); inactive ⇔ `deactivated_at` (CHECK); never deleted |
| `auth_sessions.end_reason` | 2.5a | — | Adds `membership_deactivated` (D-102: a member's sessions in that tenant end when the membership is deactivated) |
| `platform_role_assignments` | 2.4a | Global | One live per user + role; revoked with reason; grants platform routes only (D-037) |
| `auth_sessions.active_membership_id` | 2.4a | — | Composite FK `(user_id, active_membership_id) → memberships(user_id, id)`: a session can only point at its own user's membership (D-089) |
| `platform_support_sessions` | 2.4c | Global (names a tenant) | Reason ≥ 3 characters; at most 60 minutes (CHECK, D-037); ended ⇔ `end_reason` (`ended`, `expired`, `signed_out`, `tenant_archived`, `staff_role_revoked`); one live per staff member (partial unique); bound to the opening `auth_sessions` row (FK) |
| `tenant_settings.invitation_expiry_days` | 3.1 | Tenant-owned (1:1) | D-050: default 7, CHECK 1–30; changed by the Tenant Admin in Settings (optimistic concurrency on the tenant row) |
| `invitations` | 3.1 | Tenant-owned, direct (`branch_id?`) | `email` CITEXT, lower-case + `@` shape + ≤ 254 (CHECK); fixed role enum (D-053); composite FKs `(tenant_id, branch_id) → branches` and `(tenant_id, accepted_membership_id) → memberships`; Branch Admin needs a branch, Tenant Admin none (CHECKs, as role assignments); `token_hash` SHA-256 hex, unique, **only while pending** (CHECK); accepted ⇔ `accepted_at` + user + membership, revoked ⇔ `revoked_at` + actor + non-blank reason (CHECKs); `send_count ≥ 1`; `expires_at > created_at`; **one pending invitation per tenant + address** (partial unique index); closed rows are history — a trigger rejects any UPDATE of an accepted/revoked row and every DELETE |
| `groups` | 3.2 | Tenant-owned, direct (`branch_id?`; null = whole tenant, D-119) | Name CITEXT 2–80 (CHECK), **unique per tenant among active groups ignoring case** (partial unique, D-121); description non-blank ≤ 500; archived ⇔ `archived_at` + actor + non-blank reason (CHECK); `(tenant_id, id)` unique (FK target); composite FK `(tenant_id, branch_id) → branches`; trigger: never deleted, tenant and branch never change |
| `group_members` | 3.2 | Tenant-owned (one row per spell) | Composite FKs to the group and the membership in the same tenant; **one current spell per group + member** (partial unique `WHERE removed_at IS NULL`); removed ⇔ `removed_at` + actor + non-blank reason (CHECK); trigger: never deleted, a removal is final, identity columns never change; insert trigger: the group must be active and, for a branch group, the member must belong to that branch (D-120); deleting a `membership_branches` row is refused while the member has a current spell in that branch's groups |
| `invitations.group_id` | 3.2 | — | D-122: composite FK `(tenant_id, group_id) → groups`; frozen with the rest of the grant while pending (trigger) |
| `categories`, `tags` | 3.3 | Tenant-owned, direct (no branch) | Name CITEXT (category 2–60, tag 2–40 CHECK), **unique per tenant ignoring case**; archive recorded together (`archived_at`, `_by_id`, reason; CHECK); **never deleted, never move tenant** (trigger, D-128) |
| `courses` | 3.3 | Tenant-owned, direct (no branch, D-127) | Slug lowercase `a-z0-9-` ≤ 80 (CHECK), **unique per tenant**; listing `title` 3–120 (kept equal to the draft's by the service); composite FK to the owner membership; archive recorded together (CHECK); **tenant and slug fixed** (trigger, D-130). **3.6:** `current_published_version_id` — composite FK to a version in the same tenant, unique; **a published version of this course, never cleared, only moves to a higher number** (trigger, D-141). `selfEnrollment` comes with the catalogue (D-046) |
| `course_versions` | 3.3 | Tenant-owned | Composite FKs to the course and the category in the same tenant; title 3–120, language in the D-129 list, duration 1–10 000, ≤ 20 objectives (CHECKs); `version_number`, `published_at`, `published_by_id` set exactly when `published` (CHECK); **at most one draft per course** (partial unique); `(tenant_id, course_id, version_number)` unique; **a published version never changes and is never deleted; a version never moves course or tenant; a version is inserted only as a draft** (triggers); `objectives` never null (CHECK). **3.6:** `version_note` ≤ 500, only on a published version (CHECK, D-141); **an archived course's versions — its draft included — cannot be inserted, changed or deleted** (trigger, D-142); the outline and tag triggers refuse changes under an archived course too |
| `course_version_tags` | 3.3 | Tenant-owned | Composite FKs to the version and the tag in the same tenant; **≤ 10 per version and frozen once the version is published** (trigger, D-128) |
| `assets` | 3.4 | Tenant-owned, direct (no branch) | Type and size per kind (CHECK, D-132); `storage_key` unique and shaped `tenants/{own tenant}/{own kind}/{UUID v4}` (CHECK); SHA-256 hex; videos only through a video provider (CHECK); status recorded with `ready_at` / `failed_at` + reason (CHECK); **never deleted, the stored file's fields never change, only processing → ready / failed** (trigger, D-135) |
| `course_versions.cover_asset_id` | 3.4 | — | Composite FK to `assets` in the same tenant; **a cover is a ready image** (trigger, D-133); frozen once published (existing trigger) |
| `auth_sessions.support_session_id` | 2.4c | — | Composite FK `(user_id, support_session_id) → platform_support_sessions(staff_user_id, id)`: a browser session can only carry its own staff member's support session; `audit_events.support_session_id` now references it too |

Optimistic concurrency: `tenants`, `tenant_settings`, `branches` (2.2), `memberships` (2.4a), `job_roles` (2.5a) and
`groups` (3.2) carry `version INTEGER NOT NULL DEFAULT 1`; an edit names the version it read and a stale one is a 409.

Not built yet: everything else in §2. Department is a free-text membership field for now (D-103), not a table.

## 2. Entity inventory

Release: R1 = Phase 2 · R2 = Phases 3–4 · R3 = Phase 5 · R4 = Phase 6.

### Tenancy and identity (R1)

| Entity | Class | Key fields | Uniqueness / notes |
|---|---|---|---|
| Tenant | Global | id, slug, displayName, status, defaultTimezone, defaultLocale, suspendedAt/Reason/ById, archivedAt (+ D-048 fields) | `slug` unique globally; rename never changes id |
| TenantBranding | Tenant-owned | tenantId (PK/FK), primaryColor (`#rrggbb` lower case, CHECK; 4.5:1 on white checked by the API, D-146), logoAssetId (composite FK to a `tenant_logo` asset of the same tenant; trigger `tenant_brandings_logo_fits`), `version`, updatedById | Built 3.8a (D-146–D-149). No row = VacheLearn colour, no logo; the first change creates it as version 2; changes audited (`branding.updated`) |
| TenantSetting | Tenant-owned | tenantId (PK/FK), typed columns: learning defaults, catalog visibility (D-021), invitation expiry (D-050), feature flags (D-031), `version` | One row per tenant; optimistic concurrency |
| TenantBranding | Tenant-owned | logo asset, primary colour (contrast-checked), certificate defaults, `version` | One row per tenant; R2 (needs storage) |
| TenantDomain | Tenant-owned | hostname, verifiedAt | Only if D-021 enables custom domains; not R1 |
| Branch | Tenant-owned, direct (itself) | code, name, address, timezone, status, deactivatedAt | `(tenant_id, code)` unique |
| Department | Tenant-owned | name, code?, status | `(tenant_id, name)` unique; candidate for Phase 5 (D-103: free text on the membership until then) |
| JobRole | Tenant-owned | name, status | `(tenant_id, name)` unique; for compliance applicability (D-047) |
| User | Global | email (citext), displayName, passwordHash, emailVerifiedAt, locale, timezone, status, deactivatedAt | `email` unique globally; never deleted if it has learning history |
| AuthSession | Global | userId, tokenHash, activeTenantId?, activeMembershipId?, createdAt, lastSeenAt, expiresAt, revokedAt, reason | Opaque token; only the hash is stored (D-010) |
| EmailVerificationToken, PasswordResetToken | Global | userId, tokenHash, expiresAt, usedAt | Single-use, hashed |
| Membership | Tenant-owned | userId (global FK), status (`invited`→`active`→`deactivated`), employeeId?, department? (free text, D-103), jobRoleId? | `(tenant_id, user_id)` unique; `(tenant_id, employee_id)` unique where not null |
| BranchMembership | Tenant-owned, direct | membershipId, branchId, isPrimary | `(tenant_id, membership_id, branch_id)` unique; exactly one primary per membership (partial unique) — D-026 |
| Role | Global | key (`tenant_admin`, …), name, scopeLevel | 7 fixed system roles (D-053) |
| Permission | Global | key (`course.publish`) | Code registry mirrored in `ROLE_PERMISSION_MATRIX.md` |
| RoleAssignment | Global for platform scope; Tenant-owned otherwise | userId/membershipId, roleId, scopeType (`platform`/`tenant`/`branch`), branchId?, grantedById, revokedAt/ById | One active assignment per (membership, role, scope); changes audited |
| Invitation | Tenant-owned, direct (branchId?) | email, role, branchId?, groupId? (3.2, D-122), tokenHash?, sendCount, lastSentAt, expiresAt, createdById, status (`pending`/`accepted`/`revoked`; `expired` derived), acceptedAt/UserId/MembershipId, revokedAt/ById/Reason | Built 3.1 (see Physical schema); optional group built 3.2 (D-122) |
| PlatformSupportSession | Global | staffUserId, tenantId, reason, startedAt, expiresAt, endedAt, accessLevel | D-037; every action inside is audited with the support session id |
| AuditEvent | Evidence; Tenant-owned when tenantId set, else platform | actorUserId, tenantId?, branchId?, action, entityType, entityId, requestId, supportSessionId?, before/after (safe subset), occurredAt | Insert-only |

### Targeting and content (R2)

| Entity | Class | Key fields | Uniqueness / notes |
|---|---|---|---|
| Group | Tenant-owned, direct (branchId?; department scope deferred, D-119) | name, description, branchId?, status (`active`/`archived`), archivedAt/ById/Reason, version | Built 3.2: `(tenant_id, name)` unique among active ignoring case (D-121) |
| GroupMember | Tenant-owned | groupId, membershipId, addedAt/ById, removedAt/ById/Reason | Built 3.2: removal sets `removedAt` (history kept); one current row per (group, member); re-adding creates a new row (D-120) |
| Category, Tag | Tenant-owned (no branch) | name, status (`active`/`archived`), archivedAt/ById/Reason, version | Built 3.3: `(tenant_id, name)` unique ignoring case; archived, never deleted (D-128) |
| Course | Tenant-owned (no branch, D-127) | slug, title (listing), ownerMembershipId, status (`active`/`archived`), archivedAt/ById/Reason, currentPublishedVersionId?; selfEnrollment (D-046) with the catalogue | Built 3.3: `(tenant_id, slug)` unique; slug generated from the first title and fixed (D-130). Built 3.6: lifecycle **active ⇄ archived** (archive / restore with a reason, D-142); display status draft → published (first publish) → archived; the current version only moves forward (D-141) |
| CourseVersion | Tenant-owned | courseId, versionNumber?, status (`draft`/`published`), metadata (title, summary, description, **categoryId**, tags, level, language, durationMinutes, delivery mode, visibility, objectives, audience, prerequisites), completionPolicy (Phase 4, D-016), publishedAt/ById, versionNote?, `version` (concurrency) | Built 3.3: `(tenant_id, course_id, version_number)` unique; at most one `draft` per course (partial unique); immutable once `published` (trigger). Category and tags live on the version (D-128). Built 3.6: **draft → published** only through publish (D-140 checks; number = highest + 1, never reused); a new draft is a copy of the current version ("Edit course"); a draft is discarded only when a published version exists (D-141). Built 3.7: `visibility` (`assigned_only` default / `catalog`) is edited with the draft, copied by Edit course and frozen when published (D-144); the catalog shows the current published version of active courses with `catalog` visibility (D-143) |
| CourseVersionTag | Tenant-owned | courseVersionId, tagId | Built 3.3: ≤ 10 per version; frozen with a published version (D-128) |
| CourseModule, Lesson | Tenant-owned | CourseModule: courseVersionId, position (0…n-1), title. Lesson: courseVersionId, moduleId, position, title, type (`text`/`video`/`document`/`link`/`assessment`), required (default true), durationMinutes?, completionRule (fixed by type, D-041), body? (text only, plain text, D-136), url? (link only, https), assetId? (video/document only); assessmentId arrives with 4.4 | Built 3.5 (D-136, D-137): `(course_version_id, position)` and `(module_id, position)` unique; a lesson's module is in the same version and tenant (composite FK `(tenant_id, course_version_id, module_id)`); CHECKs: rule fits type, content fits type, https only; triggers: frozen unless the version is a draft, never moves version or tenant, type fixed, ≤ 50 modules / 100 per module / 500 lessons, the file's kind fits and is not failed. Deleting a draft module deletes its lessons |
| Asset | Tenant-owned | kind (`image`/`document`/`video`), purpose (`course_cover`/`lesson_file`/`tenant_logo`, D-149: set by the uploading route, never changed; CHECK ties it to the kind; covers, lesson files and logos each accept only their own purpose — service and trigger), storageKey (`tenants/{tenantId}/{kind}/{uuid}`, never exposed), contentType (detected from contents), sizeBytes, sha256, fileName (cleaned), provider (`storage`/`mock_video`), providerRef, status (`processing`/`ready`/`failed`; written after the file is stored, so no `uploading` row), scanStatus (`not_scanned`, D-134) | Built 3.4 (D-131–D-135): never changed or deleted; read only via a 5-minute signed link after the D-133 check |
| ContentItem | Tenant-owned | assetId (composite FK to a `lesson_file` asset of the same tenant, one item per asset; trigger `content_items_lesson_file_only`), title (1–200), description (≤2000), language (BCP 47), durationMinutes (1–1440), status (`active`/`archived` + archivedAt/Reason/ById, CHECK), `version` | Built 3.9a (D-158): the Content library. Created with every lesson upload (titled from the file name; existing lesson files backfilled); edited with optimistic concurrency; archived, never deleted — stays on lessons that use it, never newly attached (attach check, under the tenant lock); audited (`content_item.created/updated/archived/restored`) |
| CompletionPolicy | Value object on CourseVersion | requiredLessons (all required / listed), requiredAssessmentId?, attendanceRequired (R3) | Frozen with the version (D-016) |

### Learning evidence (R2)

| Entity | Class | Key fields | Uniqueness / notes |
|---|---|---|---|
| Assignment | Tenant-owned | courseId, courseVersionPolicy (`current`), requirement (`mandatory`/`optional`), dueAt?, priority, reminderPolicy?, createdById, status (`active`/`cancelled`), idempotencyKey | `(tenant_id, idempotency_key)` unique |
| AssignmentTarget | Tenant-owned | assignmentId, targetType (`user`/`group`/`branch`/`tenant` — D-045), targetId | Validated against actor scope at creation |
| Enrollment | Tenant-owned, derived (learner's branches) | membershipId (learner), courseVersionId, source (`assignment`/`self`/`purchase`/`session`), sourceRefId, status (`not_started`/`in_progress`/`completed`/`cancelled`), dueAt?, enrolledAt, startedAt, completedAt, cancelledAt/Reason/ById | Partial unique: one non-cancelled enrollment per `(tenant_id, membership_id, course_version_id)`. Reuse policy (Proposed, D-045): a second source records an EnrollmentEvent `source_added` on the existing enrollment and the earliest due date applies. **Overdue is derived** (D-054) |
| EnrollmentEvent | Evidence | enrollmentId, type (`created`, `due_changed`, `cancelled`, `migrated`, `source_added`…), actor, payload (safe), occurredAt | Explains "why does this enrollment exist" |
| LessonProgress | Tenant-owned (latest state, upsert) | enrollmentId, lessonId, status, positionSeconds?, percentWatched?, acknowledgedAt?, completedAt | `(enrollment_id, lesson_id)` unique; completion never reverts |
| LearningEvent | Evidence | enrollmentId, type (`lesson_started`, `lesson_completed`, `assessment_submitted`, `course_completed`, `certificate_awarded`…), idempotencyKey, occurredAt | `(tenant_id, idempotency_key)` unique — duplicates are no-ops |
| QuestionBank, Question, QuestionOption | Tenant-owned | type (`single`/`multiple`/`true_false`), stem, points, options with `isCorrect` | Editable; snapshotted into AssessmentVersion |
| Assessment | Tenant-owned | title, ownerId, status | — |
| AssessmentVersion | Tenant-owned | assessmentId, versionNumber, questions snapshot, passMark, attemptLimit, timeLimitSeconds?, answerKeyVisibility (D-023), frozenAt | Frozen at first attempt; edits create a new version |
| Attempt | Evidence (state machine, then immutable) | enrollmentId, assessmentVersionId, attemptNumber, status, startedAt, deadlineAt?, submittedAt, scorePoints, scorePercent (NUMERIC(4,1), D-042), passed, timedOut (D-055) | `(enrollment_id, assessment_version_id, attempt_number)` unique; partial unique on `(enrollment_id, assessment_version_id) WHERE status = 'in_progress'` (one open attempt); limit (D-073: none after a pass) enforced in one transaction with a row lock on the enrollment + `Idempotency-Key`; an open attempt past `deadlineAt` is graded on next read (D-055) |
| Answer | Evidence | attemptId, questionId, selectedOptionIds | One per (attempt, question); `savedAt`; writes only while the attempt is `in_progress` and before `deadlineAt` (+ D-055 grace), else 409 `ATTEMPT_CLOSED`; question/option ids validated against the version (`answerIssues`) |
| CertificateTemplate (+ version) | Tenant-owned | name, layout, placeholders, versionNumber, publishedAt | Award references the template version |
| CertificateAward | Evidence | enrollmentId, membershipId, courseVersionId, completionEventId, templateVersionId, cycle, issuedAt, expiresAt?, verificationId (opaque, random), artifactKey, artifactSha256, snapshot JSON, status (`valid`/`revoked`/`superseded`), revokedAt/Reason/ById, supersededById | `(tenant_id, enrollment_id, cycle)` unique; `verification_id` unique globally (80 CSPRNG bits, D-075); `supersededById` → same tenant **and same user** (composite FK + check); **Expired** is derived from `expiresAt`; revocation reason never public (D-017) |

### Operations (R3) and commerce/analytics (R4)

| Entity | Class | Key fields | Uniqueness / notes |
|---|---|---|---|
| TrainingRequirement | Tenant-owned | courseId, versionPolicy, dueRule, dueSoonDays, validityDays?, effectiveFrom/To, policyVersion | D-018 |
| RequirementApplicability | Tenant-owned | requirementId, type (`tenant`/`branch`/`group`/`department`/`job_role`), targetId | — |
| ComplianceEvidence | Evidence | requirementId, membershipId, enrollmentId/certificateAwardId, policyVersion, satisfiedAt, validUntil | Status (Compliant, Due Soon, Overdue, Not Started, Not Applicable) is **computed**, not stored |
| Survey, SurveyVersion, SurveyQuestion | Tenant-owned | audience, window, anonymity (`anonymous`/`identified`, D-020), multipleResponses, attachment | Version frozen at first response |
| SurveyResponse, SurveyAnswer | Evidence | anonymous mode: **no** membershipId, coarse `submittedOn` date only; eligibility tracked in a separate `SurveyParticipation` (who responded, not what) | `SurveyParticipation (survey_version_id, membership_id)` unique unless multiple responses allowed |
| Venue | Tenant-owned, direct | branchId, name, capacity | — |
| ClassSession | Tenant-owned, direct | courseVersionId, branchId?, venueId? / meetingUrl, startAt, endAt, timezone, capacity, registrationOpensAt/ClosesAt, status | CHECK `end_at > start_at`, `capacity >= 0` |
| SessionInstructor | Tenant-owned | classSessionId, membershipId | Instructor scope source |
| SessionRegistration | Tenant-owned | classSessionId, membershipId, status (`registered`/`cancelled`/`waitlisted` if D-019) | One active per (session, member); capacity enforced under lock |
| AttendanceRecord | Evidence | classSessionId, membershipId, status (Present/Absent/Late/Excused), recordedById, recordedAt, supersedesId? | Edits are new rows |
| Offer, Price | Tenant-owned | courseId, amountMinor (BIGINT), currency CHAR(3), taxDisplay (D-029), activeFrom/To | CHECK `amount_minor >= 0` |
| Order, OrderLine | Tenant-owned | membershipId, status, totals (minor units), currency, idempotencyKey | `(tenant_id, idempotency_key)` unique |
| PaymentAttempt, Refund | Evidence | orderId, provider, providerRef, amountMinor, currency, status | — |
| ProviderEvent | Global (tenantId resolved after verification) | provider, eventId, receivedAt, verifiedAt, processedAt, payloadDigest | `(provider, event_id)` unique; raw payload not stored |
| Entitlement | Tenant-owned | orderLineId, membershipId, courseId, grantedAt, revokedAt (D-008) | Creates Enrollment(source=`purchase`) |
| MetricDefinition, SavedReport, ReportRun, ReportExport | Tenant-owned | definition (governed dimensions/metrics/filters), ownerId, scope snapshot, status, fileKey | Export records requester, scope, filters |
| Job (outbox) | Global with optional tenantId | type, businessKey, payload (no secrets), status (`queued`/`running`/`succeeded`/`failed`/`retrying`), attempts, runAfter, lastError (sanitised) | `(type, business_key)` unique |
| Notification, NotificationDelivery | Tenant-owned | membershipId, type, channel, status, attempts | Delivery idempotent per (notification, channel) |

## 3. Lifecycle state tables

### Course and CourseVersion

| Entity | From | Action (endpoint) | To | Guard |
|---|---|---|---|---|
| CourseVersion | — | create course (`POST /courses`, 3.3) / edit published (3.6) | `draft` | Only one draft per course |
| CourseVersion | `draft` | save basics (`PATCH /courses/:id/draft`, 3.3) | `draft` | Names the version read (stale → 409); category/tags of this tenant, active unless already on the draft |
| CourseVersion | `draft` | submit for review (only if D-022) | `in_review` | Reviewer permission to approve |
| CourseVersion | `draft` (or `in_review`) | publish | `published` | Metadata valid, ≥1 valid lesson, visibility + completion policy set; assigns next `versionNumber`; sets course `currentPublishedVersionId` |
| CourseVersion | `draft` | discard | (deleted) | Allowed only for never-published drafts (not evidence) |
| CourseVersion | `published` | — | — | **Immutable**; no endpoint may change it |
| Course | `active` | archive | `archived` | Blocks new enrollments; existing evidence untouched |
| Course | `archived` | restore | `active` | Audited |

Display status for a course: Draft (no published version) · Published · Archived (UI status vocabulary).

### Enrollment

| From | Event | To | Notes |
|---|---|---|---|
| — | assignment fan-out / self / purchase / session | `not_started` | Idempotent on the partial unique key |
| `not_started` | first lesson started | `in_progress` | |
| `not_started`, `in_progress` | completion policy satisfied | `completed` | Recorded once (LearningEvent idempotency) |
| `not_started`, `in_progress` | cancel (with reason) | `cancelled` | Progress actions then rejected; evidence kept |
| `completed` | — | — | Terminal; renewal creates a new enrollment cycle (R3) |
| any | migrate version (D-011, explicit + audited) | same status on new version | Old enrollment marked `cancelled` with reason `migrated`, new one linked |

Derived display: **Overdue** = `dueAt` passed (tenant timezone) and status ∉ {completed, cancelled} (D-054).

### Attempt

| From | Event | To |
|---|---|---|
| — | start (`POST /assessments/{id}/attempts`) — limit check under lock | `in_progress` |
| `in_progress` | submit, or deadline passed per D-055 | `submitted` |
| `submitted` | server scoring (same transaction for objective questions) | `passed` or `failed` |

### CertificateAward

| From | Event | To |
|---|---|---|
| — | award job (idempotent per enrollment + cycle) | `valid` |
| `valid` | revoke (reason, actor) | `revoked` |
| `valid` | reissue (explicit, audited) | `superseded` (new award `valid`) |

Derived: **Expired** when `expiresAt` < now. Verification shows Valid · Expired · Revoked · Superseded.

### Invitation

| From | Event | To |
|---|---|---|
| — | create | `pending` |
| `pending` | accept (the link's token, not expired, tenant active, branch active, inviter still holds the granting authority, D-115 re-checked) | `accepted` (membership, branch, primary branch and role created in the same transaction; token hash cleared) |
| `pending` | cancel (reason, audited) | `revoked` (shown as Cancelled) |
| `pending` | new invitation to the same address after expiry | `revoked`, reason "Replaced by a new invitation" |
| `pending` | resend | `pending` — same row: token hash cleared at once (old link dead), `send_count` + 1, expiry restarted; the job for this send mints the new link (built 3.1) |
| `pending` | expiry passes | `expired` — derived on read (`expires_at ≤ now`), not stored; an expired invitation can still be resent or cancelled |

Built in Slice 3.1 (D-050, D-115, D-116). `accepted` and `revoked` are final (database trigger).

### Group and GroupMember (built 3.2)

| From | Event | To |
|---|---|---|
| — | create (scope: whole tenant or one branch, fixed) | group `active` |
| `active` | archive (reason, audited) | `archived` — members and history kept; no new members |
| `archived` | reactivate (reason; the name must be free among active groups) | `active` |
| — | add member (active member; for a branch group, of that branch) | spell current (`removed_at` null) |
| current | remove (reason, audited) · member leaves the branch (reason "Left the branch", D-120) | removed — final; re-adding starts a new spell |

A deactivated member's current spells stay (listed as Deactivated; they grant nothing).

### ClassSession and SessionRegistration (R3)

| Entity | From | Event | To |
|---|---|---|---|
| ClassSession | — | create | `scheduled` |
| ClassSession | `scheduled` | end time passes + attendance recorded | `completed` |
| ClassSession | `scheduled` | cancel (reason) | `cancelled` |
| ClassSession | `cancelled` | reopen (explicit, audited) | `scheduled` |
| SessionRegistration | — | register (capacity under lock) | `registered` (or `waitlisted` if D-019) |
| SessionRegistration | `registered` | cancel within policy | `cancelled` |

### Order (R4)

| From | Event | To |
|---|---|---|
| — | create (server-priced, idempotency key) | `pending` |
| `pending` | verified provider event: paid | `paid` (Entitlement granted) |
| `pending` | verified provider event: failed / user cancel | `failed` / `cancelled` |
| `paid` | verified refund event | `refunded` / `partially_refunded` (D-008 access policy) |

### Tenant, Branch, Membership

Tenant: `active` ⇄ `suspended` (reason, audited) → `archived`. Branch: `active` ⇄ `inactive`. Membership:
`active` ⇄ `deactivated` (built). There is no `invited` membership state: an invitation is its own row, and the membership is created only when it is accepted (3.1). Suspension and deactivation revoke sessions on the next request (D-049);
deactivating a membership ends the member's sessions in that tenant at once and keeps its role assignments, which
grant nothing until reactivation (D-102). JobRole: `active` ⇄ `inactive` (an inactive role stays on members but
cannot be newly chosen).

## 4. Idempotency keys

| Operation | Key |
|---|---|
| Assignment create | `Idempotency-Key` header → `Assignment.idempotencyKey` |
| Assignment fan-out | Enrollment partial unique `(tenant, membership, course_version)` where not cancelled |
| Progress events | client-generated event id → `LearningEvent.idempotencyKey` |
| Course completion | LearningEvent `course_completed:{enrollmentId}` |
| Certificate award | `(tenant, enrollment, cycle)` unique + job business key |
| Order create | `Idempotency-Key` header → `Order.idempotencyKey` |
| Webhooks | `ProviderEvent (provider, event_id)` |
| Jobs | `Job (type, business_key)` |
| Invitation email | job business key `invitation:{id}:{sendCount}`; a job whose send was superseded by a resend mints nothing |
| Group add member | partial unique "one current spell per group + member"; already-current members are skipped (a retry adds nothing) |
| Invitation accept | conditional claim `UPDATE … WHERE status = 'pending' AND token_hash = …` in the joining transaction: one acceptance per link |
| Notifications | `NotificationDelivery (notification, channel)` |

## 5. Immutability rules

- `CourseVersion` (status `published`), its Modules, Lessons and CompletionPolicy.
- `AssessmentVersion` once `frozenAt` is set (first attempt).
- `CertificateTemplate` versions once used by an award; `CertificateAward` snapshot, artifact and hash.
- `SurveyVersion` after the first response.
- Evidence tables (insert-only): AuditEvent, EnrollmentEvent, LearningEvent, Attempt (after submit), Answer (after
  submit), CertificateAward (status changes only via revoke/supersede columns), AttendanceRecord, SurveyResponse,
  SurveyAnswer, ComplianceEvidence, PaymentAttempt, Refund, ProviderEvent.
- Legacy anti-patterns are not carried forward: no `custom0..4`, no generic `access` JSON, no plaintext credentials.

## 6. ER diagram — R1 + R2 entities

```mermaid
erDiagram
  TENANT ||--|| TENANT_SETTING : configures
  TENANT ||--o{ BRANCH : contains
  TENANT ||--o{ DEPARTMENT : contains
  TENANT ||--o{ JOB_ROLE : defines
  USER ||--o{ AUTH_SESSION : has
  USER ||--o{ MEMBERSHIP : has
  TENANT ||--o{ MEMBERSHIP : grants
  MEMBERSHIP ||--o{ BRANCH_MEMBERSHIP : "works at"
  BRANCH ||--o{ BRANCH_MEMBERSHIP : includes
  MEMBERSHIP ||--o{ ROLE_ASSIGNMENT : holds
  ROLE ||--o{ ROLE_ASSIGNMENT : "assigned as"
  TENANT ||--o{ INVITATION : issues
  TENANT ||--o{ AUDIT_EVENT : records
  TENANT ||--o{ GROUP : owns
  GROUP ||--o{ GROUP_MEMBER : contains
  MEMBERSHIP ||--o{ GROUP_MEMBER : joins
  TENANT ||--o{ COURSE : owns
  CATEGORY ||--o{ COURSE : classifies
  COURSE ||--o{ COURSE_VERSION : versions
  COURSE_VERSION ||--o{ MODULE : contains
  MODULE ||--o{ LESSON : contains
  LESSON }o--o| ASSET : uses
  LESSON }o--o| ASSESSMENT : embeds
  ASSESSMENT ||--o{ ASSESSMENT_VERSION : versions
  COURSE ||--o{ ASSIGNMENT : "assigned by"
  ASSIGNMENT ||--o{ ASSIGNMENT_TARGET : targets
  ASSIGNMENT ||--o{ ENROLLMENT : produces
  MEMBERSHIP ||--o{ ENROLLMENT : learner
  COURSE_VERSION ||--o{ ENROLLMENT : "pinned to"
  ENROLLMENT ||--o{ ENROLLMENT_EVENT : explains
  ENROLLMENT ||--o{ LESSON_PROGRESS : tracks
  ENROLLMENT ||--o{ LEARNING_EVENT : records
  ENROLLMENT ||--o{ ATTEMPT : "assessed by"
  ASSESSMENT_VERSION ||--o{ ATTEMPT : "taken as"
  ATTEMPT ||--o{ ANSWER : contains
  ENROLLMENT ||--o{ CERTIFICATE_AWARD : earns
  CERTIFICATE_TEMPLATE ||--o{ CERTIFICATE_AWARD : renders
```

## 7. Open points this model depends on

D-026 (branch derivation for learners) · D-045 (cohort targets) · D-046 (self-enrollment) · D-047/D-048 (profile
fields) · D-053 (fixed roles) · D-054 (derived overdue) · D-055 (time-limit expiry) · D-011 (version migration) ·
D-016/D-041 (completion rules) · D-022 (review state).
