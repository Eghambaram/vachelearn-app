import type { DemoPageProps } from '@/features/demo-screens/demo-page';
import type { DemoRow } from '@/features/demo-screens/types';
import { PEOPLE, PLATFORM, at, day, pick } from './shared';

type Screen = Omit<DemoPageProps, 'navPath'>;

const TENANTS = [
  ['Demo Manufacturing Co', 'demo-manufacturing', 'active', 3, 214],
  ['Demo Logistics Ltd', 'demo-logistics', 'active', 2, 168],
  ['Sample Foods Pvt (Demo)', 'sample-foods', 'active', 4, 402],
  ['Example Energy (Demo)', 'example-energy', 'suspended', 2, 88],
  ['Placeholder Pharma (Demo)', 'placeholder-pharma', 'active', 1, 57],
  ['Old Works Ltd (Demo)', 'old-works', 'archived', 1, 0],
] as const;

export const tenantsScreen: Screen = {
  title: 'Tenants',
  description:
    'Every organisation on the platform. Suspending one blocks its members from signing in.',
  breadcrumbs: [PLATFORM, { label: 'Tenants' }],
  permissions: ['tenant.read'],
  spec: {
    actions: [
      {
        trigger: 'New tenant',
        title: 'Create a tenant',
        description:
          'Creates the organisation and its first branch, and invites its first Tenant Admin. Demo: nothing is saved.',
        fields: [
          { kind: 'text', id: 'name', label: 'Organisation name', required: true },
          {
            kind: 'text',
            id: 'slug',
            label: 'Web address name',
            placeholder: 'acme-industries',
            required: true,
            help: 'Used in the public catalog address. Lower-case letters, numbers and hyphens.',
          },
          {
            kind: 'select',
            id: 'zone',
            label: 'Time zone',
            required: true,
            options: ['Asia/Kolkata', 'America/Chicago', 'Europe/London'].map((v) => ({
              value: v,
              label: v,
            })),
          },
          { kind: 'text', id: 'branch', label: 'First branch name', required: true },
          { kind: 'text', id: 'admin', label: 'First Tenant Admin’s email', required: true },
        ],
        submit: 'Create tenant',
      },
    ],
    kpis: [
      { label: 'Active tenants', value: '4' },
      { label: 'Suspended', value: '1' },
      { label: 'Learners', value: '929' },
      { label: 'Created this quarter', value: '2' },
    ],
    sections: [
      {
        kind: 'table',
        table: {
          caption: 'Tenants',
          searchLabel: 'Search name or web address',
          columns: [
            { id: 'name', header: 'Tenant', sortable: true },
            { id: 'slug', header: 'Web address' },
            { id: 'branches', header: 'Branches', align: 'end' },
            { id: 'members', header: 'Members', align: 'end', sortable: true },
            { id: 'created', header: 'Created', sortable: true },
            { id: 'status', header: 'Status' },
          ],
          filters: [
            {
              id: 'status',
              label: 'Status',
              options: [
                { value: 'all', label: 'All statuses' },
                { value: 'active', label: 'Active' },
                { value: 'suspended', label: 'Suspended' },
                { value: 'archived', label: 'Archived' },
              ],
            },
          ],
          rows: TENANTS.map(([name, slug, status, branches, members], i): DemoRow => ({
            id: slug,
            label: name,
            search: `${name} ${slug}`,
            filterValues: { status },
            cells: {
              name: { link: { href: `/platform/tenants/${slug}`, label: name } },
              slug: { muted: `/t/${slug}` },
              branches,
              members,
              created: { date: day(-400 + i * 60) },
              status: { status: { entity: 'tenant', value: status } },
            },
            actions: [{ kind: 'link', label: 'Open', href: `/platform/tenants/${slug}` }],
          })),
          empty: { title: 'No tenants match' },
        },
      },
    ],
  },
};

