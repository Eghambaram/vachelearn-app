import type { DemoPageProps } from '@/features/demo-screens/demo-page';
import type { DemoForm, DemoRow } from '@/features/demo-screens/types';
import {
  ADMIN,
  BRANCHES,
  COURSES,
  INSTRUCTOR,
  INSTRUCTORS,
  LEARN,
  PEOPLE,
  at,
  day,
  options,
  pick,
} from './shared';

type Screen = Omit<DemoPageProps, 'navPath'>;

const VENUES = [
  'Training Room 1, Pune (Demo)',
  'Workshop Bay, Chennai (Demo)',
  'Online — video call (Demo)',
  'Yard, Houston (Demo)',
];

const sessionForm: DemoForm = {
  trigger: 'New session',
  title: 'Schedule a classroom session',
  description:
    'Times are entered in the venue’s time zone and stored in UTC. Demo: nothing is saved.',
  fields: [
    {
      kind: 'select',
      id: 'course',
      label: 'Course',
      required: true,
      options: COURSES.map((c) => ({ value: c, label: c })),
    },
    { kind: 'date', id: 'date', label: 'Date', required: true },
    {
      kind: 'text',
      id: 'time',
      label: 'Start and end time',
      placeholder: '09:30–12:30',
      required: true,
    },
    {
      kind: 'select',
      id: 'venue',
      label: 'Venue',
      required: true,
      options: VENUES.map((v) => ({ value: v, label: v })),
    },
    {
      kind: 'select',
      id: 'instructor',
      label: 'Instructor',
      required: true,
      options: INSTRUCTORS.map((v) => ({ value: v, label: v })),
    },
    { kind: 'number', id: 'capacity', label: 'Seats', required: true },
    { kind: 'checkbox', id: 'waitlist', label: 'Keep a waiting list when it is full' },
  ],
  submit: 'Schedule session',
};

function sessionRows(hrefBase: string, mine: boolean): DemoRow[] {
  return Array.from({ length: mine ? 7 : 12 }, (_, i) => {
    const status = i === 4 ? 'cancelled' : i >= 8 || (mine && i >= 5) ? 'completed' : 'scheduled';
    const offset = status === 'completed' ? -(i * 3) : 2 + i * 4;
    const seats = 12 + (i % 3) * 4;
    const booked = Math.min(seats, 6 + ((i * 5) % 14));
    const course = pick(COURSES, i + 1);
    return {
      id: `cs-${i}`,
      label: `${course}, ${day(offset)}`,
      search: `${course} ${pick(VENUES, i)}`,
      filterValues: { status, branch: pick(BRANCHES, i) },
      cells: {
        session: { link: { href: `${hrefBase}/cs-${i}`, label: course } },
        when: { dateTime: at(offset, 0.5 + (i % 3)) },
        venue: pick(VENUES, i),
        instructor: pick(INSTRUCTORS, i),
        seats: `${booked} / ${seats}${booked === seats ? ' · 3 waiting' : ''}`,
        status: { status: { entity: 'session', value: status } },
      },
      actions:
        status === 'scheduled'
          ? [
              { kind: 'link', label: mine ? 'Roster' : 'Open', href: `${hrefBase}/cs-${i}` },
              ...(mine
                ? []
                : [
                    {
                      kind: 'confirm' as const,
                      label: 'Cancel',
                      title: 'Cancel this session?',
                      impact:
                        'Everyone registered is told by email and their registrations are cancelled. Attendance already recorded is kept.',
                      confirm: 'Cancel session',
                      destructive: true,
                    },
                  ]),
            ]
          : [{ kind: 'link', label: 'Attendance', href: `${hrefBase}/cs-${i}` }],
    };
  });
}

const sessionColumns = [
  { id: 'session', header: 'Course', sortable: true },
  { id: 'when', header: 'When', sortable: true },
  { id: 'venue', header: 'Venue' },
  { id: 'instructor', header: 'Instructor' },
  { id: 'seats', header: 'Registered' },
  { id: 'status', header: 'Status' },
];

const sessionFilters = [
  {
    id: 'status',
    label: 'Status',
    options: [
      { value: 'all', label: 'All statuses' },
      { value: 'scheduled', label: 'Scheduled' },
      { value: 'completed', label: 'Completed' },
      { value: 'cancelled', label: 'Cancelled' },
    ],
  },
  { id: 'branch', label: 'Branch', options: options('All branches', BRANCHES) },
];

export const classroomScreen: Screen = {
  title: 'Classroom sessions',
  description: 'Instructor-led sessions, their rosters and attendance.',
  breadcrumbs: [ADMIN, { label: 'Classroom sessions' }],
  permissions: ['class_session.manage', 'attendance.record'],
  spec: {
    actions: [sessionForm],
    kpis: [
      { label: 'Upcoming sessions', value: '7' },
      { label: 'Seats booked', value: '96 of 124' },
      { label: 'Attendance rate', value: '91%', helper: 'Present or late, last 90 days' },
      { label: 'On waiting lists', value: '9' },
    ],
    sections: [
      {
        kind: 'table',
        table: {
          caption: 'Classroom sessions',
          searchLabel: 'Search course or venue',
          columns: sessionColumns,
          filters: sessionFilters,
          rows: sessionRows('/admin/classroom', false),
          empty: { title: 'No sessions match' },
        },
      },
    ],
  },
};

