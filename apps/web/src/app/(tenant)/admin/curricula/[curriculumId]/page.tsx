import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { StatusBadge } from '@/components/status-badge';
import { notAvailableMetadata } from '@/components/shell/workspace';
import { CurriculumBuilder } from '@/features/curricula/curriculum-builder';
import { CurriculumPage } from '@/features/curricula/curriculum-page';
import { COURSE_LIBRARY, CURRICULA, CURRICULUM_LEARNERS } from '@/mocks/curricula';

// UI-first demo screen (D-150; curricula are D-155 Needs decision).
type Props = { params: Promise<{ curriculumId: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { curriculumId } = await params;
  const c = CURRICULA.find((x) => x.id === curriculumId);
  return (await notAvailableMetadata('/admin/curricula')) ?? { title: c?.name ?? 'Curriculum' };
}

export default async function CurriculumDetailPage({ params }: Props) {
  const { curriculumId } = await params;
  const c = CURRICULA.find((x) => x.id === curriculumId);
  if (!c) notFound();
  const usage = Object.fromEntries(
    COURSE_LIBRARY.map((course) => [
      course.id,
      CURRICULA.filter((x) => x.steps.some((s) => s.courseId === course.id)).length,
    ]),
  );
  return (
    <CurriculumPage
      navPath="/admin/curricula"
      permission="assignment.create"
      title={c.name}
      description={c.objective}
      breadcrumbs={[
        { label: 'Dashboard', href: '/admin' },
        { label: 'Curriculum', href: '/admin/curricula' },
        { label: c.name },
      ]}
    >
      <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
        <StatusBadge entity="course" status={c.status} />
        Version {c.version} · {c.enrolled} learners enrolled
      </p>
      <CurriculumBuilder
        curriculum={c}
        library={COURSE_LIBRARY}
        usage={usage}
        learners={c.enrolled > 0 ? CURRICULUM_LEARNERS.slice(0, Math.min(6, c.enrolled)) : []}
      />
    </CurriculumPage>
  );
}
