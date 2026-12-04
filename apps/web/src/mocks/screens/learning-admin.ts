import type { DemoPageProps } from '@/features/demo-screens/demo-page';
import type { DemoForm, DemoRow } from '@/features/demo-screens/types';
import { ADMIN, BRANCHES, COURSES, GROUPS, PEOPLE, at, day, options, pick } from './shared';

type Screen = Omit<DemoPageProps, 'navPath'>;

/* ---------- #32 Team / group learning progress ---------- */

const progressRows: DemoRow[] = PEOPLE.map((name, i) => {
  const assigned = 3 + (i % 4);
  const done = Math.min(assigned, (i * 7) % (assigned + 1));
  const overdue = i % 5 === 2 ? 1 : 0;
  return {
    id: `p-${i}`,
    label: name,
    filterValues: {
      branch: pick(BRANCHES, i),
      group: pick(GROUPS, i),
      state: overdue ? 'Overdue' : done === assigned ? 'All complete' : 'On track',
    },
    cells: {
      learner: name,
      branch: pick(BRANCHES, i),
      group: pick(GROUPS, i),
      assigned,
      completed: done,
      overall: { progress: Math.round((done / assigned) * 100) },
      overdue: overdue
        ? { status: { entity: 'enrollment', value: 'overdue', label: '1 overdue' } }
        : 0,
      active: { dateTime: at(-(i % 9), -i) },
    },
  };
});

export const progressScreen: Screen = {
  title: 'Team progress',
  description: 'Learning progress for the people in your scope, by person, course or group.',
  breadcrumbs: [ADMIN, { label: 'Team progress' }],
  permissions: ['enrollment.read'],
  spec: {
    kpis: [
      { label: 'Learners in scope', value: '20' },
      { label: 'Average completion', value: '58%' },
      { label: 'Completed this month', value: '31' },
      { label: 'Overdue', value: '4' },
    ],
    tabs: [
      {
        id: 'people',
        label: 'By person',
        sections: [
          {
            kind: 'table',
            table: {
              caption: 'Progress by person',
              searchLabel: 'Search learner',
              columns: [
                { id: 'learner', header: 'Learner', sortable: true },
                { id: 'branch', header: 'Branch' },
                { id: 'group', header: 'Group' },
                { id: 'assigned', header: 'Assigned', align: 'end', sortable: true },
                { id: 'completed', header: 'Completed', align: 'end', sortable: true },
                { id: 'overall', header: 'Overall', sortable: true },
                { id: 'overdue', header: 'Overdue' },
                { id: 'active', header: 'Last active', sortable: true },
              ],
              filters: [
                { id: 'branch', label: 'Branch', options: options('All branches', BRANCHES) },
                { id: 'group', label: 'Group', options: options('All groups', GROUPS) },
                {
                  id: 'state',
                  label: 'Show',
                  options: options('Everyone', ['On track', 'Overdue', 'All complete']),
                },
              ],
              rows: progressRows,
              empty: { title: 'Nobody matches these filters' },
            },
          },
        ],
      },
      {
        id: 'courses',
        label: 'By course',
        sections: [
          {
            kind: 'bars',
            title: 'Completion by course',
            description: 'Completed enrolments out of all active enrolments in your scope.',
            rows: COURSES.map((c, i) => {
              const total = 12 + ((i * 9) % 30);
              const done = Math.round(total * (0.35 + ((i * 11) % 60) / 100));
              return {
                label: c,
                value: done,
                max: total,
                text: `${done} of ${total} (${Math.round((done / total) * 100)}%)`,
              };
            }),
          },
        ],
      },
      {
        id: 'groups',
        label: 'By group',
        sections: [
          {
            kind: 'bars',
            title: 'Completion by group',
            rows: GROUPS.map((g, i) => {
              const total = 20 + i * 11;
              const done = Math.round(total * (0.42 + i * 0.12));
              return {
                label: g,
                value: done,
                max: total,
                text: `${done} of ${total} (${Math.round((done / total) * 100)}%)`,
              };
            }),
          },
        ],
      },
    ],
  },
};