export function sessionDetailScreen(base: 'admin' | 'instructor'): Screen {
  const home = base === 'admin' ? ADMIN : INSTRUCTOR;
  const list =
    base === 'admin'
      ? { label: 'Classroom sessions', href: '/admin/classroom' }
      : { label: 'Sessions', href: '/instructor/sessions' };
  return {
    title: 'Forklift Operation Basics (Demo) — practical',
    description:
      'Tue 8 Dec 2026, 09:30–12:30 IST · Workshop Bay, Chennai (Demo) · Daniel Brooks (Demo)',
    breadcrumbs: [home, list, { label: 'Session' }],
    permissions: ['attendance.record', 'class_session.manage'],
    spec: {
      kpis: [
        { label: 'Registered', value: '14 of 16' },
        { label: 'Waiting list', value: '2' },
        { label: 'Attendance recorded', value: '0 of 14' },
      ],
      sections: [
        {
          kind: 'callout',
          tone: 'info',
          title: 'Attendance is part of the learner’s record',
          body: 'Each mark is saved with your name and the time. Changing a mark later keeps the earlier one in history with your reason.',
        },
        { kind: 'widget', widget: 'attendance-sheet' },
      ],
    },
  };
}

/* ---------- Instructor workspace (#35–38) ---------- */

export const instructorDashboardScreen: Screen = {
  title: 'Instructor dashboard',
  description: 'Your next sessions, attendance to record and results to review.',
  breadcrumbs: [{ label: 'Dashboard' }],
  spec: {
    kpis: [
      { label: 'Sessions this week', value: '3' },
      { label: 'Learners this week', value: '38' },
      { label: 'Attendance to record', value: '1 session' },
      { label: 'Answers to review', value: '4' },
    ],
    sections: [
      {
        kind: 'cards',
        title: 'Coming up',
        items: [
          {
            title: 'Forklift Operation Basics (Demo) — practical',
            body: 'Tue 8 Dec, 09:30–12:30 · Workshop Bay, Chennai · 14 registered',
            meta: { status: { entity: 'session', value: 'scheduled' } },
            href: '/instructor/sessions/cs-0',
            actions: [{ kind: 'link', label: 'Open roster', href: '/instructor/sessions/cs-0' }],
          },
          {
            title: 'First Aid Essentials (Demo) — hands-on CPR',
            body: 'Thu 10 Dec, 14:00–17:00 · Training Room 1, Pune · 12 registered',
            meta: { status: { entity: 'session', value: 'scheduled' } },
            href: '/instructor/sessions/cs-1',
            actions: [{ kind: 'link', label: 'Open roster', href: '/instructor/sessions/cs-1' }],
          },
          {
            title: 'Working at Height (Demo) — harness check',
            body: 'Fri 11 Dec, 10:00–12:00 · Yard, Houston · 9 registered',
            meta: { status: { entity: 'session', value: 'scheduled' } },
            href: '/instructor/sessions/cs-2',
            actions: [{ kind: 'link', label: 'Open roster', href: '/instructor/sessions/cs-2' }],
          },
        ],
      },
      {
        kind: 'steps',
        title: 'Needs your attention',
        items: [
          {
            title: 'Record attendance: Chemical Handling (Demo), 2 Dec',
            description: '11 learners waiting for their attendance mark.',
            status: { status: { entity: 'job', value: 'queued', label: 'To do' } },
          },
          {
            title: 'Review 4 short answers: Fire Safety Final Check (Demo)',
            description: 'Learners see their result after your review.',
            status: { status: { entity: 'job', value: 'queued', label: 'To do' } },
          },
        ],
      },
    ],
  },
};

export const instructorSessionsScreen: Screen = {
  title: 'Sessions',
  description: 'Sessions you teach. Open one to see the roster and record attendance.',
  breadcrumbs: [INSTRUCTOR, { label: 'Sessions' }],
  permissions: ['attendance.record'],
  spec: {
    sections: [
      {
        kind: 'table',
        table: {
          caption: 'My sessions',
          searchLabel: 'Search course or venue',
          columns: sessionColumns.filter((c) => c.id !== 'instructor'),
          filters: sessionFilters.slice(0, 1),
          rows: sessionRows('/instructor/sessions', true),
          empty: { title: 'No sessions assigned to you' },
        },
      },
    ],
  },
};

