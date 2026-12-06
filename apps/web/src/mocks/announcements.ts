import type { Announcement } from '@/features/learn/announcement-carousel';

/*
 * Sample announcements for the learner home banners (D-150 demo pass). Fictional, marked Demo. The real feature
 * (organisation announcements with a schedule and audience) needs a decision on who publishes them and to whom.
 */
export const DEMO_ANNOUNCEMENTS: readonly Announcement[] = [
  {
    id: 'promo-forklift',
    kind: 'promotion',
    tone: 'brand',
    title: 'New: Forklift Operation Basics (Demo)',
    body: 'Enrol before 20 December and finish in your first week on the floor. Free for every depot and plant team.',
    cta: { label: 'View the course', href: '/learn/catalog' },
  },
  {
    id: 'org-shutdown',
    kind: 'organisation',
    tone: 'dark',
    title: 'Plant shutdown 24–26 December (Demo)',
    body: 'Classroom sessions on those days move online. Your certificates and progress are not affected.',
    cta: { label: 'See my sessions', href: '/learn/sessions' },
  },
  {
    id: 'reminder-fire',
    kind: 'reminder',
    tone: 'accent',
    title: 'Fire safety refresher due this month (Demo)',
    body: 'Keep your site compliant: the yearly refresher takes about 45 minutes and can be done on your phone.',
    cta: { label: 'Go to My learning', href: '/learn/my-learning' },
  },
  {
    id: 'org-sop',
    kind: 'organisation',
    tone: 'info',
    title: 'Updated lockout SOP published (Demo)',
    body: 'Version 4 of the lockout/tagout procedure is in My documents. Read it before your next maintenance shift.',
    cta: { label: 'Open My documents', href: '/learn/documents' },
  },
];
