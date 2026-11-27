import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { EmptyState } from '@/components/empty-state';
import { ErrorState } from '@/components/error-state';
import { PageHeader } from '@/components/page-header';
import { PermissionDenied } from '@/components/permission-denied';
import { ReloadButton } from '@/components/reload-button';
import { StatusBadge } from '@/components/status-badge';
import { ContentEditor } from '@/features/course-admin/content-editor';
import { CourseSections } from '@/features/course-admin/course-sections';
import { readAdminCourse, readCourseContent } from '@/lib/api/course-admin-server';
import { getSession } from '@/lib/api/session';
import { getMessages } from '@/lib/i18n';

// English only for now (D-028); becomes per-request when a second language is added.
const t = getMessages();
const c = t.courseAdmin;
const cc = t.courseContent;

export const metadata: Metadata = { title: cc.title };

export const dynamic = 'force-dynamic';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Props = {
  params: Promise<{ courseId: string }>;
  searchParams: Promise<{ edit?: string | string[] }>;
};

/**
 * A course draft's content (Slice 3.5b): modules and lessons. Every course reader sees the outline (D-127); only a
 * Tenant Admin changes it (the API decides, per `canEdit`, and checks every change again). A course the caller cannot
 * see is "not found". Demo sessions and demo-content tenants keep the Phase 1 builder.
 */
export default async function CourseContentPage({ params, searchParams }: Props) {
  const { courseId } = await params;
  const { edit } = await searchParams;
  const session = await getSession();
  if (session.demoContent) redirect(`/admin/courses/${encodeURIComponent(courseId)}/build`);
  if (!session.permissions.includes('course.read')) return <PermissionDenied headingLevel="h1" />;

  const back = (
    <Link
      href="/admin/courses"
      className="font-medium text-primary underline-offset-4 hover:underline"
    >
      {c.backToCourses}
    </Link>
  );
  const notFound = (
    <EmptyState
      headingLevel="h1"
      title={c.notFoundTitle}
      description={c.notFoundBody}
      action={back}
    />
  );
  if (!UUID.test(courseId)) return notFound;
  const [course, content] = await Promise.all([
    readAdminCourse(courseId),
    readCourseContent(courseId),
  ]);
  for (const result of [course, content]) {
    if (!result.ok && result.status === 404) return notFound;
    if (!result.ok && result.status === 403) return <PermissionDenied headingLevel="h1" />;
  }
  if (!course.ok || (!content.ok && content.error.code !== 'NO_DRAFT')) {
    const failed = !course.ok ? course : content.ok ? null : content;
    return (
      <ErrorState
        headingLevel="h1"
        requestId={failed && failed.error.requestId !== 'none' ? failed.error.requestId : undefined}
        action={<ReloadButton />}
      />
    );
  }

  const title = course.data.draft?.title ?? c.title;
  const notice =
    course.data.status === 'archived'
      ? cc.archivedReadOnly
      : session.support
        ? t.courseAdmin.errors.supportReadOnly
        : cc.readOnly;
  return (
    <>
      <PageHeader
        title={title}
        description={cc.description}
        meta={
          <span className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <StatusBadge entity="course" status={course.data.status} />
            <span>{c.owner(course.data.owner.displayName)}</span>
          </span>
        }
        breadcrumbs={[
          { label: c.breadcrumb, href: '/admin/courses' },
          { label: title, href: `/admin/courses/${encodeURIComponent(courseId)}` },
          { label: cc.title },
        ]}
      />
      <div className="flex flex-col gap-6">
        <CourseSections courseId={courseId} current="content" />
        {content.ok ? (
          <ContentEditor
            courseId={courseId}
            initial={content.data}
            notice={notice}
            openLesson={typeof edit === 'string' ? edit : undefined}
          />
        ) : (
          <EmptyState headingLevel="h2" title={cc.noDraftTitle} description={cc.noDraftBody} />
        )}
      </div>
    </>
  );
}