/* ---------- #24 Assessments, question bank, results ---------- */

const newAssessment: DemoForm = {
  trigger: 'New assessment',
  title: 'Create an assessment',
  fields: [
    { kind: 'text', id: 'title', label: 'Title', required: true },
    {
      kind: 'number',
      id: 'pass',
      label: 'Pass mark (%)',
      required: true,
      help: 'The server computes every score.',
    },
    {
      kind: 'number',
      id: 'limit',
      label: 'Time limit (minutes)',
      help: 'Leave empty for no limit.',
    },
    {
      kind: 'number',
      id: 'attempts',
      label: 'Attempts allowed',
      help: 'Leave empty for unlimited.',
    },
    { kind: 'checkbox', id: 'shuffle', label: 'Shuffle questions for each attempt' },
  ],
  submit: 'Create draft',
};

const ASSESSMENTS = [
  'Fire Safety Final Check (Demo)',
  'Forklift Theory Test (Demo)',
  'First Aid Knowledge Check (Demo)',
  'LOTO Procedure Quiz (Demo)',
  'Chemical Labels Quiz (Demo)',
  'Height Safety Assessment (Demo)',
];

const assessmentRows: DemoRow[] = ASSESSMENTS.map((title, i) => {
  const draft = i === 4;
  return {
    id: `as-${i}`,
    label: title,
    filterValues: { status: draft ? 'Draft' : 'Published' },
    cells: {
      title: { link: { href: '/admin/assessments/builder', label: title } },
      course: pick(COURSES, i),
      questions: 10 + i * 2,
      pass: `${70 + (i % 3) * 5}%`,
      version: draft ? 'Draft of v1' : `v${1 + (i % 3)}`,
      attempts: draft ? 0 : 40 + i * 17,
      passRate: draft ? null : { progress: 62 + ((i * 7) % 30) },
      status: { status: { entity: 'course', value: draft ? 'draft' : 'published' } },
    },
    actions: [
      { kind: 'link', label: draft ? 'Edit' : 'Open', href: '/admin/assessments/builder' },
      { kind: 'link', label: 'Results', href: '/admin/assessments/results' },
    ],
  };
});

const QUESTION_TYPES = [
  'Single choice',
  'Multiple select',
  'True / false',
  'Short answer',
] as const;
const STEMS = [
  'Which extinguisher is used on electrical fires?',
  'What is the first step before servicing a machine?',
  'Select every item of PPE required in the paint shop.',
  'A forklift’s load centre is measured from where?',
  'True or false: you may move a casualty with a suspected spinal injury.',
  'What does a red diamond pictogram on a label warn about?',
  'How often must a harness be inspected?',
  'Who may remove a lockout padlock?',
  'Name the assembly point for Building B.',
  'Which hand signal means “stop” to a crane operator?',
  'What is the maximum safe working load shown on this sling?',
  'Select the correct order for CPR.',
];

const questionRows: DemoRow[] = STEMS.map((stem, i) => {
  const type = pick(QUESTION_TYPES, i);
  return {
    id: `q-${i}`,
    label: stem,
    filterValues: { type, topic: pick(['Fire', 'Machinery', 'PPE', 'First aid'], i) },
    cells: {
      stem: `${stem} (Demo)`,
      type,
      topic: pick(['Fire', 'Machinery', 'PPE', 'First aid'], i),
      used: `${1 + (i % 3)} assessments`,
      correct: { progress: 48 + ((i * 13) % 50) },
      updated: { date: day(-(i * 5)) },
    },
    actions: [
      {
        kind: 'form',
        label: 'Edit',
        form: {
          trigger: 'Edit',
          title: 'Edit question',
          description:
            'Published assessments keep the version they were published with; your edit applies to new versions. Demo: nothing is saved.',
          fields: [
            { kind: 'textarea', id: 'stem', label: 'Question', required: true },
            {
              kind: 'select',
              id: 'type',
              label: 'Type',
              required: true,
              options: QUESTION_TYPES.map((v) => ({ value: v, label: v })),
            },
            { kind: 'textarea', id: 'explain', label: 'Explanation shown after the attempt' },
          ],
          submit: 'Save question',
        },
      },
    ],
  };
});

