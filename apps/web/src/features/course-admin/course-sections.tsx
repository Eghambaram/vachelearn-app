import Link from 'next/link';
import { getMessages } from '@/lib/i18n';
import { cn } from '@/lib/utils';

// English only for now (D-028); becomes per-request when a second language is added.
const t = getMessages();
const c = t.courseAdmin;

/** Links between a course's pages (Slices 3.5b, 3.5c): basic information, content, preview; the current one is marked. */
export function CourseSections({
  courseId,
  current,
}: {
  courseId: string;
  current: 'basics' | 'content' | 'preview';
}) {
  const base = `/admin/courses/${encodeURIComponent(courseId)}`;
  const items = [
    { key: 'basics', href: base, label: c.sections.basics },
    { key: 'content', href: `${base}/content`, label: c.sections.content },
    { key: 'preview', href: `${base}/preview`, label: c.sections.preview },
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
