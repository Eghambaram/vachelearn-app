import type * as React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { EmptyState } from '@/components/empty-state';
import { ErrorState } from '@/components/error-state';
import { PageHeader } from '@/components/page-header';
import { PermissionDenied } from '@/components/permission-denied';
import { ReloadButton } from '@/components/reload-button';
import { FocusedNotice } from '@/components/focused-notice';
import { CoursePreview, previewOrder } from '@/features/course-admin/course-preview';
import { PublishedVersionNotice } from '@/features/course-admin/course-publishing';
import { courseArrivalNotice, withParam } from '@/features/course-admin/messages';
import { CourseHeaderMeta, CourseSections } from '@/features/course-admin/course-sections';
import {
  readAdminCourse,
  readCourseContent,
  readLessonDetail,
} from '@/lib/api/course-admin-server';
import { getSession } from '@/lib/api/session';
import { getMessages } from '@/lib/i18n';

// English only for now (D-028); becomes per-request when a second language is added.
const t = getMessages();
const c = t.courseAdmin;
const p = t.coursePreview;

export const dynamic = 'force-dynamic';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Props = {
  params: Promise<{ courseId: string }>;
  searchParams: Promise<{
    lesson?: string | string[];
    notice?: string | string[];
    refused?: string | string[];
  }>;
};

/**
 * The course preview (Slice 3.5c; spec §6 AC; D-137, D-138): the draft lesson by lesson in the saved order. Every
 * course reader may open it; nothing here records progress. `?lesson=` picks the lesson; one no longer in the draft
 * falls back to the first, with a note. A course the caller cannot see is "not found".
 */
/**
 * The tab title names the lesson ("1.2 Why isolate · Preview · Course"), so moving between lessons is announced by
 * Next's route announcer (UX review 3.5c). Reads the outline again — Next de-duplicates the identical request.
 */
export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { courseId } = await params;
  const { lesson } = await searchParams;
  if (!UUID.test(courseId)) return { title: p.title };
  const content = await readCourseContent(courseId);
  if (!content.ok) return { title: p.title };
  const order = previewOrder(content.data);
  const shown = order.find((e) => e.lesson.id === lesson) ?? order[0];
  return {
    title: shown
      ? p.lessonTitle(shown.number, shown.lesson.title, content.data.courseTitle)
      : `${p.title} · ${content.data.courseTitle}`,
  };
}

export default async function CoursePreviewPage({ params, searchParams }: Props) {
  const { courseId } = await params;
  const query = await searchParams;
  const { lesson: wanted } = query;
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
  const arrival = courseArrivalNotice(query, course.data);
  const previewPath = `/admin/courses/${encodeURIComponent(courseId)}/preview`;
  let body: React.ReactNode;
  if (!content.ok) {
    body = (
      <EmptyState
        headingLevel="h2"
        title={p.noDraftTitle}
        description={p.noDraftBody}
        action={
          <Link
            href={`/admin/courses/${encodeURIComponent(courseId)}`}
            className="font-medium text-primary underline-offset-4 hover:underline"
          >
            {p.goToBasics}
          </Link>
        }
      />
    );
  } else {
    const order = previewOrder(content.data);
    const asked = typeof wanted === 'string' ? wanted : undefined;
    const known = asked ? order.find((e) => e.lesson.id === asked) : undefined;
    let notice = asked && !known ? p.lessonGone : undefined;
    let chosen = known ?? order[0];
    let detail = chosen ? await readLessonDetail(courseId, chosen.lesson.id) : null;
    // Deleted between the two reads: show the first lesson instead, once.
    if (detail && !detail.ok && detail.status === 404 && chosen !== order[0] && order[0]) {
      notice = p.lessonGone;
      chosen = order[0];
      detail = await readLessonDetail(courseId, chosen.lesson.id);
    }
    body = (
      <CoursePreview
        view={content.data}
        lesson={detail?.ok ? detail.data : null}
        notice={notice}
        failed={
          detail && !detail.ok ? (
            <ErrorState
              headingLevel="h3"
              title={p.error}
              requestId={detail.error.requestId !== 'none' ? detail.error.requestId : undefined}
              action={<ReloadButton />}
            />
          ) : null
        }
      />
    );
  }
  return (
    <>
      <PageHeader
        title={title}
        description={p.description}
        meta={<CourseHeaderMeta course={course.data} />}
        breadcrumbs={[
          { label: c.breadcrumb, href: '/admin/courses' },
          { label: title, href: `/admin/courses/${encodeURIComponent(courseId)}` },
          { label: p.title },
        ]}
      />
      <div className="flex flex-col gap-6">
        <CourseSections courseId={courseId} current="preview" />
        {arrival ? (
          <FocusedNotice key={arrival.message} message={arrival.message} tone={arrival.tone} />
        ) : null}
        {content.ok && content.data.source.status === 'published' ? (
          <PublishedVersionNotice
            course={course.data}
            // Stay on the lesson being previewed (UX review 3.6b).
            returnTo={
              typeof wanted === 'string' ? withParam(previewPath, 'lesson', wanted) : previewPath
            }
          />
        ) : null}
        {body}
      </div>
    </>
  );
}
