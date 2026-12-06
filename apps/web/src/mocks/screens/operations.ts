import type { DemoPageProps } from '@/features/demo-screens/demo-page';
import type { DemoRow } from '@/features/demo-screens/types';
import { ADMIN, BRANCHES, COURSES, LEARN, PEOPLE, at, day, pick } from './shared';

type Screen = Omit<DemoPageProps, 'navPath'>;

/* ---------- #27 Surveys (admin) ---------- */

const SURVEYS = [
  ['Course feedback: Fire Safety (Demo)', 'open', 64, 'After course completion'],
  ['Induction experience (Demo)', 'open', 41, 'New starters, day 30'],
  ['Trainer feedback Q4 (Demo)', 'closed', 118, 'Classroom attendees'],
  ['Safety culture pulse (Demo)', 'draft', 0, 'Everyone'],
] as const;

export const surveysScreen: Screen = {
  title: 'Surveys',
  description: 'Feedback surveys, who they go to, and their anonymous results.',
  breadcrumbs: [ADMIN, { label: 'Surveys' }],
  permissions: ['analytics.read', 'report.read'],
  spec: {
    actions: [
      {
        trigger: 'New survey',
        title: 'Create a survey',
        fields: [
          { kind: 'text', id: 'title', label: 'Title', required: true },
          {
            kind: 'radio',
            id: 'when',
            label: 'Send it',
            options: [
              { value: 'completion', label: 'After a course is completed' },
              { value: 'date', label: 'On a date, to an audience' },
            ],
          },
          {
            kind: 'checkbox',
            id: 'anon',
            label: 'Anonymous responses',
            help: 'Results show only when 5 or more people have answered.',
          },
        ],
        submit: 'Create draft',
      },
    ],
    kpis: [
      { label: 'Open surveys', value: '2' },
      { label: 'Responses (30 days)', value: '105' },
      { label: 'Response rate', value: '47%' },
      { label: 'Average course rating', value: '4.3 / 5' },
    ],
    tabs: [
      {
        id: 'surveys',
        label: 'Surveys',
        sections: [
          {
            kind: 'table',
            table: {
              caption: 'Surveys',
              columns: [
                { id: 'title', header: 'Survey', sortable: true },
                { id: 'audience', header: 'Sent to' },
                { id: 'responses', header: 'Responses', align: 'end', sortable: true },
                { id: 'status', header: 'Status' },
              ],
              rows: SURVEYS.map(([title, status, responses, audience], i) => ({
                id: `sv-${i}`,
                label: title,
                cells: {
                  title,
                  audience,
                  responses,
                  status: { status: { entity: 'survey', value: status } },
                },
                actions:
                  status === 'open'
                    ? [
                        {
                          kind: 'confirm',
                          label: 'Close',
                          title: 'Close this survey?',
                          impact: 'No more responses are accepted. Results stay available.',
                          confirm: 'Close survey',
                        },
                      ]
                    : status === 'draft'
                      ? [
                          {
                            kind: 'confirm',
                            label: 'Publish',
                            title: 'Publish this survey?',
                            impact:
                              'Its questions can no longer change; people in the audience start receiving it.',
                            confirm: 'Publish survey',
                          },
                        ]
                      : [],
              })),
              empty: { title: 'No surveys yet' },
            },
          },
        ],
      },
      {
        id: 'results',
        label: 'Results: Fire Safety feedback',
        sections: [
          {
            kind: 'bars',
            title: '“How useful was this course for your job?” (64 responses)',
            description: 'Anonymous. Counts per answer.',
            rows: [
              ['Very useful', 31],
              ['Useful', 22],
              ['Somewhat', 8],
              ['Not useful', 3],
            ].map(([label, n]) => ({
              label: label as string,
              value: n as number,
              max: 64,
              text: `${n} (${Math.round(((n as number) / 64) * 100)}%)`,
            })),
          },
          {
            kind: 'cards',
            title: 'Comments (sample of 3 of 27)',
            items: [
              { title: '“The extinguisher demo was the best part.” (Demo)' },
              { title: '“Videos were too long on mobile.” (Demo)' },
              { title: '“Please add a Tamil version.” (Demo)' },
            ],
          },
        ],
      },
    ],
  },
};