export function tenantDetailScreen(slug: string): Screen {
  const t = TENANTS.find((x) => x[1] === slug) ?? TENANTS[0];
  const [name, , status, branches, members] = t;
  return {
    title: name,
    description: `/t/${t[1]} · ${branches} branches · ${members} members`,
    breadcrumbs: [PLATFORM, { label: 'Tenants', href: '/platform/tenants' }, { label: name }],
    permissions: ['tenant.read'],
    spec: {
      actions: [
        {
          trigger: status === 'suspended' ? 'Reactivate' : 'Suspend',
          title: status === 'suspended' ? `Reactivate ${name}?` : `Suspend ${name}?`,
          description:
            status === 'suspended'
              ? 'Members can sign in again. Demo: nothing is saved.'
              : 'Members are signed out and cannot sign in; public pages show that the organisation is unavailable. Nothing is deleted. Demo: nothing is saved.',
          fields: [
            {
              kind: 'textarea',
              id: 'reason',
              label: 'Reason (kept in the platform audit log)',
              required: true,
            },
          ],
          submit: status === 'suspended' ? 'Reactivate tenant' : 'Suspend tenant',
        },
        {
          trigger: 'Start support session',
          title: 'Start a support session?',
          description:
            'You see this tenant as its admins do, read-only, for up to 60 minutes. The tenant’s admins can see that you did and why. Demo: nothing is saved.',
          fields: [
            {
              kind: 'textarea',
              id: 'reason',
              label: 'Reason (ticket number or request)',
              required: true,
            },
          ],
          submit: 'Start support session',
        },
      ],
      sections: [
        {
          kind: 'facts',
          facts: [
            {
              title: 'Organisation',
              items: [
                { label: 'Status', value: { status: { entity: 'tenant', value: status } } },
                { label: 'Time zone', value: 'Asia/Kolkata' },
                { label: 'Created', value: { date: day(-400) } },
                { label: 'Tenant Admins', value: 'Asha Patel (Demo), Ravi Kumar (Demo)' },
                { label: 'Features', value: 'Classroom on · Surveys on · Commerce off' },
              ],
            },
            {
              title: 'Usage',
              items: [
                { label: 'Active learners (30 days)', value: '172' },
                { label: 'Published courses', value: '18' },
                { label: 'Storage used', value: '3.4 GB of 25 GB' },
                { label: 'Last admin sign-in', value: { dateTime: at(-1, 3) } },
              ],
            },
          ],
        },
        {
          kind: 'table',
          title: 'Recent platform actions on this tenant',
          table: {
            caption: 'Platform audit for this tenant',
            columns: [
              { id: 'when', header: 'When' },
              { id: 'who', header: 'Who' },
              { id: 'what', header: 'What' },
            ],
            rows: [
              ['Support session started — “Ticket 4471: report totals” (Demo)', -2],
              ['Feature changed: Surveys on', -12],
              ['Tenant created', -400],
            ].map(([what, ago], i) => ({
              id: `pa-${i}`,
              label: what as string,
              cells: {
                when: { dateTime: at(ago as number, 4) },
                who: 'Platform Admin (Demo)',
                what: what as string,
              },
            })),
            empty: { title: 'No platform actions' },
          },
        },
      ],
    },
  };
}

export const platformUsersScreen: Screen = {
  title: 'Platform users',
  description: 'VacheLearn staff with platform access, and their roles.',
  breadcrumbs: [PLATFORM, { label: 'Platform users' }],
  permissions: ['platform_user.manage'],
  spec: {
    actions: [
      {
        trigger: 'Invite staff member',
        title: 'Invite a platform user',
        fields: [
          { kind: 'text', id: 'email', label: 'Email', required: true },
          {
            kind: 'select',
            id: 'role',
            label: 'Role',
            required: true,
            options: [
              { value: 'psa', label: 'Platform Super Admin' },
              { value: 'support', label: 'Support (read-only sessions)' },
            ],
          },
        ],
        submit: 'Send invitation',
      },
    ],
    sections: [
      {
        kind: 'table',
        table: {
          caption: 'Platform users',
          columns: [
            { id: 'name', header: 'Name', sortable: true },
            { id: 'role', header: 'Role' },
            { id: 'mfa', header: 'Two-step sign-in' },
            { id: 'last', header: 'Last sign-in', sortable: true },
            { id: 'status', header: 'Status' },
          ],
          rows: PEOPLE.slice(10, 14).map((name, i) => ({
            id: `pu-${i}`,
            label: name,
            cells: {
              name,
              role: i === 0 ? 'Platform Super Admin' : 'Support',
              mfa: i === 3 ? 'Not set up' : 'On',
              last: { dateTime: at(-i * 3, 2) },
              status: { status: { entity: 'member', value: i === 3 ? 'deactivated' : 'active' } },
            },
            actions:
              i === 3
                ? []
                : [
                    {
                      kind: 'confirm',
                      label: 'Deactivate',
                      title: `Deactivate ${name}?`,
                      impact:
                        'They are signed out and lose platform access. Their past actions stay in the audit log.',
                      confirm: 'Deactivate',
                      destructive: true,
                    },
                  ],
          })),
          empty: { title: 'No platform users' },
        },
      },
    ],
  },
};