export const assessmentsScreen: Screen = {
  title: 'Assessments',
  description: 'Build assessments from the question bank, publish versions, and review results.',
  breadcrumbs: [ADMIN, { label: 'Assessments' }],
  permissions: ['assessment.manage', 'attempt.review'],
  spec: {
    actions: [
      newAssessment,
      {
        trigger: 'Add question',
        title: 'Add a question to the bank',
        fields: [
          { kind: 'textarea', id: 'stem', label: 'Question', required: true },
          {
            kind: 'select',
            id: 'type',
            label: 'Type',
            required: true,
            options: QUESTION_TYPES.map((v) => ({ value: v, label: v })),
          },
          { kind: 'text', id: 'topic', label: 'Topic' },
        ],
        submit: 'Add question',
      },
    ],
    kpis: [
      { label: 'Published assessments', value: '5' },
      { label: 'Questions in the bank', value: '146' },
      { label: 'Attempts (30 days)', value: '412' },
      { label: 'First-attempt pass rate', value: '74%' },
    ],
    tabs: [
      {
        id: 'assessments',
        label: 'Assessments',
        sections: [
          {
            kind: 'table',
            table: {
              caption: 'Assessments',
              searchLabel: 'Search assessments',
              columns: [
                { id: 'title', header: 'Assessment', sortable: true },
                { id: 'course', header: 'Used in' },
                { id: 'questions', header: 'Questions', align: 'end' },
                { id: 'pass', header: 'Pass mark' },
                { id: 'version', header: 'Version' },
                { id: 'attempts', header: 'Attempts', align: 'end', sortable: true },
                { id: 'passRate', header: 'Pass rate', sortable: true },
                { id: 'status', header: 'Status' },
              ],
              filters: [
                {
                  id: 'status',
                  label: 'Status',
                  options: options('All statuses', ['Draft', 'Published']),
                },
              ],
              rows: assessmentRows,
              empty: {
                title: 'No assessments yet',
                description: 'Create one, then attach it to a course.',
              },
            },
          },
        ],
      },
      {
        id: 'bank',
        label: 'Question bank',
        sections: [
          {
            kind: 'table',
            table: {
              caption: 'Question bank',
              searchLabel: 'Search questions',
              columns: [
                { id: 'stem', header: 'Question' },
                { id: 'type', header: 'Type' },
                { id: 'topic', header: 'Topic', sortable: true },
                { id: 'used', header: 'Used in' },
                { id: 'correct', header: 'Answered correctly', sortable: true },
                { id: 'updated', header: 'Updated', sortable: true },
              ],
              filters: [
                { id: 'type', label: 'Type', options: options('All types', QUESTION_TYPES) },
                {
                  id: 'topic',
                  label: 'Topic',
                  options: options('All topics', ['Fire', 'Machinery', 'PPE', 'First aid']),
                },
              ],
              rows: questionRows,
              empty: { title: 'No questions match' },
            },
          },
        ],
      },
    ],
  },
};

export const assessmentBuilderScreen: Screen = {
  title: 'Fire Safety Final Check (Demo)',
  description:
    'Draft of version 3. Publishing creates a new version; learners mid-attempt keep theirs.',
  breadcrumbs: [ADMIN, { label: 'Assessments', href: '/admin/assessments' }, { label: 'Builder' }],
  permissions: ['assessment.manage'],
  spec: {
    actions: [
      {
        trigger: 'Publish version 3',
        title: 'Publish version 3?',
        description:
          'Version 3 becomes the one new attempts use. Version 2 stays for attempts already started and for history. Demo: nothing is saved.',
        fields: [
          {
            kind: 'textarea',
            id: 'notes',
            label: 'What changed (for the version history)',
            required: true,
          },
        ],
        submit: 'Publish version 3',
      },
    ],
    sections: [{ kind: 'widget', widget: 'assessment-builder' }],
  },
};

