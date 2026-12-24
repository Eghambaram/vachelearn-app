import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { notAvailableMetadata } from '@/components/shell/workspace';
import { DemoFrame } from '@/features/demo-screens/demo-frame';
import { MASTER_META } from '@/features/people-module/shared';
import { SETUP_SECTIONS, SetupNav } from '@/features/people-module/setup-nav';
import {
  BUSINESS_BRANCHES,
  DEPARTMENTS,
  JOB_ROLES,
  JOB_TITLES,
  ORGANIZATIONS,
  ORG_FIELDS,
  USER_FIELDS,
  USER_TYPES,
} from '@/mocks/people-module';

// UI-first demo screen (D-150): the PSD's People master data (D-156 Needs decision).
export async function generateMetadata(): Promise<Metadata> {
  return (await notAvailableMetadata('/admin/people-setup')) ?? { title: 'People setup' };
}

const COUNTS: Record<string, { total: number; active: number; text: string }> = {
  'business-branches': {
    total: BUSINESS_BRANCHES.length,
    active: BUSINESS_BRANCHES.filter((r) => r.status === 'active').length,
    text: MASTER_META['business-branches'].intro,
  },
  organizations: {
    total: ORGANIZATIONS.length,
    active: ORGANIZATIONS.filter((r) => r.status === 'active').length,
    text: 'Your company structure as a hierarchy: plants, divisions and partner companies.',
  },
  departments: {
    total: DEPARTMENTS.length,
    active: DEPARTMENTS.filter((r) => r.status === 'active').length,
    text: MASTER_META.departments.intro,
  },
  'job-roles': {
    total: JOB_ROLES.length,
    active: JOB_ROLES.filter((r) => r.status === 'active').length,
    text: MASTER_META['job-roles'].intro,
  },
  'job-titles': {
    total: JOB_TITLES.length,
    active: JOB_TITLES.filter((r) => r.status === 'active').length,
    text: MASTER_META['job-titles'].intro,
  },
  'user-types': {
    total: USER_TYPES.length,
    active: USER_TYPES.filter((r) => r.status === 'active').length,
    text: MASTER_META['user-types'].intro,
  },
  'custom-fields': {
    total: USER_FIELDS.length + ORG_FIELDS.length,
    active:
      USER_FIELDS.filter((f) => f.visible).length + ORG_FIELDS.filter((f) => f.visible).length,
    text: 'Ten user fields and five organization fields with your own labels.',
  },
};

export default function PeopleSetupPage() {
  return (
    <DemoFrame
      navPath="/admin/people-setup"
      permission="reference_data.manage"
      title="People setup"
      description="The lists people are described with. Set them up once; they are offered in the user form and in filters."
      breadcrumbs={[{ label: 'Dashboard', href: '/admin' }, { label: 'People setup' }]}
    >
      <SetupNav current={null} />
      <ol className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {SETUP_SECTIONS.map((s, i) => {
          const c = COUNTS[s.id]!;
          return (
            <li key={s.id}>
              <article className="group relative flex h-full flex-col gap-3 rounded-2xl border bg-card p-5 shadow-sm focus-within:ring-2 focus-within:ring-ring hover:shadow-md">
                <span className="text-xs font-medium text-muted-foreground">Step {i + 1}</span>
                <h2 className="font-semibold">
                  <Link
                    href={`/admin/people-setup/${s.id}`}
                    className="outline-hidden after:absolute after:inset-0"
                  >
                    {s.label}
                  </Link>
                </h2>
                <p className="text-sm text-muted-foreground">{c.text}</p>
                <p className="mt-auto flex items-center justify-between text-sm">
                  <span>
                    <span className="font-semibold tabular-nums">{c.total}</span>{' '}
                    {s.id === 'custom-fields' ? 'fields' : 'records'} ·{' '}
                    <span className="tabular-nums">{c.active}</span>{' '}
                    {s.id === 'custom-fields' ? 'visible' : 'active'}
                  </span>
                  <ArrowRight aria-hidden="true" className="size-4 text-primary" />
                </p>
              </article>
            </li>
          );
        })}
      </ol>
      <p className="text-sm text-muted-foreground">
        Suggested order: business branches, then organizations under them, then the HR lists. People
        can then be created in the{' '}
        <Link href="/admin/people" className="text-primary underline-offset-4 hover:underline">
          Directory
        </Link>
        .
      </p>
    </DemoFrame>
  );
}
