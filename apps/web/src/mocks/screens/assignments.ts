import type { DemoPageProps } from '@/features/demo-screens/demo-page';
import type { DemoForm, DemoRow } from '@/features/demo-screens/types';
import { ADMIN, BRANCHES, COURSES, GROUPS, PEOPLE, day, options, pick } from './shared';

const AUDIENCE_KINDS = ['Group', 'Branch', 'Person', 'Job role'] as const;

const newAssignment: DemoForm = {
  trigger: 'New assignment',
  title: 'Assign a course',
  description:
    'Choose a published course and who must take it. Everyone in the audience gets one enrolment; people already enrolled keep theirs. Demo: nothing is saved.',
  fields: [
    {
      kind: 'select',
      id: 'course',
      label: 'Course',
      required: true,
      options: COURSES.map((c) => ({ value: c, label: c })),
    },
    {
      kind: 'radio',
      id: 'audience',
      label: 'Assign to',
      options: [
        {
          value: 'group',
          label: 'A group',
          help: 'People who join the group later are enrolled too.',
        },
        { value: 'branch', label: 'A branch', help: 'Everyone whose primary branch it is.' },
        { value: 'job', label: 'A job role' },
        { value: 'people', label: 'Selected people' },
      ],
    },
    {
      kind: 'select',
      id: 'target',
      label: 'Group, branch or job role',
      required: true,
      options: [...GROUPS, ...BRANCHES].map((g) => ({ value: g, label: g })),
    },
    {
      kind: 'date',
      id: 'due',
      label: 'Due date',
      help: 'Shown in each learner’s time zone. Optional.',
    },
    {
      kind: 'checkbox',
      id: 'notify',
      label: 'Email the learners now',
      help: 'Reminders before the due date follow the tenant’s notification settings.',
    },
  ],
  submit: 'Assign course',
};

const changeDue: DemoForm = {
  trigger: 'Change due date',
  title: 'Change the due date',
  fields: [
    { kind: 'date', id: 'due', label: 'New due date', required: true },
    {
      kind: 'textarea',
      id: 'reason',
      label: 'Reason',
      required: true,
      help: 'Kept in the audit log.',
    },
  ],
  submit: 'Change due date',
};

const rows: DemoRow[] = Array.from({ length: 14 }, (_, i) => {
  const kind = pick(AUDIENCE_KINDS, i);
  const target =
    kind === 'Group'
      ? pick(GROUPS, i)
      : kind === 'Branch'
        ? pick(BRANCHES, i)
        : kind === 'Person'
          ? pick(PEOPLE, i)
          : pick(
              [
                'Forklift operator (Demo)',
                'Line supervisor (Demo)',
                'Maintenance technician (Demo)',
              ],
              i,
            );
  const learners = kind === 'Person' ? 1 : 6 + ((i * 7) % 40);
  const overdue = i % 4 === 1 ? Math.max(1, Math.round(learners * 0.2)) : 0;
  const completed = Math.round((learners * ((i * 13) % 90)) / 100);
  const cancelled = i === 9;
  const course = pick(COURSES, i);
  return {
    id: `asg-${i}`,
    label: `${course} → ${target}`,
    search: `${course} ${target}`,
    filterValues: { status: cancelled ? 'Cancelled' : overdue ? 'Has overdue' : 'Active', kind },
    cells: {
      course: { link: { href: `/admin/assignments/asg-${i}`, label: course } },
      audience: `${kind}: ${target}`,
      learners,
      completion: { progress: Math.round((completed / learners) * 100) },
      overdue: overdue
        ? { status: { entity: 'enrollment', value: 'overdue', label: `${overdue} overdue` } }
        : 0,
      due: i % 5 === 3 ? null : { date: day(-10 + i * 4) },
      status: cancelled
        ? { status: { entity: 'enrollment', value: 'cancelled' } }
        : { status: { entity: 'branch', value: 'active' } },
    },
    actions: cancelled
      ? []
      : [
          { kind: 'form', label: 'Due date', form: changeDue },
          {
            kind: 'confirm',
            label: 'Cancel',
            title: 'Cancel this assignment?',
            impact:
              'Enrolments not yet started are cancelled; progress, attempts and certificates already earned are kept as history.',
            confirm: 'Cancel assignment',
            destructive: true,
          },
        ],
  };
});

