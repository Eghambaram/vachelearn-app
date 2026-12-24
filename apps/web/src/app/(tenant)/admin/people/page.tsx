import type { Metadata } from 'next';
import { KpiCard } from '@/components/kpi-card';
import { notAvailableMetadata } from '@/components/shell/workspace';
import { DemoFrame } from '@/features/demo-screens/demo-frame';
import { PeopleDirectory } from '@/features/people-module/people-directory';
import { PEOPLE, PEOPLE_REFERENCE } from '@/mocks/people-module';

// UI-first demo screen (D-150) of the client's People module PSD (D-156 Needs decision).
export async function generateMetadata(): Promise<Metadata> {
  return (await notAvailableMetadata('/admin/people')) ?? { title: 'Directory' };
}

export default function PeopleDirectoryPage() {
  const count = (s: string) => PEOPLE.filter((p) => p.status === s).length;
  return (
    <DemoFrame
      navPath="/admin/people"
      permission="role.assign"
      title="Directory"
      description="Everyone in your organisation with their HR profile, organization and LMS roles."
      breadcrumbs={[{ label: 'Dashboard', href: '/admin' }, { label: 'Directory' }]}
    >
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <KpiCard label="People" value={String(PEOPLE.length)} helper="All statuses" />
        <KpiCard label="Active" value={String(count('active'))} helper="Can sign in" />
        <KpiCard label="Draft" value={String(count('draft'))} helper="Profile not finished" />
        <KpiCard label="Suspended" value={String(count('suspended'))} helper="History kept" />
      </div>
      <PeopleDirectory people={PEOPLE} reference={PEOPLE_REFERENCE} />
    </DemoFrame>
  );
}
