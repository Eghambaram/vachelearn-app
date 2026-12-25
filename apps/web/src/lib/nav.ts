import type { Workspace } from '@/lib/api/session-types';
import { getMessages } from '@/lib/i18n';

// English only for now (D-028); becomes per-request when a second language is added.
const t = getMessages();

/*
 * Workspace navigation (UI spec §Screen inventory). Each item names the permission key that lets a role see it
 * (docs/ROLE_PERMISSION_MATRIX.md) — hiding an item is never authorization; the API re-checks every request.
 * Items for screens not built yet open a "Planned for slice N" page (D-061); `slice` says which slice builds the
 * screen (demo screens in 1.5, real ones later). Feature-flagged screens (classroom, surveys, commerce — D-031) and
 * undecided ones (D-027 usage) are `demoOnly`: shown only while demo content is on, for the UI-first demo pass
 * (D-150), until their flag or decision exists. D-043 candidates stay out.
 */

/** Icon names resolved to lucide components on the client (components cannot cross the server/client boundary). */
export type NavIcon =
  | 'dashboard'
  | 'building'
  | 'users'
  | 'shield'
  | 'history'
  | 'settings'
  | 'branch'
  | 'group'
  | 'mail'
  | 'book'
  | 'assign'
  | 'progress'
  | 'quiz'
  | 'certificate'
  | 'compliance'
  | 'report'
  | 'chart'
  | 'download'
  | 'calendar'
  | 'catalog'
  | 'survey'
  | 'cart'
  | 'gauge'
  | 'folder'
  | 'route'
  | 'idcard'
  | 'sliders';

export type NavItem = {
  id: string;
  label: string;
  href: string;
  icon: NavIcon;
  permission: string;
  /** The slice that builds this screen, e.g. "1.5" (demo) or "2.2". */
  slice: string;
  /** Other path prefixes that belong to this item (e.g. the player belongs to "My learning"). */
  matches?: readonly string[];
  /** Shown only in demo sessions and demo-content tenants (D-150): a flagged or undecided feature's demo screen. */
  demoOnly?: true;
};

