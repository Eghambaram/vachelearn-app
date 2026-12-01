import Link from 'next/link';
import type { CourseAdminView } from '@vachelearn/contracts';
import { StatusBadge } from '@/components/status-badge';
import { getMessages } from '@/lib/i18n';
import { cn } from '@/lib/utils';

// English only for now (D-028); becomes per-request when a second language is added.
const t = getMessages();
const c = t.courseAdmin;

/**
 * Links between a course's pages (Slices 3.5b, 3.5c, 3.6b): basic information, content, preview, publishing; the
 * current one is marked.
 */
export function CourseSections({
  courseId,
  current,
}: {
  courseId: string;
  current: 'basics' | 'content' | 'preview' | 'publishing';
}) {
  const base = `/admin/courses/${encodeURIComponent(courseId)}`;
  const items = [
    { key: 'basics', href: base, label: c.sections.basics },
    { key: 'content', href: `${base}/content`, label: c.sections.content },
    { key: 'preview', href: `${base}/preview`, label: c.sections.preview },
    { key: 'publishing', href: `${base}/publishing`, label: c.sections.publishing },
  ] as const;
  return (
    <nav aria-label={c.sectionsLabel}>
      <ul className="flex flex-wrap gap-1 border-b">
        {items.map((item) => {
          const active = item.key === current;
          return (
            <li key={item.key}>
              <Link
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  '-mb-px inline-flex min-h-10 items-center border-b-2 px-3 text-sm font-medium',
                  active
                    ? 'border-primary text-foreground'
                    : 'border-transparent text-muted-foreground hover:text-foreground',
                )}
              >
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** The header line every course page shares: status, the current version, unpublished changes (3.6b), owner. */
export function CourseHeaderMeta({
  course,
}: {
  course: Pick<CourseAdminView, 'status' | 'publishedVersion' | 'draft' | 'owner'>;
}) {
  const p = t.coursePublishing;
  return (
    <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
      <StatusBadge entity="course" status={course.status} />
      {course.publishedVersion !== null ? (
        <span>{p.versionMeta(course.publishedVersion)}</span>
      ) : null}
      {course.publishedVersion !== null && course.draft && course.status !== 'archived' ? (
        <StatusBadge entity="course" status="draft" label={p.unpublishedChanges} />
      ) : null}
      <span>{c.owner(course.owner.displayName)}</span>
    </span>
  );
}