/* ---------- #45 Surveys (learner) ---------- */

export const learnerSurveysScreen: Screen = {
  title: 'Surveys',
  description: 'Short surveys from your organisation. Your answers are anonymous where it says so.',
  breadcrumbs: [LEARN, { label: 'Surveys' }],
  spec: {
    sections: [
      {
        kind: 'cards',
        items: [
          {
            title: 'Course feedback: Fire Safety Refresher (Demo)',
            body: '4 questions · about 2 minutes · anonymous',
            meta: { status: { entity: 'survey', value: 'open', label: 'To answer' } },
            actions: [
              {
                kind: 'form',
                label: 'Answer',
                form: {
                  trigger: 'Answer',
                  title: 'Course feedback: Fire Safety Refresher (Demo)',
                  description:
                    'Anonymous: your name is not stored with your answers. Demo: nothing is saved.',
                  fields: [
                    {
                      kind: 'radio',
                      id: 'useful',
                      label: 'How useful was this course for your job?',
                      options: [
                        { value: '4', label: 'Very useful' },
                        { value: '3', label: 'Useful' },
                        { value: '2', label: 'Somewhat' },
                        { value: '1', label: 'Not useful' },
                      ],
                    },
                    {
                      kind: 'radio',
                      id: 'pace',
                      label: 'Was the pace right?',
                      options: [
                        { value: 'slow', label: 'Too slow' },
                        { value: 'right', label: 'About right' },
                        { value: 'fast', label: 'Too fast' },
                      ],
                    },
                    {
                      kind: 'textarea',
                      id: 'comment',
                      label: 'Anything we should change? (optional)',
                    },
                  ],
                  submit: 'Send answers',
                },
              },
            ],
          },
          {
            title: 'Induction experience (Demo)',
            body: 'Answered on 20 Nov 2026',
            meta: { status: { entity: 'survey', value: 'closed', label: 'Answered' } },
          },
        ],
      },
    ],
  },
};

/* ---------- #48 Commerce admin ---------- */

const ORDER_STATUSES = [
  'paid',
  'paid',
  'pending',
  'paid',
  'failed',
  'refunded',
  'paid',
  'partially_refunded',
] as const;

