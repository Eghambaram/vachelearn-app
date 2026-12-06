import type { Metadata } from 'next';
import { notAvailableMetadata } from '@/components/shell/workspace';
import { CurriculumPage } from '@/features/curricula/curriculum-page';
import { LearnerCurriculaList } from '@/features/curricula/learner-curricula';
import { COURSE_LIBRARY, CURRICULA, LEARNER_CURRICULA } from '@/mocks/curricula';

// UI-first demo screen (D-150; curricula are D-155 Needs decision).
export async function generateMetadata(): Promise<Metadata> {
  return (await notAvailableMetadata('/learn/curricula')) ?? { title: 'My Curriculum' };
}

export default function MyCurriculaPage() {
  return (
    <CurriculumPage
      navPath="/learn/curricula"
      permission="enrollment.read"
      title="My Curriculum"
      description="Learning paths assigned to you. Each one is a set of courses towards one goal."
      breadcrumbs={[{ label: 'Dashboard', href: '/learn' }, { label: 'My Curriculum' }]}
    >
      <LearnerCurriculaList
        entries={LEARNER_CURRICULA}
        curricula={CURRICULA}
        library={COURSE_LIBRARY}
      />
    </CurriculumPage>
  );
}
