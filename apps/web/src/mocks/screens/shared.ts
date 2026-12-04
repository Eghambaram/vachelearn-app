/*
 * Sample data shared by the UI-first demo screens (D-150). Fictional people, courses and dates only; every screen shows
 * the Demo badge. Screen copy lives beside its fixture until the screen's real slice moves it to `messages/en.ts`.
 */

export const PEOPLE = [
  'Asha Patel',
  'Ravi Kumar',
  'Meera Iyer',
  'Daniel Brooks',
  'Sofia Martinez',
  'Arjun Nair',
  'Priya Shah',
  'Liam Carter',
  'Fatima Khan',
  'Vikram Rao',
  'Emma Wilson',
  'Karthik Menon',
  'Neha Gupta',
  'Omar Haddad',
  'Lakshmi Reddy',
  'Noah Bennett',
  'Ananya Das',
  'Rahul Verma',
  'Grace Lee',
  'Suresh Pillai',
].map((name) => `${name} (Demo)`);

export const BRANCHES = ['Pune Plant', 'Chennai Plant', 'Houston Depot'] as const;

export const COURSES = [
  'Fire Safety Refresher (Demo)',
  'Forklift Operation Basics (Demo)',
  'First Aid Essentials (Demo)',
  'Lockout / Tagout (Demo)',
  'Chemical Handling (Demo)',
  'Working at Height (Demo)',
  'Quality Inspection Basics (Demo)',
  'New Starter Induction (Demo)',
] as const;

export const GROUPS = [
  'Night shift (Demo)',
  'Maintenance crew (Demo)',
  'New starters (Demo)',
  'Supervisors (Demo)',
];

export const INSTRUCTORS = ['Daniel Brooks (Demo)', 'Meera Iyer (Demo)', 'Omar Haddad (Demo)'];

const DAY = 86_400_000;
/** A fixed "today" so the demo reads the same on every visit. */
const TODAY = Date.UTC(2026, 11, 4, 9, 0);

/** YYYY-MM-DD, `days` from the demo's today. */
export const day = (days: number) => new Date(TODAY + days * DAY).toISOString().slice(0, 10);
/** ISO instant, `days` (and hours) from the demo's today. */
export const at = (days: number, hours = 0) =>
  new Date(TODAY + days * DAY + hours * 3_600_000).toISOString();

export const pick = <T>(list: readonly T[], i: number) => list[i % list.length]!;

export const options = (all: string, values: readonly string[]) => [
  { value: 'all', label: all },
  ...values.map((v) => ({ value: v, label: v })),
];

export const ADMIN = { label: 'Dashboard', href: '/admin' };
export const INSTRUCTOR = { label: 'Dashboard', href: '/instructor' };
export const LEARN = { label: 'Dashboard', href: '/learn' };
export const PLATFORM = { label: 'Dashboard', href: '/platform' };