export const assessmentResultsScreen: Screen = {
  title: 'Assessment results',
  description: 'Attempts and scores computed by the server. Short answers wait for review.',
  breadcrumbs: [ADMIN, { label: 'Assessments', href: '/admin/assessments' }, { label: 'Results' }],
  permissions: ['attempt.review', 'assessment.manage'],
  spec: {
    kpis: [
      { label: 'Attempts', value: '186' },
      { label: 'Passed', value: '139' },
      { label: 'Average score', value: '78%' },
      { label: 'Waiting for review', value: '4' },
    ],
    sections: [
      {
        kind: 'table',
        table: {
          caption: 'Attempts',
          searchLabel: 'Search learner',
          columns: [
            { id: 'learner', header: 'Learner', sortable: true },
            { id: 'assessment', header: 'Assessment' },
            { id: 'attempt', header: 'Attempt' },
            { id: 'score', header: 'Score', sortable: true, align: 'end' },
            { id: 'result', header: 'Result' },
            { id: 'submitted', header: 'Submitted', sortable: true },
          ],
          filters: [
            {
              id: 'result',
              label: 'Result',
              options: options('All results', ['Passed', 'Failed', 'Submitted']),
            },
            {
              id: 'assessment',
              label: 'Assessment',
              options: options('All assessments', ASSESSMENTS.slice(0, 4)),
            },
          ],
          rows: Array.from({ length: 24 }, (_, i) => {
            const score = 45 + ((i * 17) % 55);
            const result = i % 8 === 3 ? 'submitted' : score >= 70 ? 'passed' : 'failed';
            const assessment = pick(ASSESSMENTS.slice(0, 4), i);
            return {
              id: `at-${i}`,
              label: `${pick(PEOPLE, i)} — ${assessment}`,
              search: pick(PEOPLE, i),
              filterValues: {
                result:
                  result === 'passed' ? 'Passed' : result === 'failed' ? 'Failed' : 'Submitted',
                assessment,
              },
              cells: {
                learner: pick(PEOPLE, i),
                assessment,
                attempt: `${1 + (i % 3)} of 3`,
                score: result === 'submitted' ? null : `${score}%`,
                result: { status: { entity: 'attempt', value: result } },
                submitted: { dateTime: at(-(i % 12), -i) },
              },
              actions:
                result === 'submitted'
                  ? [
                      {
                        kind: 'form',
                        label: 'Review',
                        form: {
                          trigger: 'Review',
                          title: 'Review short answers',
                          description:
                            'Your marks are recorded with your name; the server then computes the score and the result. Demo: nothing is saved.',
                          fields: [
                            {
                              kind: 'radio',
                              id: 'q4',
                              label:
                                'Question 4: “Name the assembly point for Building B.”  Answer: “Car park C, by the gate” (Demo)',
                              options: [
                                { value: 'correct', label: 'Correct' },
                                { value: 'wrong', label: 'Incorrect' },
                              ],
                            },
                            { kind: 'textarea', id: 'note', label: 'Feedback for the learner' },
                          ],
                          submit: 'Save review',
                        },
                      },
                    ]
                  : [],
            };
          }),
          empty: { title: 'No attempts match' },
        },
      },
    ],
  },
};

/* ---------- #25 Certificates ---------- */