export const commerceScreen: Screen = {
  title: 'Commerce',
  description:
    'Paid courses: prices, orders, refunds and reconciliation with the payment provider.',
  breadcrumbs: [ADMIN, { label: 'Commerce' }],
  permissions: ['tenant_settings.read'],
  spec: {
    actions: [
      {
        trigger: 'New price',
        title: 'Set a course price',
        description:
          'Prices are stored as whole minor units (paise, cents) with their currency. Demo: nothing is saved.',
        fields: [
          {
            kind: 'select',
            id: 'course',
            label: 'Course',
            required: true,
            options: COURSES.map((c) => ({ value: c, label: c })),
          },
          {
            kind: 'select',
            id: 'currency',
            label: 'Currency',
            required: true,
            options: [
              { value: 'INR', label: 'INR — Indian rupee' },
              { value: 'USD', label: 'USD — US dollar' },
            ],
          },
          {
            kind: 'number',
            id: 'amount',
            label: 'Price',
            required: true,
            help: 'Tax is added at checkout by the provider.',
          },
        ],
        submit: 'Save price',
      },
    ],
    kpis: [
      { label: 'Revenue (30 days)', value: '₹1,84,500.00' },
      { label: 'Paid orders', value: '62' },
      { label: 'Refunds', value: '₹6,000.00' },
      { label: 'Needs reconciling', value: '1', helper: 'Provider and ledger disagree' },
    ],
    tabs: [
      {
        id: 'orders',
        label: 'Orders',
        sections: [
          {
            kind: 'callout',
            tone: 'info',
            title: 'Access is granted only by the provider’s confirmation',
            body: 'An order becomes Paid when a verified payment event arrives from the provider, never from the browser returning to the site.',
          },
          {
            kind: 'table',
            table: {
              caption: 'Orders',
              searchLabel: 'Search buyer or order',
              columns: [
                { id: 'order', header: 'Order' },
                { id: 'buyer', header: 'Buyer', sortable: true },
                { id: 'course', header: 'Course' },
                { id: 'amount', header: 'Amount', align: 'end', sortable: true },
                { id: 'placed', header: 'Placed', sortable: true },
                { id: 'status', header: 'Status' },
              ],
              filters: [
                {
                  id: 'status',
                  label: 'Status',
                  options: [
                    { value: 'all', label: 'All statuses' },
                    { value: 'paid', label: 'Paid' },
                    { value: 'pending', label: 'Pending' },
                    { value: 'failed', label: 'Failed' },
                    { value: 'refunded', label: 'Refunded' },
                    { value: 'partially_refunded', label: 'Partially Refunded' },
                  ],
                },
              ],
              rows: Array.from({ length: 16 }, (_, i): DemoRow => {
                const status = pick(ORDER_STATUSES, i);
                return {
                  id: `ord-${i}`,
                  label: `Order VL-${2400 + i}`,
                  search: `VL-${2400 + i} ${pick(PEOPLE, i + 7)}`,
                  filterValues: { status },
                  cells: {
                    order: `VL-${2400 + i}`,
                    buyer: pick(PEOPLE, i + 7),
                    course: pick(COURSES, i),
                    amount: {
                      money: { minor: [299_900, 450_000, 199_900][i % 3]!, currency: 'INR' },
                    },
                    placed: { dateTime: at(-i, -i) },
                    status: { status: { entity: 'order', value: status } },
                  },
                  actions:
                    status === 'paid'
                      ? [
                          {
                            kind: 'form',
                            label: 'Refund',
                            form: {
                              trigger: 'Refund',
                              title: `Refund order VL-${2400 + i}?`,
                              description:
                                'The refund is sent to the provider; the order changes only when the provider confirms it. Course access ends on a full refund. Demo: nothing is saved.',
                              fields: [
                                {
                                  kind: 'radio',
                                  id: 'kind',
                                  label: 'Refund',
                                  options: [
                                    { value: 'full', label: 'Full amount' },
                                    { value: 'part', label: 'Part of it' },
                                  ],
                                },
                                {
                                  kind: 'number',
                                  id: 'amount',
                                  label: 'Amount (for a part refund)',
                                },
                                { kind: 'textarea', id: 'reason', label: 'Reason', required: true },
                              ],
                              submit: 'Send refund',
                            },
                          },
                        ]
                      : [],
                };
              }),
              empty: { title: 'No orders match' },
            },
          },
        ],
      },
      {
        id: 'prices',
        label: 'Prices',
        sections: [
          {
            kind: 'table',
            table: {
              caption: 'Course prices',
              columns: [
                { id: 'course', header: 'Course', sortable: true },
                { id: 'price', header: 'Price', align: 'end' },
                { id: 'sold', header: 'Sold (30 days)', align: 'end' },
                { id: 'status', header: 'On sale' },
              ],
              rows: COURSES.slice(0, 5).map((c, i) => ({
                id: `pr-${i}`,
                label: c,
                cells: {
                  course: c,
                  price: {
                    money: { minor: [299_900, 450_000, 199_900, 0, 350_000][i]!, currency: 'INR' },
                  },
                  sold: i === 3 ? 0 : 6 + i * 5,
                  status:
                    i === 3
                      ? { status: { entity: 'catalogItem', value: 'archived', label: 'Free' } }
                      : { status: { entity: 'catalogItem', value: 'active', label: 'On sale' } },
                },
              })),
              empty: { title: 'No paid courses' },
            },
          },
        ],
      },
      {
        id: 'reconcile',
        label: 'Reconciliation',
        sections: [
          {
            kind: 'table',
            table: {
              caption: 'Daily reconciliation',
              columns: [
                { id: 'date', header: 'Day', sortable: true },
                { id: 'provider', header: 'Provider total', align: 'end' },
                { id: 'ledger', header: 'Our ledger', align: 'end' },
                { id: 'status', header: 'Result' },
              ],
              rows: Array.from({ length: 7 }, (_, i) => {
                const mismatch = i === 2;
                const total = 1_200_000 + i * 150_000;
                return {
                  id: `rc-${i}`,
                  label: day(-i - 1),
                  cells: {
                    date: { date: day(-i - 1) },
                    provider: { money: { minor: total, currency: 'INR' } },
                    ledger: {
                      money: { minor: mismatch ? total - 299_900 : total, currency: 'INR' },
                    },
                    status: mismatch
                      ? { status: { entity: 'job', value: 'failed', label: 'Mismatch: 1 order' } }
                      : { status: { entity: 'job', value: 'succeeded', label: 'Matched' } },
                  },
                };
              }),
              empty: { title: 'Nothing to reconcile yet' },
            },
          },
        ],
      },
    ],
  },
};

