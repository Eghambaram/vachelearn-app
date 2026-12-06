import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { notAvailableMetadata } from '@/components/shell/workspace';
import { CurriculumPage } from '@/features/curricula/curriculum-page';
import { LearnerPath } from '@/features/curricula/learner-curricula';
import { COURSE_LIBRARY, CURRICULA, LEARNER_CURRICULA } from '@/mocks/curricula';

// UI-first demo screen (D-150; curricula are D-155 Needs decision).
type Props = { params: Promise<{ curriculumId: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { curriculumId } = await params;
  const c = CURRICULA.find((x) => x.id === curriculumId);
  return (await notAvailableMetadata('/learn/curricula')) ?? { title: c?.name ?? 'Curriculum' };
}

export default async function MyCurriculumPage({ params }: Props) {
  const { curriculumId } = await params;
  const entry = LEARNER_CURRICULA.find((e) => e.curriculumId === curriculumId);
  const c = CURRICULA.find((x) => x.id === curriculumId);
  if (!entry || !c) notFound();
  return (
    <CurriculumPage
      navPath="/learn/curricula"
      permission="enrollment.read"
      title={c.name}
      description={c.objective}
      breadcrumbs={[
        { label: 'Dashboard', href: '/learn' },
        { label: 'My Curriculum', href: '/learn/curricula' },
        { label: c.name },
      ]}
    >
      <LearnerPath entry={entry} curriculum={c} library={COURSE_LIBRARY} />
    </CurriculumPage>
  );
}