const certRows: DemoRow[] = Array.from({ length: 22 }, (_, i) => {
  const status = (
    ['valid', 'valid', 'valid', 'expired', 'valid', 'revoked', 'superseded', 'valid'] as const
  )[i % 8]!;
  const course = pick(COURSES, i);
  return {
    id: `cert-${i}`,
    label: `${pick(PEOPLE, i + 2)} — ${course}`,
    search: `${pick(PEOPLE, i + 2)} ${course}`,
    filterValues: { status, branch: pick(BRANCHES, i) },
    cells: {
      learner: pick(PEOPLE, i + 2),
      course,
      branch: pick(BRANCHES, i),
      issued: { date: day(-30 - i * 11) },
      expires: i % 4 === 2 ? null : { date: day(335 - i * 11 - (status === 'expired' ? 400 : 0)) },
      verification: { muted: `VL-${(73_000 + i * 389).toString(36).toUpperCase()}-DEMO` },
      status: { status: { entity: 'certificate', value: status } },
    },
    actions:
      status === 'valid'
        ? [
            { kind: 'link', label: 'View', href: '/learn/certificates' },
            {
              kind: 'form',
              label: 'Revoke',
              form: {
                trigger: 'Revoke',
                title: 'Revoke this certificate?',
                description:
                  'The certificate stays in history as Revoked, and its verification page says so from now on. The learner is told. Demo: nothing is saved.',
                fields: [
                  {
                    kind: 'textarea',
                    id: 'reason',
                    label: 'Reason (shown in the audit log, not on the public page)',
                    required: true,
                  },
                ],
                submit: 'Revoke certificate',
              },
            },
          ]
        : status === 'expired'
          ? [
              {
                kind: 'confirm',
                label: 'Reissue',
                title: 'Reissue after recertification?',
                impact:
                  'Issues a new certificate with a new verification ID; the expired one stays in history.',
                confirm: 'Reissue',
              },
            ]
          : [],
  };
});

export const certificatesScreen: Screen = {
  title: 'Certificates',
  description: 'Issued certificates, their templates, and what is about to expire.',
  breadcrumbs: [ADMIN, { label: 'Certificates' }],
  permissions: ['certificate.read'],
  spec: {
    kpis: [
      { label: 'Valid certificates', value: '512' },
      { label: 'Issued this month', value: '47' },
      { label: 'Expiring in 30 days', value: '18' },
      { label: 'Revoked (all time)', value: '3' },
    ],
    tabs: [
      {
        id: 'issued',
        label: 'Issued',
        sections: [
          {
            kind: 'table',
            table: {
              caption: 'Issued certificates',
              searchLabel: 'Search learner, course or verification ID',
              columns: [
                { id: 'learner', header: 'Learner', sortable: true },
                { id: 'course', header: 'Course' },
                { id: 'branch', header: 'Branch' },
                { id: 'issued', header: 'Issued', sortable: true },
                { id: 'expires', header: 'Expires', sortable: true },
                { id: 'verification', header: 'Verification ID' },
                { id: 'status', header: 'Status' },
              ],
              filters: [
                {
                  id: 'status',
                  label: 'Status',
                  options: [
                    { value: 'all', label: 'All statuses' },
                    { value: 'valid', label: 'Valid' },
                    { value: 'expired', label: 'Expired' },
                    { value: 'revoked', label: 'Revoked' },
                    { value: 'superseded', label: 'Superseded' },
                  ],
                },
                { id: 'branch', label: 'Branch', options: options('All branches', BRANCHES) },
              ],
              rows: certRows,
              empty: { title: 'No certificates match' },
            },
          },
        ],
      },
      {
        id: 'expiring',
        label: 'Expiring soon',
        sections: [
          {
            kind: 'table',
            table: {
              caption: 'Certificates expiring in the next 60 days',
              columns: [
                { id: 'learner', header: 'Learner', sortable: true },
                { id: 'course', header: 'Course' },
                { id: 'expires', header: 'Expires', sortable: true },
                { id: 'recert', header: 'Recertification' },
              ],
              rows: Array.from({ length: 8 }, (_, i) => ({
                id: `exp-${i}`,
                label: pick(PEOPLE, i * 2),
                cells: {
                  learner: pick(PEOPLE, i * 2),
                  course: pick(COURSES, i),
                  expires: { date: day(4 + i * 7) },
                  recert:
                    i % 3 === 0
                      ? {
                          status: {
                            entity: 'enrollment',
                            value: 'in_progress',
                            label: 'Refresher in progress',
                          },
                        }
                      : {
                          status: {
                            entity: 'enrollment',
                            value: 'not_started',
                            label: 'Refresher assigned',
                          },
                        },
                },
              })),
              empty: { title: 'Nothing expires in the next 60 days' },
            },
          },
        ],
      },
      {
        id: 'templates',
        label: 'Templates',
        sections: [{ kind: 'widget', widget: 'certificate-template' }],
      },
    ],
  },
};

