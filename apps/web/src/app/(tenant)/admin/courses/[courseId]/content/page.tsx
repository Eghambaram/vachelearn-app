import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { EmptyState } from '@/components/empty-state';
import { ErrorState } from '@/components/error-state';
import { PageHeader } from '@/components/page-header';
import { PermissionDenied } from '@/components/permission-denied';
import { ReloadButton } from '@/components/reload-button';
import { FocusedNotice } from '@/components/focused-notice';
import { ContentEditor } from '@/features/course-admin/content-editor';
import { PublishedVersionNotice } from '@/features/course-admin/course-publishing';
import { courseArrivalNotice } from '@/features/course-admin/messages';
import { CourseHeaderMeta, CourseSections } from '@/features/course-admin/course-sections';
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
  searchParams: Promise<{
    edit?: string | string[];
    notice?: string | string[];
    refused?: string | string[];
  }>;
};

/**
 * A course draft's content (Slice 3.5b): modules and lessons. Every course reader sees the outline (D-127); only a
 * Tenant Admin changes it (the API decides, per `canEdit`, and checks every change again). A course the caller cannot
 * see is "not found". Demo sessions and demo-content tenants keep the Phase 1 builder.
 */
export default async function CourseContentPage({ params, searchParams }: Props) {
  const { courseId } = await params;
  const query = await searchParams;
  const { edit } = query;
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

  const title = course.data.title;
  const published = content.ok && content.data.source.status === 'published';
  const arrival = courseArrivalNotice(query, course.data);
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
        meta={<CourseHeaderMeta course={course.data} />}
        breadcrumbs={[
          { label: c.breadcrumb, href: '/admin/courses' },
          { label: title, href: `/admin/courses/${encodeURIComponent(courseId)}` },
          { label: cc.title },
        ]}
      />
      <div className="flex flex-col gap-6">
        <CourseSections courseId={courseId} current="content" />
        {arrival ? (
          <FocusedNotice key={arrival.message} message={arrival.message} tone={arrival.tone} />
        ) : null}
        {published ? (
          <PublishedVersionNotice
            course={course.data}
            returnTo={`/admin/courses/${encodeURIComponent(courseId)}/content`}
          />
        ) : null}
        {content.ok ? (
          <ContentEditor
            courseId={courseId}
            initial={content.data}
            // With no draft, the notice above names the published version; this line only says read-only.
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