/* ---------- #49 Learner orders, #6 checkout result ---------- */

export const learnerOrdersScreen: Screen = {
  title: 'My orders',
  description: 'Courses you bought and their receipts.',
  breadcrumbs: [LEARN, { label: 'My orders' }],
  spec: {
    sections: [
      {
        kind: 'table',
        table: {
          caption: 'My orders',
          columns: [
            { id: 'order', header: 'Order' },
            { id: 'course', header: 'Course' },
            { id: 'amount', header: 'Amount', align: 'end' },
            { id: 'placed', header: 'Placed' },
            { id: 'status', header: 'Status' },
          ],
          rows: [
            ['VL-2411', COURSES[2], 199_900, -3, 'paid'],
            ['VL-2387', COURSES[5], 350_000, -40, 'paid'],
            ['VL-2360', COURSES[1], 450_000, -61, 'refunded'],
          ].map(([order, course, minor, ago, status]) => ({
            id: order as string,
            label: `Order ${order}`,
            cells: {
              order: order as string,
              course: course as string,
              amount: { money: { minor: minor as number, currency: 'INR' } },
              placed: { date: day(ago as number) },
              status: { status: { entity: 'order', value: status as string } },
            },
            actions: [{ kind: 'link', label: 'Receipt', href: '/learn/orders/result' }],
          })),
          empty: { title: 'You have not bought any courses' },
        },
      },
    ],
  },
};

export const checkoutResultScreen: Screen = {
  title: 'Payment received',
  description: 'Order VL-2411 · First Aid Essentials (Demo)',
  breadcrumbs: [LEARN, { label: 'My orders', href: '/learn/orders' }, { label: 'Order VL-2411' }],
  spec: {
    sections: [
      {
        kind: 'callout',
        tone: 'info',
        title: 'Your course opens when the payment provider confirms',
        body: 'This usually takes a few seconds. This page checks again on its own; you can also find the course in My learning once it is ready.',
      },
      {
        kind: 'facts',
        facts: [
          {
            title: 'Order',
            items: [
              { label: 'Order', value: 'VL-2411' },
              { label: 'Course', value: COURSES[2] },
              { label: 'Amount', value: { money: { minor: 199_900, currency: 'INR' } } },
              { label: 'Status', value: { status: { entity: 'order', value: 'paid' } } },
              { label: 'Paid', value: { dateTime: at(-3) } },
            ],
          },
        ],
      },
    ],
  },
};

/* ---------- #50 Analytics ---------- */

