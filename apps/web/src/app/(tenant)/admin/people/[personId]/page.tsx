import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { notAvailableMetadata } from '@/components/shell/workspace';
import { DemoFrame } from '@/features/demo-screens/demo-frame';
import { STEPS, fullName } from '@/features/people-module/shared';
import { UserDetail } from '@/features/people-module/user-detail';
import { PEOPLE, PEOPLE_REFERENCE, auditFor } from '@/mocks/people-module';

// UI-first demo screen (D-150): user details from the PSD (D-156 Needs decision).
type Props = {
  params: Promise<{ personId: string }>;
  searchParams: Promise<{ edit?: string; tab?: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const gated = await notAvailableMetadata('/admin/people');
  if (gated) return gated;
  const { personId } = await params;
  const person = PEOPLE.find((p) => p.id === personId);
  return { title: person ? fullName(person) : 'Person not found' };
}

export default async function PersonPage({ params, searchParams }: Props) {
  const { personId } = await params;
  const { edit, tab } = await searchParams;
  const person = PEOPLE.find((p) => p.id === personId);
  if (!person) notFound();
  const tabs = [...STEPS.map((s) => s.id), 'audit'] as string[];
  const wanted = edit ?? tab;
  const initialTab = wanted && tabs.includes(wanted) ? wanted : 'basic';
  return (
    <DemoFrame
      navPath="/admin/people"
      permission="role.assign"
      title={fullName(person)}
      description="User details. Edit any section on its own."
      breadcrumbs={[
        { label: 'Dashboard', href: '/admin' },
        { label: 'Directory', href: '/admin/people' },
        { label: fullName(person) },
      ]}
    >
      <UserDetail
        person={person}
        reference={PEOPLE_REFERENCE}
        people={PEOPLE}
        audit={auditFor(person)}
        initialTab={initialTab}
        startEditing={Boolean(edit)}
      />
    </DemoFrame>
  );
}