const overdueRows: DemoRow[] = Array.from({ length: 9 }, (_, i) => ({
  id: `ovd-${i}`,
  label: pick(PEOPLE, i * 3),
  search: `${pick(PEOPLE, i * 3)} ${pick(COURSES, i)}`,
  filterValues: { branch: pick(BRANCHES, i) },
  cells: {
    learner: pick(PEOPLE, i * 3),
    branch: pick(BRANCHES, i),
    course: pick(COURSES, i + 1),
    due: { date: day(-2 - i * 3) },
    days: `${2 + i * 3} days`,
    progress: { progress: (i * 17) % 80 },
    reminded: i % 3 === 0 ? 'Not yet' : `${1 + (i % 3)} reminders`,
  },
  actions: [
    {
      kind: 'confirm',
      label: 'Send reminder',
      title: 'Send a reminder?',
      impact: 'The learner gets one email about this course and its due date.',
      confirm: 'Send reminder',
    },
    { kind: 'form', label: 'Extend', form: changeDue },
  ],
}));

export const assignmentsScreen: Omit<DemoPageProps, 'navPath'> = {
  title: 'Assignments',
  description: 'Who must take which course, by when. Follow up overdue learners from here.',
  breadcrumbs: [ADMIN, { label: 'Assignments' }],
  permissions: ['assignment.create', 'enrollment.read'],
  spec: {
    actions: [newAssignment],
    kpis: [
      { label: 'Active assignments', value: '13' },
      { label: 'Learners enrolled', value: '284' },
      { label: 'Completion', value: '61%' },
      { label: 'Overdue enrolments', value: '23', helper: 'Past their due date and not completed' },
    ],
    tabs: [
      {
        id: 'all',
        label: 'All assignments',
        sections: [
          {
            kind: 'table',
            table: {
              caption: 'Assignments',
              searchLabel: 'Search course or audience',
              columns: [
                { id: 'course', header: 'Course', sortable: true },
                { id: 'audience', header: 'Audience' },
                { id: 'learners', header: 'Learners', sortable: true, align: 'end' },
                { id: 'completion', header: 'Completion', sortable: true },
                { id: 'overdue', header: 'Overdue' },
                { id: 'due', header: 'Due', sortable: true },
                { id: 'status', header: 'Status' },
              ],
              filters: [
                {
                  id: 'status',
                  label: 'Status',
                  options: options('All statuses', ['Active', 'Has overdue', 'Cancelled']),
                },
                {
                  id: 'kind',
                  label: 'Audience',
                  options: options('All audiences', AUDIENCE_KINDS),
                },
              ],
              rows,
              empty: {
                title: 'No assignments match',
                description: 'Clear the filters or assign a course.',
              },
            },
          },
        ],
      },
      {
        id: 'overdue',
        label: 'Overdue follow-up',
        sections: [
          {
            kind: 'callout',
            tone: 'info',
            title: 'Overdue is worked out from the due date',
            body: 'An enrolment is overdue when its due date has passed in the learner’s time zone and it is not completed (D-054). Reminders are sent at most once a day per learner.',
          },
          {
            kind: 'table',
            table: {
              caption: 'Overdue enrolments',
              searchLabel: 'Search learner or course',
              columns: [
                { id: 'learner', header: 'Learner', sortable: true },
                { id: 'branch', header: 'Branch' },
                { id: 'course', header: 'Course' },
                { id: 'due', header: 'Was due', sortable: true },
                { id: 'days', header: 'Overdue by' },
                { id: 'progress', header: 'Progress' },
                { id: 'reminded', header: 'Reminders' },
              ],
              filters: [
                { id: 'branch', label: 'Branch', options: options('All branches', BRANCHES) },
              ],
              rows: overdueRows,
              empty: { title: 'Nobody is overdue' },
            },
          },
        ],
      },
    ],
  },
};