/* ---------- #26 / #34 Compliance ---------- */

const newRequirement: DemoForm = {
  trigger: 'New requirement',
  title: 'Define a compliance requirement',
  description:
    'Who must hold which course, by when, and for how long it stays valid. Demo: nothing is saved.',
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
      id: 'applies',
      label: 'Applies to',
      options: [
        { value: 'all', label: 'Everyone in the organisation' },
        { value: 'branch', label: 'Selected branches' },
        { value: 'job', label: 'Selected job roles' },
      ],
    },
    {
      kind: 'number',
      id: 'due',
      label: 'Due within (days of joining or of the rule starting)',
      required: true,
    },
    {
      kind: 'number',
      id: 'valid',
      label: 'Valid for (months)',
      help: 'Leave empty if it never expires.',
    },
    {
      kind: 'number',
      id: 'warn',
      label: '“Due soon” warning (days before)',
      help: 'Default 30 days.',
    },
  ],
  submit: 'Create requirement',
};

const REQS = [
  ['Fire Safety Refresher (Demo)', 'Everyone', '12 months', 0.86],
  ['Forklift Operation Basics (Demo)', 'Pune Plant, Chennai Plant', 'Never expires', 0.71],
  ['First Aid Essentials (Demo)', 'Everyone', '12 months', 0.64],
  ['Lockout / Tagout (Demo)', 'Pune Plant', 'Never expires', 0.92],
  ['Chemical Handling (Demo)', 'Maintenance technician (job role)', '24 months', 0.58],
  ['Working at Height (Demo)', 'Maintenance technician (job role)', '12 months', 0.77],
] as const;

