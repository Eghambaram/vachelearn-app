import type { Metadata } from 'next';
import { KpiCard } from '@/components/kpi-card';
import { notAvailableMetadata } from '@/components/shell/workspace';
import { CurriculumLibrary } from '@/features/curricula/curriculum-library';
import { CurriculumPage } from '@/features/curricula/curriculum-page';
import { COURSE_LIBRARY, CURRICULA } from '@/mocks/curricula';

// UI-first demo screen (D-150; curricula are D-155 Needs decision).
export async function generateMetadata(): Promise<Metadata> {
  return (await notAvailableMetadata('/admin/curricula')) ?? { title: 'Curriculum' };
}

export default function CurriculaPage() {
  const published = CURRICULA.filter((c) => c.status === 'published');
  const reused = COURSE_LIBRARY.filter(
    (course) => CURRICULA.filter((c) => c.steps.some((s) => s.courseId === course.id)).length > 1,
  ).length;
  return (
    <CurriculumPage
      navPath="/admin/curricula"
      permission="assignment.create"
      title="Curriculum"
      description="Structured paths of courses for one objective, such as onboarding or operator certification."
      breadcrumbs={[{ label: 'Dashboard', href: '/admin' }, { label: 'Curriculum' }]}
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Published curriculums"
          value={String(published.length)}
          helper={`${CURRICULA.length - published.length} draft`}
        />
        <KpiCard
          label="Learners enrolled"
          value={String(CURRICULA.reduce((s, c) => s + c.enrolled, 0))}
          helper="Across all curriculums"
        />
        <KpiCard
          label="Courses reused"
          value={String(reused)}
          helper="In two or more curriculums"
        />
        <KpiCard label="Average completion" value="68%" helper="Published curriculums" />
      </div>
      <CurriculumLibrary curricula={CURRICULA} library={COURSE_LIBRARY} />
    </CurriculumPage>
  );
}