export const NAV: Record<Workspace, readonly NavItem[]> = {
  platform: [
    {
      id: 'dashboard',
      label: t.nav.dashboard,
      href: '/platform',
      icon: 'dashboard',
      permission: 'analytics.read',
      slice: '1.5',
    },
    {
      id: 'tenants',
      label: t.nav.tenants,
      href: '/platform/tenants',
      icon: 'building',
      permission: 'tenant.read',
      slice: '2.2',
    },
    {
      id: 'support',
      label: t.nav.platformSupport,
      href: '/platform/support',
      icon: 'shield',
      permission: 'platform.support_access.start',
      slice: '2.4',
    },
    {
      id: 'platform-users',
      label: t.nav.platformUsers,
      href: '/platform/users',
      icon: 'shield',
      permission: 'platform_user.manage',
      slice: '2.4',
    },
    {
      id: 'audit',
      label: t.nav.platformAudit,
      href: '/platform/audit',
      icon: 'history',
      permission: 'platform.audit.read',
      slice: '2.2',
    },
    {
      id: 'settings',
      label: t.nav.platformSettings,
      href: '/platform/settings',
      icon: 'settings',
      permission: 'platform.settings.read',
      slice: '7.4',
    },
    {
      id: 'usage',
      label: t.nav.usage,
      href: '/platform/usage',
      icon: 'gauge',
      permission: 'analytics.read',
      slice: '6.6',
      demoOnly: true,
    },
  ],
  admin: [
    {
      id: 'dashboard',
      label: t.nav.dashboard,
      href: '/admin',
      icon: 'dashboard',
      permission: 'report.read',
      slice: '1.5',
    },
    {
      id: 'branches',
      label: t.nav.branches,
      href: '/admin/branches',
      icon: 'branch',
      permission: 'branch.read',
      slice: '2.5',
    },
    {
      id: 'users',
      label: t.nav.users,
      href: '/admin/users',
      icon: 'users',
      permission: 'user.read',
      slice: '2.5',
    },
    {
      id: 'directory',
      label: t.nav.peopleDirectory,
      href: '/admin/people',
      icon: 'idcard',
      // Admins who manage people (TA, BA); the real screens would check user.update per action.
      permission: 'role.assign',
      // Client People module PSD (D-156 Needs decision): demo screens next to the live People list.
      slice: '3.9',
      demoOnly: true,
    },
    {
      id: 'people-setup',
      label: t.nav.peopleSetup,
      href: '/admin/people-setup',
      icon: 'sliders',
      permission: 'reference_data.manage',
      slice: '3.9',
      demoOnly: true,
    },
    {
      id: 'groups',
      label: t.nav.groups,
      href: '/admin/groups',
      icon: 'group',
      permission: 'group.read',
      slice: '3.2',
    },
    {
      id: 'roles',
      label: t.nav.roles,
      href: '/admin/roles',
      icon: 'shield',
      permission: 'role.assign',
      slice: '2.4',
    },
    {
      id: 'invitations',
      label: t.nav.invitations,
      href: '/admin/invitations',
      icon: 'mail',
      permission: 'invitation.read',
      slice: '3.1',
    },
    {
      id: 'courses',
      label: t.nav.courses,
      href: '/admin/courses',
      icon: 'book',
      permission: 'course.read',
      slice: '1.5',
    },
    {
      id: 'library',
      label: t.nav.contentLibrary,
      href: '/admin/library',
      icon: 'folder',
      permission: 'content.read',
      slice: '3.9',
    },
    {
      id: 'curricula',
      label: t.nav.curricula,
      href: '/admin/curricula',
      icon: 'route',
      permission: 'assignment.create',
      // Not planned yet (D-155 Needs decision); placeholder slice next to assignments.
      slice: '4.9',
      demoOnly: true,
    },
    {
      id: 'assignments',
      label: t.nav.assignments,
      href: '/admin/assignments',
      icon: 'assign',
      permission: 'assignment.create',
      slice: '4.1',
    },
    {
      id: 'progress',
      label: t.nav.progress,
      href: '/admin/progress',
      icon: 'progress',
      permission: 'enrollment.read',
      slice: '4.7',
    },
    {
      id: 'assessments',
      label: t.nav.assessments,
      href: '/admin/assessments',
      icon: 'quiz',
      permission: 'assessment.manage',
      slice: '4.4',
    },
    {
      id: 'certificates',
      label: t.nav.certificates,
      href: '/admin/certificates',
      icon: 'certificate',
      permission: 'certificate.read',
      slice: '4.6',
    },
    {
      id: 'compliance',
      label: t.nav.compliance,
      href: '/admin/compliance',
      icon: 'compliance',
      permission: 'compliance.read',
      slice: '5.1',
    },
    {
      id: 'classroom',
      label: t.nav.classroom,
      href: '/admin/classroom',
      icon: 'calendar',
      permission: 'class_session.manage',
      slice: '5.5',
      demoOnly: true,
    },
    {
      id: 'surveys',
      label: t.nav.surveys,
      href: '/admin/surveys',
      icon: 'survey',
      permission: 'survey.results.read',
      slice: '5.4',
      demoOnly: true,
    },
    {
      id: 'commerce',
      label: t.nav.commerce,
      href: '/admin/commerce',
      icon: 'cart',
      permission: 'order.read',
      slice: '6.1',
      demoOnly: true,
    },
    {
      id: 'reports',
      label: t.nav.reports,
      href: '/admin/reports',
      icon: 'report',
      permission: 'report.read',
      slice: '1.5',
    },
    {
      id: 'analytics',
      label: t.nav.analytics,
      href: '/admin/analytics',
      icon: 'chart',
      permission: 'analytics.read',
      slice: '6.4',
    },
    {
      id: 'exports',
      label: t.nav.exports,
      href: '/admin/exports',
      icon: 'download',
      permission: 'report.export',
      slice: '5.3',
    },
    {
      id: 'audit',
      label: t.nav.audit,
      href: '/admin/audit',
      icon: 'history',
      permission: 'audit.read',
      slice: '2.6',
    },
    {
      id: 'settings',
      label: t.nav.settings,
      href: '/admin/settings',
      icon: 'settings',
      permission: 'tenant_settings.read',
      slice: '2.5',
    },
  ],
  instructor: [
    {
      id: 'dashboard',
      label: t.nav.dashboard,
      href: '/instructor',
      icon: 'dashboard',
      permission: 'class_session.manage',
      slice: '5.5',
    },
    {
      id: 'sessions',
      label: t.nav.sessions,
      href: '/instructor/sessions',
      icon: 'calendar',
      permission: 'attendance.record',
      slice: '5.5',
    },
    {
      id: 'courses',
      label: t.nav.courses,
      href: '/instructor/courses',
      icon: 'book',
      permission: 'course.read',
      slice: '5.5',
    },
    {
      id: 'results',
      label: t.nav.results,
      href: '/instructor/results',
      icon: 'quiz',
      permission: 'attempt.review',
      slice: '4.4',
    },
  ],
  learn: [
    {
      id: 'dashboard',
      label: t.nav.dashboard,
      href: '/learn',
      icon: 'dashboard',
      permission: 'enrollment.read',
      slice: '1.5',
    },
    {
      id: 'my-learning',
      label: t.nav.myLearning,
      href: '/learn/my-learning',
      matches: ['/learn/courses', '/learn/attempts'],
      icon: 'progress',
      permission: 'enrollment.read',
      slice: '4.2',
    },
    {
      id: 'curricula',
      label: t.nav.myCurricula,
      href: '/learn/curricula',
      icon: 'route',
      permission: 'enrollment.read',
      // Not planned yet (D-155 Needs decision).
      slice: '4.9',
      demoOnly: true,
    },
    {
      id: 'catalog',
      label: t.nav.catalog,
      href: '/learn/catalog',
      icon: 'catalog',
      permission: 'catalog.browse',
      slice: '3.7',
    },
    {
      id: 'certificates',
      label: t.nav.myCertificates,
      href: '/learn/certificates',
      icon: 'certificate',
      permission: 'certificate.read',
      slice: '1.5',
    },
    {
      id: 'documents',
      label: t.nav.myDocuments,
      href: '/learn/documents',
      icon: 'folder',
      permission: 'enrollment.read',
      // Not planned yet (D-153 Needs decision); placeholder slice in Phase 6 with the other learner extras.
      slice: '6.7',
      demoOnly: true,
    },
    {
      id: 'sessions',
      label: t.nav.classroom,
      href: '/learn/sessions',
      icon: 'calendar',
      permission: 'class_session.register',
      slice: '5.5',
      demoOnly: true,
    },
    {
      id: 'surveys',
      label: t.nav.surveys,
      href: '/learn/surveys',
      icon: 'survey',
      permission: 'survey.respond',
      slice: '5.4',
      demoOnly: true,
    },
    {
      id: 'orders',
      label: t.nav.myOrders,
      href: '/learn/orders',
      icon: 'cart',
      permission: 'order.read',
      slice: '6.3',
      demoOnly: true,
    },
  ],
};