export const complianceScreen: Screen = {
  title: 'Compliance',
  description:
    'Required training, who is compliant, and who is due or overdue — computed by the server.',
  breadcrumbs: [ADMIN, { label: 'Compliance' }],
  permissions: ['compliance.read'],
  spec: {
    actions: [newRequirement],
    kpis: [
      {
        label: 'Compliance rate',
        value: '78%',
        helper: 'Compliant records out of all applicable ones',
      },
      { label: 'Compliant', value: '392' },
      { label: 'Due soon', value: '41' },
      { label: 'Overdue', value: '29' },
    ],
    tabs: [
      {
        id: 'status',
        label: 'Status',
        sections: [
          {
            kind: 'bars',
            title: 'Compliance by branch',
            description: 'Compliant records out of all applicable records in each branch.',
            rows: BRANCHES.map((b, i) => {
              const total = [212, 168, 94][i]!;
              const ok = Math.round(total * [0.81, 0.74, 0.79][i]!);
              return {
                label: b,
                value: ok,
                max: total,
                text: `${ok} of ${total} (${Math.round((ok / total) * 100)}%)`,
              };
            }),
          },
          {
            kind: 'table',
            title: 'People who need action',
            table: {
              caption: 'Overdue and due-soon compliance records',
              searchLabel: 'Search learner or course',
              columns: [
                { id: 'learner', header: 'Learner', sortable: true },
                { id: 'branch', header: 'Branch' },
                { id: 'requirement', header: 'Requirement' },
                { id: 'status', header: 'Status', sortable: true },
                { id: 'due', header: 'Due', sortable: true },
              ],
              filters: [
                {
                  id: 'status',
                  label: 'Status',
                  options: [
                    { value: 'all', label: 'Due soon and overdue' },
                    { value: 'overdue', label: 'Overdue' },
                    { value: 'due_soon', label: 'Due soon' },
                  ],
                },
                { id: 'branch', label: 'Branch', options: options('All branches', BRANCHES) },
              ],
              rows: Array.from({ length: 16 }, (_, i) => {
                const status = i % 3 === 0 ? 'overdue' : 'due_soon';
                return {
                  id: `cr-${i}`,
                  label: pick(PEOPLE, i + 5),
                  search: `${pick(PEOPLE, i + 5)} ${REQS[i % REQS.length]![0]}`,
                  filterValues: { status, branch: pick(BRANCHES, i) },
                  cells: {
                    learner: pick(PEOPLE, i + 5),
                    branch: pick(BRANCHES, i),
                    requirement: REQS[i % REQS.length]![0],
                    status: { status: { entity: 'compliance', value: status } },
                    due: { date: day(status === 'overdue' ? -3 - i : 5 + i * 2) },
                  },
                  actions: [
                    {
                      kind: 'confirm',
                      label: 'Remind',
                      title: 'Send a reminder?',
                      impact:
                        'The learner (and their manager, if the tenant setting is on) gets one email.',
                      confirm: 'Send reminder',
                    },
                  ],
                };
              }),
              empty: { title: 'Nobody needs action' },
            },
          },
        ],
      },
      {
        id: 'requirements',
        label: 'Requirements',
        sections: [
          {
            kind: 'table',
            table: {
              caption: 'Compliance requirements',
              columns: [
                { id: 'course', header: 'Course', sortable: true },
                { id: 'applies', header: 'Applies to' },
                { id: 'validity', header: 'Valid for' },
                { id: 'rate', header: 'Compliant', sortable: true },
                { id: 'status', header: 'Status' },
              ],
              rows: REQS.map(([course, applies, validity, rate], i) => ({
                id: `req-${i}`,
                label: course,
                cells: {
                  course,
                  applies,
                  validity,
                  rate: { progress: Math.round(rate * 100) },
                  status: { status: { entity: 'branch', value: 'active' } },
                },
                actions: [
                  {
                    kind: 'form',
                    label: 'Edit',
                    form: {
                      ...newRequirement,
                      title: 'Edit requirement',
                      submit: 'Save requirement',
                    },
                  },
                  {
                    kind: 'confirm',
                    label: 'Retire',
                    title: 'Retire this requirement?',
                    impact:
                      'It stops applying from today. Past compliance records stay in history and in reports for earlier dates.',
                    confirm: 'Retire requirement',
                    destructive: true,
                  },
                ],
              })),
              empty: {
                title: 'No requirements yet',
                description: 'Define the training people must hold.',
              },
            },
          },
        ],
      },
    ],
  },
};

/* ---------- #58 Branch compliance comparison ---------- */

export const branchComparisonScreen: Screen = {
  title: 'Branch comparison',
  description: 'Compliance side by side for each branch in your scope.',
  breadcrumbs: [
    ADMIN,
    { label: 'Reports', href: '/admin/reports' },
    { label: 'Branch comparison' },
  ],
  permissions: ['report.read'],
  spec: {
    sections: [
      {
        kind: 'table',
        table: {
          caption: 'Compliance by branch and requirement',
          columns: [
            { id: 'requirement', header: 'Requirement', sortable: true },
            ...BRANCHES.map((b) => ({ id: b, header: b, sortable: true })),
          ],
          rows: REQS.map(([course], i) => ({
            id: `bc-${i}`,
            label: course,
            cells: {
              requirement: course,
              ...Object.fromEntries(
                BRANCHES.map((b, j) => [
                  b,
                  (i === 3 && j > 0) || (i === 1 && j === 2)
                    ? { status: { entity: 'compliance', value: 'not_applicable' } }
                    : { progress: 55 + ((i * 11 + j * 17) % 45) },
                ]),
              ),
            },
          })),
          empty: { title: 'No requirements in your scope' },
        },
      },
      {
        kind: 'bars',
        title: 'Overall compliance by branch',
        rows: BRANCHES.map((b, i) => {
          const v = [81, 74, 79][i]!;
          return { label: b, value: v, max: 100, text: `${v}%` };
        }),
      },
    ],
  },
};
