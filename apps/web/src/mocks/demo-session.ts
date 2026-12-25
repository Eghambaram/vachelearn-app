import type { RoleKey, SessionView, TenantMembership } from '@/lib/api/session-types';

/*
 * Phase 1 demo fixtures only (web rules: mocks/ is unused once the real endpoint exists). Names are fictional and
 * labelled as examples. Nothing here is used for authorization: Phase 2 replaces it with the API's session.
 */

export const DEMO_TENANTS: readonly TenantMembership[] = [
  { tenantId: 'demo-tenant-1', tenantName: 'Example Manufacturing (Demo)' },
  { tenantId: 'demo-tenant-2', tenantName: 'Example Logistics (Demo)' },
];

export const DEFAULT_DEMO_ROLE: RoleKey = 'tenant_admin';

/** Branches of every demo tenant (ids are per tenant in the fixtures). */
export const DEMO_BRANCHES = [
  { key: 'a1', name: 'Example Branch A1' },
  { key: 'a2', name: 'Example Branch A2' },
  { key: 'hq', name: 'Example Head Office' },
] as const;

export function demoBranchId(tenantId: string, key: string) {
  return `${tenantId}-branch-${key}`;
}

/**
 * Permission keys per role, copied from docs/ROLE_PERMISSION_MATRIX.md for the keys the demo screens use. The matrix is
 * the source of truth; Phase 2.4 implements it in the API and this table is deleted.
 */
export const DEMO_ROLE_PERMISSIONS: Record<RoleKey, readonly string[]> = {
  platform_super_admin: [
    'analytics.read',
    'tenant.read',
    'platform_user.manage',
    'platform.audit.read',
    'platform.settings.read',
  ],
  tenant_admin: [
    'course.create',
    'course.update',
    'course.publish',
    'course.archive',
    'report.read',
    'branch.read',
    'user.read',
    'group.read',
    'role.assign',
    'invitation.read',
    'course.read',
    'assignment.create',
    'enrollment.read',
    'assessment.manage',
    'certificate.read',
    'compliance.read',
    'report.export',
    'analytics.read',
    'audit.read',
    'tenant_settings.read',
    // People setup demo (D-156): the Tenant Admin's real grant in role-grants.ts.
    'reference_data.manage',
    // Content library (D-158): the Tenant Admin's real grants in role-grants.ts.
    'content.read',
    'content.manage',
    // Flagged features (D-031), for the UI-first demo screens (D-150); grants as in role-grants.ts.
    'class_session.manage',
    'attendance.record',
    'survey.manage',
    'survey.results.read',
    'offer.manage',
    'order.read',
    'order.refund',
    'notification_template.manage',
  ],
  branch_admin: [
    'report.read',
    'branch.read',
    'user.read',
    'group.read',
    'role.assign',
    'invitation.read',
    'course.read',
    'assignment.create',
    'enrollment.read',
    'certificate.read',
    'compliance.read',
    'report.export',
    'analytics.read',
    'audit.read',
    'tenant_settings.read',
    'class_session.manage',
    'attendance.record',
  ],
  learning_manager: [
    'report.read',
    'branch.read',
    'user.read',
    'group.read',
    'course.read',
    'assignment.create',
    'enrollment.read',
    'certificate.read',
    'compliance.read',
    'report.export',
    'analytics.read',
    'tenant_settings.read',
    'class_session.manage',
    'survey.results.read',
  ],
  compliance_viewer: [
    'report.read',
    'branch.read',
    'user.read',
    'group.read',
    'course.read',
    'enrollment.read',
    'certificate.read',
    'compliance.read',
    'report.export',
    'analytics.read',
    'audit.read',
    'tenant_settings.read',
    'survey.results.read',
  ],
  instructor: [
    'user.read',
    'course.read',
    'catalog.browse',
    'enrollment.read',
    'attempt.review',
    'certificate.read',
    'report.read',
    'class_session.manage',
    'attendance.record',
  ],
  learner: [
    'catalog.browse',
    'enrollment.self_enroll',
    'enrollment.read',
    'attempt.take',
    'attempt.review',
    'certificate.read',
    'compliance.read',
    'class_session.register',
    'survey.respond',
    'order.read',
  ],
};

const SCOPE_LABEL: Record<RoleKey, string> = {
  platform_super_admin: 'Platform',
  tenant_admin: 'Whole organisation',
  branch_admin: 'Example Branch A1',
  learning_manager: 'Whole organisation',
  compliance_viewer: 'Whole organisation',
  instructor: 'Assigned sessions',
  learner: 'Own learning',
};

/** The fixtures' learner: whose enrolments, attempts and certificates the sample data holds. */
export const DEMO_USER_ID = 'demo-user';

/**
 * The seeded demo tenants (`pnpm --filter api db:seed`) that may show sample data while demo content is on (D-110).
 * Any other tenant keeps "Not available yet" (D-097), so a real organisation never sees sample records under its
 * members' names, even with the flag on by mistake (exit-gate security review).
 */
export const DEMO_CONTENT_TENANT_SLUGS: readonly string[] = [
  'demo-manufacturing',
  'demo-logistics',
];

/**
 * Seeded demo tenants that use the real course screens and Content library while demo content is on (D-158, 3.9c, owner
 * choice 2026-12-24): their other screens keep the sample data.
 */
export const REAL_COURSES_DEMO_TENANT_SLUGS: readonly string[] = ['demo-logistics'];

/** The demo tenant whose sample data a seeded demo tenant shows while demo content is on (D-110). */
export function demoTenantForSlug(slug: string | null): string {
  return slug === 'demo-logistics' ? DEMO_TENANTS[1]!.tenantId : DEMO_TENANTS[0]!.tenantId;
}

export function buildDemoSession(role: RoleKey, tenantId: string | null): SessionView {
  const platform = role === 'platform_super_admin';
  const memberships = platform ? [] : DEMO_TENANTS;
  const activeTenantId = platform
    ? null
    : (memberships.find((m) => m.tenantId === tenantId) ?? memberships[0]!).tenantId;
  return {
    user: { id: DEMO_USER_ID, displayName: 'Demo User', email: 'demo.user@example.invalid' },
    role,
    scopeLabel: SCOPE_LABEL[role],
    // The demo Branch Admin manages Branch A1 only; other tenant roles are tenant-wide.
    branchScope:
      role === 'branch_admin' && activeTenantId
        ? [{ id: demoBranchId(activeTenantId, 'a1'), name: DEMO_BRANCHES[0].name }]
        : null,
    memberships,
    activeTenantId,
    activeTenantSlug: null,
    permissions: DEMO_ROLE_PERMISSIONS[role],
    demo: true,
    demoContent: true,
    demoCourses: true,
    availableRoles: [role],
    support: null,
  };
}