/**
 * Sidebar sections (D-150 demo pass: expandable groups). Each lists consecutive item ids, so the links keep their
 * definition order; a null label is shown without a header (e.g. the Dashboard on its own).
 */
const GROUPS: Record<
  Workspace,
  readonly { id: string; label: string | null; ids: readonly string[] }[]
> = {
  platform: [
    { id: 'overview', label: null, ids: ['dashboard'] },
    {
      id: 'organisations',
      label: t.navGroups.organisations,
      ids: ['tenants', 'support', 'platform-users', 'audit'],
    },
    { id: 'system', label: t.navGroups.system, ids: ['settings', 'usage'] },
  ],
  admin: [
    { id: 'overview', label: null, ids: ['dashboard'] },
    {
      id: 'people',
      label: t.navGroups.people,
      ids: ['branches', 'users', 'directory', 'people-setup', 'groups', 'roles', 'invitations'],
    },
    {
      id: 'learning',
      label: t.navGroups.learning,
      ids: [
        'courses',
        'library',
        'curricula',
        'assignments',
        'progress',
        'assessments',
        'certificates',
      ],
    },
    {
      id: 'operations',
      label: t.navGroups.operations,
      ids: ['compliance', 'classroom', 'surveys', 'commerce'],
    },
    { id: 'insights', label: t.navGroups.insights, ids: ['reports', 'analytics', 'exports'] },
    { id: 'administration', label: t.navGroups.administration, ids: ['audit', 'settings'] },
  ],
  instructor: [
    { id: 'overview', label: null, ids: ['dashboard'] },
    { id: 'teaching', label: t.navGroups.teaching, ids: ['sessions', 'courses', 'results'] },
  ],
  learn: [
    { id: 'overview', label: null, ids: ['dashboard'] },
    {
      id: 'learning',
      label: t.navGroups.myLearning,
      ids: ['my-learning', 'curricula', 'catalog', 'certificates', 'documents'],
    },
    { id: 'activities', label: t.navGroups.activities, ids: ['sessions', 'surveys', 'orders'] },
  ],
};

export type NavGroup = { id: string; label: string | null; items: NavItem[] };

/** The visible items in their sidebar sections; empty sections are dropped, unlisted items go last. */
export function groupNav(workspace: Workspace, items: readonly NavItem[]): NavGroup[] {
  const listed = new Set(GROUPS[workspace].flatMap((g) => g.ids));
  const groups = GROUPS[workspace].map((g) => ({
    id: g.id,
    label: g.label,
    items: items.filter((item) => g.ids.includes(item.id)),
  }));
  const rest = items.filter((item) => !listed.has(item.id));
  if (rest.length) groups.push({ id: 'more', label: null, items: rest });
  return groups.filter((g) => g.items.length > 0);
}

/** The items a session may see in a workspace, in definition order. */
export function navFor(
  workspace: Workspace,
  permissions: readonly string[],
  { demoContent = false }: { demoContent?: boolean } = {},
): NavItem[] {
  const granted = new Set(permissions);
  return NAV[workspace].filter(
    (item) => granted.has(item.permission) && (demoContent || !item.demoOnly),
  );
}

/** The nav item whose page this exact path is (placeholder pages exist only for these). */
export function findNavItem(workspace: Workspace, pathname: string): NavItem | undefined {
  return NAV[workspace].find((item) => item.href === pathname);
}

/** The item to mark current: the longest href that equals the path or is a parent segment of it. */
export function activeNavId(items: readonly NavItem[], pathname: string): string | undefined {
  const under = (prefix: string) => pathname === prefix || pathname.startsWith(`${prefix}/`);
  const score = (item: NavItem) =>
    Math.max(...[item.href, ...(item.matches ?? [])].map((p) => (under(p) ? p.length : -1)));
  return items.filter((item) => score(item) >= 0).sort((a, b) => score(b) - score(a))[0]?.id;
}