export function assignmentDetailScreen(id: string): Omit<DemoPageProps, 'navPath'> {
  const n = Number(id.replace(/\D/g, '')) || 0;
  const course = pick(COURSES, n);
  const group = pick(GROUPS, n);
  const enrolments: DemoRow[] = Array.from({ length: 18 }, (_, i) => {
    const status = (
      ['completed', 'in_progress', 'not_started', 'overdue', 'completed', 'in_progress'] as const
    )[i % 6]!;
    return {
      id: `enr-${i}`,
      label: pick(PEOPLE, i),
      filterValues: { status },
      cells: {
        learner: pick(PEOPLE, i),
        branch: pick(BRANCHES, i),
        status: { status: { entity: 'enrollment', value: status } },
        progress: {
          progress: status === 'completed' ? 100 : status === 'not_started' ? 0 : (i * 23) % 90,
        },
        why: i % 7 === 6 ? 'Also assigned directly' : `Member of ${group}`,
        completed: status === 'completed' ? { date: day(-i) } : null,
      },
    };
  });
  return {
    title: `${course} → ${group}`,
    description: 'One assignment: its audience, due date and every enrolment it created.',
    breadcrumbs: [ADMIN, { label: 'Assignments', href: '/admin/assignments' }, { label: course }],
    permissions: ['assignment.create', 'enrollment.read'],
    spec: {
      actions: [changeDue],
      kpis: [
        { label: 'Enrolled', value: '18' },
        { label: 'Completed', value: '6' },
        { label: 'In progress', value: '6' },
        { label: 'Overdue', value: '3' },
      ],
      sections: [
        {
          kind: 'facts',
          facts: [
            {
              title: 'Assignment',
              items: [
                { label: 'Course', value: course },
                { label: 'Version', value: 'Version 2 (learners keep the version they started)' },
                {
                  label: 'Audience',
                  value: `Group: ${group} — people who join later are enrolled too`,
                },
                { label: 'Due', value: { date: day(14) } },
                { label: 'Status', value: { status: { entity: 'branch', value: 'active' } } },
              ],
            },
            {
              title: 'History',
              items: [
                { label: 'Assigned by', value: 'Asha Patel (Demo), Tenant Admin' },
                { label: 'Assigned', value: { date: day(-21) } },
                { label: 'Due date changed', value: `${day(-3)} — "Plant shutdown week" (Demo)` },
                { label: 'Emails sent', value: '18 invitations · 7 reminders' },
              ],
            },
          ],
        },
        {
          kind: 'table',
          title: 'Enrolments',
          description: '"Why" says which rule created each enrolment.',
          table: {
            caption: 'Enrolments from this assignment',
            searchLabel: 'Search learner',
            columns: [
              { id: 'learner', header: 'Learner', sortable: true },
              { id: 'branch', header: 'Branch' },
              { id: 'status', header: 'Status', sortable: true },
              { id: 'progress', header: 'Progress', sortable: true },
              { id: 'why', header: 'Why enrolled' },
              { id: 'completed', header: 'Completed' },
            ],
            filters: [
              {
                id: 'status',
                label: 'Status',
                options: [
                  { value: 'all', label: 'All statuses' },
                  { value: 'not_started', label: 'Not Started' },
                  { value: 'in_progress', label: 'In Progress' },
                  { value: 'completed', label: 'Completed' },
                  { value: 'overdue', label: 'Overdue' },
                ],
              },
            ],
            rows: enrolments,
            empty: { title: 'No enrolments match' },
          },
        },
      ],
    },
  };
}