const MONTHS = ['Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const analyticsScreen: Screen = {
  title: 'Analytics',
  description:
    'Trends across learning, assessment and compliance, and saved reports your team can rerun.',
  breadcrumbs: [ADMIN, { label: 'Analytics' }],
  permissions: ['analytics.read'],
  spec: {
    actions: [
      {
        trigger: 'New saved report',
        title: 'Build a saved report',
        description:
          'Pick from approved fields only; results always respect each viewer’s branch scope. Demo: nothing is saved.',
        fields: [
          { kind: 'text', id: 'name', label: 'Report name', required: true },
          {
            kind: 'select',
            id: 'source',
            label: 'Data',
            required: true,
            options: [
              'Enrolments',
              'Assessment attempts',
              'Compliance records',
              'Certificates',
            ].map((v) => ({ value: v, label: v })),
          },
          {
            kind: 'select',
            id: 'group',
            label: 'Group by',
            options: ['Branch', 'Course', 'Month', 'Job role'].map((v) => ({ value: v, label: v })),
          },
          { kind: 'checkbox', id: 'share', label: 'Share with other admins in my scope' },
        ],
        submit: 'Save report',
      },
    ],
    kpis: [
      { label: 'Active learners (30 days)', value: '412' },
      { label: 'Completions (30 days)', value: '238' },
      { label: 'Avg. time to complete', value: '6.2 days' },
      { label: 'First-attempt pass rate', value: '74%' },
    ],
    tabs: [
      {
        id: 'trends',
        label: 'Trends',
        sections: [
          {
            kind: 'bars',
            title: 'Completions per month',
            description: 'Courses completed in each calendar month (tenant time zone).',
            rows: MONTHS.map((m, i) => {
              const v = 140 + i * 18 + (i % 2) * 25;
              return { label: `${m} 2026`, value: v, max: 260, text: String(v) };
            }),
          },
          {
            kind: 'bars',
            title: 'Average assessment score by branch',
            rows: BRANCHES.map((b, i) => {
              const v = [81, 76, 79][i]!;
              return { label: b, value: v, max: 100, text: `${v}%` };
            }),
          },
        ],
      },
      {
        id: 'saved',
        label: 'Saved reports',
        sections: [
          {
            kind: 'table',
            table: {
              caption: 'Saved reports',
              columns: [
                { id: 'name', header: 'Report', sortable: true },
                { id: 'owner', header: 'Owner' },
                { id: 'shared', header: 'Shared' },
                { id: 'run', header: 'Last run', sortable: true },
              ],
              rows: [
                'Monthly completions by branch (Demo)',
                'Overdue by job role (Demo)',
                'Certificates expiring next quarter (Demo)',
                'Assessment failures by question (Demo)',
              ].map((name, i) => ({
                id: `sr-${i}`,
                label: name,
                cells: {
                  name,
                  owner: pick(PEOPLE, i),
                  shared: i % 2 ? 'Only me' : 'Admins in scope',
                  run: { dateTime: at(-i * 2, -3) },
                },
                actions: [
                  {
                    kind: 'confirm',
                    label: 'Run',
                    title: 'Run this report?',
                    impact: 'Runs with your current scope; large results become an export job.',
                    confirm: 'Run report',
                  },
                ],
              })),
              empty: { title: 'No saved reports' },
            },
          },
        ],
      },
    ],
  },
};

/* ---------- #51 Exports ---------- */

export const exportsScreen: Screen = {
  title: 'Exports',
  description:
    'CSV exports you requested. Files are kept for 7 days and only you can download them.',
  breadcrumbs: [ADMIN, { label: 'Exports' }],
  permissions: ['report.export'],
  spec: {
    sections: [
      {
        kind: 'table',
        table: {
          caption: 'My exports',
          columns: [
            { id: 'report', header: 'Report', sortable: true },
            { id: 'scope', header: 'Scope' },
            { id: 'rows', header: 'Rows', align: 'end' },
            { id: 'requested', header: 'Requested', sortable: true },
            { id: 'status', header: 'Status' },
          ],
          rows: (
            [
              ['Compliance status', 'All branches', 1248, 'succeeded'],
              ['Learner progress', 'Pune Plant', 312, 'succeeded'],
              ['Certificates issued', 'All branches', null, 'running'],
              ['Assessment attempts', 'Chennai Plant', null, 'failed'],
              ['Overdue enrolments', 'All branches', null, 'queued'],
              ['Compliance status', 'Houston Depot', 204, 'succeeded'],
            ] as const
          ).map(([report, scope, rows, status], i) => ({
            id: `ex-${i}`,
            label: `${report} — ${scope}`,
            cells: {
              report,
              scope,
              rows,
              requested: { dateTime: at(-i, -i * 2) },
              status: { status: { entity: 'job', value: status } },
            },
            actions:
              status === 'succeeded'
                ? [
                    {
                      kind: 'confirm',
                      label: 'Download',
                      title: 'Download this CSV?',
                      impact:
                        'The file contains personal data for the people in this scope. Store it securely.',
                      confirm: 'Download',
                    },
                  ]
                : status === 'failed'
                  ? [
                      {
                        kind: 'confirm',
                        label: 'Retry',
                        title: 'Retry this export?',
                        impact: 'Runs it again with the same filters and your current scope.',
                        confirm: 'Retry export',
                      },
                    ]
                  : [],
          })),
          empty: { title: 'No exports yet', description: 'Use “Export CSV” on a report.' },
        },
      },
    ],
  },
};

