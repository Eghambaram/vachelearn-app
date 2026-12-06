import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { DemoBadge } from '@/components/demo-badge';
import { PermissionDenied } from '@/components/permission-denied';
import { EmptyState } from '@/components/empty-state';
import { ErrorState } from '@/components/error-state';
import { PageHeader } from '@/components/page-header';
import { ReloadButton } from '@/components/reload-button';
import { Button } from '@/components/ui/button';
import { EnrolButton } from '@/features/catalog/enrol-button';
import { CatalogCourseDetailView } from '@/features/catalog/catalog-course-detail';
import { catalogAddress, catalogFiltersFrom } from '@/features/catalog/catalog-query';
import { CourseOverview } from '@/features/catalog/course-overview';
import { ShareCourse } from '@/features/catalog/share-course';
import { getCatalogCourse } from '@/lib/api/catalog';
import { readCatalogCourse } from '@/lib/api/catalog-courses-server';
import { getSession } from '@/lib/api/session';
import { getMessages } from '@/lib/i18n';

// English only for now (D-028); becomes per-request when a second language is added.
const t = getMessages();
const c = t.catalog;

type Props = {
  params: Promise<{ courseId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export const dynamic = 'force-dynamic';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { courseId } = await params;
  const session = await getSession().catch(() => null);
  if (session?.demoContent) {
    const course = await getCatalogCourse(courseId).catch(() => null);
    return { title: course?.ok ? course.data.title : c.title };
  }
  // The real catalog: the course title when visible; Next de-duplicates the page's identical read.
  if (!UUID.test(courseId)) return { title: t.courseCatalog.title };
  const course = await readCatalogCourse(courseId).catch(() => null);
  return { title: course?.ok ? course.data.title : t.courseCatalog.title };
}

/**
 * A catalog course (UI spec #4; Slice 3.7b; D-145): marketing fields and the outline; no Enrol until D-046. A course
 * that is not visible — or not a course id — is "not in the catalog" (404 from the API, never a hint).
 */
export default async function CatalogCoursePage({ params, searchParams }: Props) {
  const { courseId } = await params;
  // The list's filters came with the link; only allowlisted values go back into it (UX M5).
  const back = catalogAddress('/learn/catalog', catalogFiltersFrom(await searchParams));
  const session = await getSession();
  if (session.demoContent) return <DemoCourse courseId={courseId} />;
  if (!session.permissions.includes('catalog.browse'))
    return <PermissionDenied headingLevel="h1" />;
  const result = UUID.test(courseId) ? await readCatalogCourse(courseId) : null;
  if (!result || (!result.ok && result.status === 404)) {
    return (
      <>
        <BackLink href={back} />
        <EmptyState
          headingLevel="h1"
          title={t.courseCatalog.notFoundTitle}
          description={t.courseCatalog.notFoundBody}
        />
      </>
    );
  }
  if (!result.ok && result.status === 403) return <PermissionDenied headingLevel="h1" />;
  if (!result.ok) {
    return (
      <ErrorState
        headingLevel="h1"
        requestId={result.error.requestId !== 'none' ? result.error.requestId : undefined}
        action={<ReloadButton />}
      />
    );
  }
  const course = result.data;
  return (
    <>
      <BackLink href={back} />
      <PageHeader title={course.title} description={course.summary ?? undefined} />
      <CatalogCourseDetailView course={course} />
    </>
  );
}

function BackLink({ href }: { href: string }) {
  return (
    <Link
      href={href}
      className="flex min-h-6 w-fit items-center gap-1.5 rounded-lg text-sm font-medium text-muted-foreground hover:text-foreground"
    >
      <ArrowLeft aria-hidden="true" className="size-4" />
      {t.courseCatalog.backToCatalog}
    </Link>
  );
}

/** The Phase 1 sample course page (D-110), unchanged. */
async function DemoCourse({ courseId }: { courseId: string }) {
  const result = await getCatalogCourse(courseId);
  if (!result.ok) {
    if (result.status === 404) notFound();
    return <PermissionDenied headingLevel="h1" />;
  }
  const course = result.data;
  const action = course.enrollment ? (
    <Button asChild size="lg" className="w-full">
      <Link href={`/learn/courses/${course.enrollment.id}`}>
        {c.continue}
        <ArrowRight aria-hidden="true" />
      </Link>
    </Button>
  ) : course.canSelfEnrol ? (
    <div className="flex flex-col gap-2">
      <EnrolButton courseId={course.id} />
      <p className="text-xs text-muted-foreground">{c.demoEnrolNote}</p>
    </div>
  ) : (
    <p className="text-sm text-muted-foreground">{c.selfEnrolOnly}</p>
  );
  return (
    <>
      <Link
        href="/learn/catalog"
        className="flex w-fit items-center gap-1.5 rounded-lg text-sm font-medium text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft aria-hidden="true" className="size-4" />
        {c.backToCatalog}
      </Link>
      <CourseOverview
        course={course}
        action={action}
        badge={<DemoBadge />}
        share={
          <ShareCourse
            path={`/learn/catalog/${encodeURIComponent(course.id)}`}
            title={course.title}
            audience="members"
          />
        }
      />
    </>
  );
}
