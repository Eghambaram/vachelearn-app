import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { EmptyState } from '@/components/empty-state';
import { ErrorState } from '@/components/error-state';
import { FocusedNotice } from '@/components/focused-notice';
import { PageHeader } from '@/components/page-header';
import { PermissionDenied } from '@/components/permission-denied';
import { ReloadButton } from '@/components/reload-button';
import {
  CourseStatusSection,
  PublishPanel,
  VersionHistory,
} from '@/features/course-admin/course-publishing';
import { courseArrivalNotice } from '@/features/course-admin/messages';
import { CourseHeaderMeta, CourseSections } from '@/features/course-admin/course-sections';
import {
  readAdminCourse,
  readCourseContent,
  readCourseVersions,
  readPublishCheck,
} from '@/lib/api/course-admin-server';
import { getSession } from '@/lib/api/session';
import { getMessages } from '@/lib/i18n';

// English only for now (D-028); becomes per-request when a second language is added.
const t = getMessages();
const c = t.courseAdmin;
const p = t.coursePublishing;

export const metadata: Metadata = { title: p.title };

export const dynamic = 'force-dynamic';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Props = {
  params: Promise<{ courseId: string }>;
  searchParams: Promise<{ notice?: string | string[]; refused?: string | string[] }>;
};

/**
 * Publishing (Slice 3.6b; D-022, D-140–D-142): the draft's problems or "Publish version N", the version history and
 * the course status (archive / restore). Every course reader sees it (D-127); only a Tenant Admin acts — the API decides
 * (`canPublish`, `canEdit`, `canStartDraft`, `canArchive`) and checks every action again.
 */
export default async function CoursePublishingPage({ params, searchParams }: Props) {
  const { courseId } = await params;
  const query = await searchParams;
  const session = await getSession();
  if (session.demoContent) redirect(`/admin/courses/${encodeURIComponent(courseId)}/build`);
  if (!session.permissions.includes('course.read')) return <PermissionDenied headingLevel="h1" />;

  const notFound = (
    <EmptyState
      headingLevel="h1"
      title={c.notFoundTitle}
      description={c.notFoundBody}
      action={
        <Link
          href="/admin/courses"
          className="font-medium text-primary underline-offset-4 hover:underline"
        >
          {c.backToCourses}
        </Link>
      }
    />
  );
  if (!UUID.test(courseId)) return notFound;
  const [course, check, versions, content] = await Promise.all([
    readAdminCourse(courseId),
    readPublishCheck(courseId),
    readCourseVersions(courseId),
    readCourseContent(courseId),
  ]);
  for (const result of [course, check, versions, content]) {
    if (!result.ok && result.status === 404) return notFound;
    if (!result.ok && result.status === 403) return <PermissionDenied headingLevel="h1" />;
  }
  const noDraft = (r: typeof check | typeof content) => !r.ok && r.error.code === 'NO_DRAFT';
  const failed = [course, check, versions, content].find(
    (r) => !r.ok && !noDraft(r as typeof check),
  );
  if (failed && !failed.ok) {
    return (
      <ErrorState
        headingLevel="h1"
        requestId={failed.error.requestId !== 'none' ? failed.error.requestId : undefined}
        action={<ReloadButton />}
      />
    );
  }
  if (!course.ok || !versions.ok) return null;

  const data = course.data;
  const arrival = courseArrivalNotice(query, data);
  return (
    <>
      <PageHeader
        title={data.title}
        description={p.description}
        meta={<CourseHeaderMeta course={data} />}
        breadcrumbs={[
          { label: c.breadcrumb, href: '/admin/courses' },
          { label: data.title, href: `/admin/courses/${encodeURIComponent(courseId)}` },
          { label: p.title },
        ]}
      />
      <div className="flex flex-col gap-6">
        <CourseSections courseId={courseId} current="publishing" />
        {arrival ? (
          <FocusedNotice key={arrival.message} message={arrival.message} tone={arrival.tone} />
        ) : null}
        <PublishPanel
          // A new draft gets a fresh panel: the last version's note never carries over (UX review 3.6b).
          key={check.ok ? check.data.draftId : 'no-draft'}
          course={data}
          check={check.ok ? check.data : null}
          // The outline names the draft's modules and lessons; with no draft it is the published one (unused then).
          outline={content.ok && content.data.source.status === 'draft' ? content.data : null}
        />
        <VersionHistory courseId={courseId} initial={versions.data} />
        <CourseStatusSection course={data} />
      </div>
    </>
  );
}