/* ---------- #54 Notification templates ---------- */

const TEMPLATES = [
  ['Course assigned', 'When someone is assigned a course', 'Email'],
  ['Due date reminder', '3 days before the due date, then on the day', 'Email'],
  ['Overdue', 'The day after the due date, then weekly', 'Email'],
  ['Certificate issued', 'When a certificate is awarded', 'Email + in-app'],
  ['Certificate expiring', '30 days before expiry', 'Email'],
  ['Session reminder', '1 day before a classroom session', 'Email'],
  ['Invitation', 'When an admin invites someone', 'Email'],
] as const;

export const notificationsScreen: Screen = {
  title: 'Notifications',
  description: 'The emails people receive, when they are sent, and their wording.',
  breadcrumbs: [ADMIN, { label: 'Settings', href: '/admin/settings' }, { label: 'Notifications' }],
  permissions: ['tenant_settings.read'],
  spec: {
    sections: [
      {
        kind: 'table',
        table: {
          caption: 'Notification templates',
          columns: [
            { id: 'name', header: 'Notification', sortable: true },
            { id: 'when', header: 'Sent' },
            { id: 'channel', header: 'Channel' },
            { id: 'status', header: 'Status' },
          ],
          rows: TEMPLATES.map(([name, when, channel], i) => ({
            id: `nt-${i}`,
            label: name,
            cells: {
              name,
              when,
              channel,
              status:
                i === 5
                  ? { status: { entity: 'branch', value: 'inactive', label: 'Off' } }
                  : { status: { entity: 'branch', value: 'active', label: 'On' } },
            },
            actions: [
              {
                kind: 'form',
                label: 'Edit',
                form: {
                  trigger: 'Edit',
                  title: `Edit “${name}”`,
                  description:
                    'Placeholders such as {learnerName}, {courseTitle} and {dueDate} are filled in when the email is sent. Links are added by the system and cannot be edited. Demo: nothing is saved.',
                  fields: [
                    { kind: 'text', id: 'subject', label: 'Subject', required: true },
                    { kind: 'textarea', id: 'body', label: 'Message', required: true },
                    { kind: 'checkbox', id: 'on', label: 'Send this notification' },
                  ],
                  submit: 'Save template',
                },
              },
            ],
          })),
          empty: { title: 'No templates' },
        },
      },
    ],
  },
};

/** My documents (D-150 demo pass; D-153 Needs decision): reference material from the organisation and the learner. */
export const learnerDocumentsScreen: Screen = {
  title: 'My documents',
  description:
    'SOPs, work instructions and slide decks from your organisation, and files you keep with your training.',
  breadcrumbs: [LEARN, { label: 'My documents' }],
  spec: {
    kpis: [
      { label: 'Documents', value: '8', helper: '6 from your organisation' },
      { label: 'Updated this month', value: '3', helper: 'Lockout SOP v4 is new' },
      { label: 'Pinned', value: '1', helper: 'Star a document to keep it on top' },
      { label: 'Storage used', value: '13 MB', helper: 'of 500 MB for your uploads' },
    ],
    sections: [{ kind: 'widget', widget: 'my-documents' }],
  },
};