export const platformAuditScreen: Screen = {
  title: 'Platform audit log',
  description: 'Platform-level actions and support sessions. Append-only.',
  breadcrumbs: [PLATFORM, { label: 'Audit log' }],
  permissions: ['platform.audit.read'],
  spec: {
    sections: [
      {
        kind: 'table',
        table: {
          caption: 'Platform audit events',
          searchLabel: 'Search action, tenant or person',
          columns: [
            { id: 'when', header: 'When', sortable: true },
            { id: 'actor', header: 'Who' },
            { id: 'action', header: 'Action' },
            { id: 'tenant', header: 'Tenant' },
            { id: 'request', header: 'Request ID' },
          ],
          filters: [
            {
              id: 'action',
              label: 'Action',
              options: [
                { value: 'all', label: 'All actions' },
                ...[
                  'tenant.suspended',
                  'tenant.created',
                  'support_session.started',
                  'platform_user.invited',
                ].map((v) => ({ value: v, label: v })),
              ],
            },
          ],
          rows: Array.from({ length: 18 }, (_, i) => {
            const action = pick(
              [
                'support_session.started',
                'tenant.created',
                'tenant.suspended',
                'platform_user.invited',
                'tenant.feature_changed',
              ],
              i,
            );
            return {
              id: `au-${i}`,
              label: `${action} ${i}`,
              search: `${action} ${pick(TENANTS, i)[0]}`,
              filterValues: { action },
              cells: {
                when: { dateTime: at(-i, -i) },
                actor: pick(PEOPLE, 10 + (i % 3)),
                action: { muted: action },
                tenant: pick(TENANTS, i)[0],
                request: { muted: `req_demo_${(9000 + i * 37).toString(16)}` },
              },
            };
          }),
          empty: { title: 'No events match' },
        },
      },
    ],
  },
};

export const platformSettingsScreen: Screen = {
  title: 'Platform settings',
  description: 'Provider connections and their health. Secrets are never shown here.',
  breadcrumbs: [PLATFORM, { label: 'Settings' }],
  permissions: ['platform.settings.read'],
  spec: {
    sections: [
      {
        kind: 'table',
        table: {
          caption: 'Providers',
          columns: [
            { id: 'service', header: 'Service' },
            { id: 'provider', header: 'Provider' },
            { id: 'checked', header: 'Last check' },
            { id: 'status', header: 'Health' },
          ],
          rows: (
            [
              ['Email', 'Mailpit (local)', 'succeeded'],
              ['File storage', 'S3-compatible (RustFS)', 'succeeded'],
              ['Video', 'Mock provider', 'succeeded'],
              ['PDF certificates', 'Built-in renderer', 'succeeded'],
              ['Payments', 'Disabled', 'queued'],
              ['Background jobs', 'Postgres job table', 'retrying'],
            ] as const
          ).map(([service, provider, status], i) => ({
            id: `pv-${i}`,
            label: service,
            cells: {
              service,
              provider,
              checked: { dateTime: at(0, -i * 0.2) },
              status: {
                status: {
                  entity: 'job',
                  value: status,
                  label:
                    status === 'succeeded'
                      ? 'Healthy'
                      : status === 'queued'
                        ? 'Not configured'
                        : '2 jobs retrying',
                },
              },
            },
          })),
          empty: { title: 'No providers' },
        },
      },
    ],
  },
};

export const platformUsageScreen: Screen = {
  title: 'Usage',
  description: 'Usage by tenant. Plans and billing depend on an open decision (D-027).',
  breadcrumbs: [PLATFORM, { label: 'Usage' }],
  permissions: ['analytics.read'],
  spec: {
    sections: [
      {
        kind: 'callout',
        tone: 'warning',
        title: 'Plans are not decided yet',
        body: 'Subscription plans and limits wait on decision D-027. This screen shows usage only.',
      },
      {
        kind: 'bars',
        title: 'Active learners by tenant (30 days)',
        rows: TENANTS.filter((t) => t[2] !== 'archived').map((t) => ({
          label: t[0],
          value: Math.round(t[4] * 0.8),
          max: 400,
          text: String(Math.round(t[4] * 0.8)),
        })),
      },
      {
        kind: 'bars',
        title: 'Storage by tenant',
        rows: TENANTS.filter((t) => t[2] !== 'archived').map((t, i) => {
          const gb = [3.4, 2.1, 7.8, 1.2, 0.6][i]!;
          return { label: t[0], value: gb, max: 10, text: `${gb} GB` };
        }),
      },
    ],
  },
};