export const instructorCoursesScreen: Screen = {
  title: 'My courses',
  description:
    'Courses linked to sessions you teach. Viewing only; course editing stays with the course owners.',
  breadcrumbs: [INSTRUCTOR, { label: 'Courses' }],
  spec: {
    sections: [
      {
        kind: 'callout',
        tone: 'info',
        title: 'Editing is off for instructors',
        body: 'Whether instructors may edit the courses they teach is an open decision for the product owner (permission matrix note). Until then you can preview content and see learner progress.',
      },
      {
        kind: 'cards',
        items: COURSES.slice(0, 5).map((c, i) => ({
          title: c,
          body: `${2 + (i % 3)} upcoming sessions · ${18 + i * 7} learners enrolled · version ${1 + (i % 2)}`,
          meta: { status: { entity: 'course', value: 'published' } },
          actions: [{ kind: 'link', label: 'Preview', href: '/admin/courses' }],
        })),
      },
    ],
  },
};

export const instructorResultsScreen: Screen = {
  title: 'Results',
  description: 'Assessment results and progress for learners in your sessions.',
  breadcrumbs: [INSTRUCTOR, { label: 'Results' }],
  permissions: ['attempt.review'],
  spec: {
    kpis: [
      { label: 'Your learners', value: '38' },
      { label: 'Passed', value: '29' },
      { label: 'Waiting for review', value: '4' },
    ],
    sections: [
      {
        kind: 'table',
        table: {
          caption: 'Learner results',
          searchLabel: 'Search learner',
          columns: [
            { id: 'learner', header: 'Learner', sortable: true },
            { id: 'course', header: 'Course' },
            { id: 'progress', header: 'Progress', sortable: true },
            { id: 'attendance', header: 'Attendance' },
            { id: 'result', header: 'Assessment' },
          ],
          filters: [
            {
              id: 'result',
              label: 'Assessment',
              options: options('All results', ['Passed', 'Failed', 'Submitted', 'In Progress']),
            },
          ],
          rows: Array.from({ length: 16 }, (_, i) => {
            const result = (['passed', 'failed', 'submitted', 'passed', 'in_progress'] as const)[
              i % 5
            ]!;
            const att = (['present', 'late', 'present', 'absent', 'excused'] as const)[i % 5]!;
            return {
              id: `ir-${i}`,
              label: pick(PEOPLE, i + 3),
              filterValues: {
                result: {
                  passed: 'Passed',
                  failed: 'Failed',
                  submitted: 'Submitted',
                  in_progress: 'In Progress',
                }[result],
              },
              cells: {
                learner: pick(PEOPLE, i + 3),
                course: pick(COURSES, i % 3),
                progress: { progress: result === 'in_progress' ? 45 : 100 },
                attendance: { status: { entity: 'attendance', value: att } },
                result: { status: { entity: 'attempt', value: result } },
              },
              actions:
                result === 'submitted'
                  ? [{ kind: 'link', label: 'Review', href: '/admin/assessments/results' }]
                  : [],
            };
          }),
          empty: { title: 'No results yet' },
        },
      },
    ],
  },
};

/* ---------- Learner: classroom sessions (#44) ---------- */

export const learnerSessionsScreen: Screen = {
  title: 'Classroom sessions',
  description: 'Sessions you can register for, and the ones you are booked on.',
  breadcrumbs: [LEARN, { label: 'Classroom sessions' }],
  spec: {
    tabs: [
      {
        id: 'booked',
        label: 'My bookings',
        sections: [
          {
            kind: 'cards',
            items: [
              {
                title: 'Forklift Operation Basics (Demo) — practical',
                body: 'Tue 8 Dec 2026, 09:30–12:30 IST · Workshop Bay, Chennai (Demo) · with Daniel Brooks (Demo)',
                meta: { status: { entity: 'session', value: 'scheduled', label: 'Registered' } },
                actions: [
                  {
                    kind: 'confirm',
                    label: 'Cancel my place',
                    title: 'Cancel your place?',
                    impact:
                      'Your seat goes to the next person on the waiting list. You can register again if seats are free.',
                    confirm: 'Cancel my place',
                    destructive: true,
                  },
                ],
              },
              {
                title: 'Chemical Handling (Demo) — spill drill',
                body: 'Wed 2 Dec 2026 · attended',
                meta: { status: { entity: 'attendance', value: 'present' } },
              },
            ],
          },
        ],
      },
      {
        id: 'available',
        label: 'Available',
        sections: [
          {
            kind: 'cards',
            items: [0, 1, 2, 3].map((i) => ({
              title: `${pick(COURSES, i + 2)} — session`,
              body: `${day(5 + i * 6)} · ${pick(VENUES, i)} · ${i === 2 ? 'Full — waiting list open' : `${3 + i} seats left`}`,
              meta: { status: { entity: 'session', value: 'scheduled' } },
              actions: [
                i === 2
                  ? {
                      kind: 'confirm' as const,
                      label: 'Join waiting list',
                      title: 'Join the waiting list?',
                      impact:
                        'You are told by email if a seat frees up; you are registered automatically.',
                      confirm: 'Join waiting list',
                    }
                  : {
                      kind: 'confirm' as const,
                      label: 'Register',
                      title: 'Register for this session?',
                      impact:
                        'You get a calendar invitation by email. Cancel from My bookings if you cannot attend.',
                      confirm: 'Register',
                    },
              ],
            })),
          },
        ],
      },
    ],
  },
};
