import type { ReactNode } from 'react';
import type { CatalogCourseDetail } from '@vachelearn/contracts';
import { catalogCoverUrl } from '@/lib/api/catalog-courses';
import { formatDate, formatDuration } from '@/lib/format';
import { getMessages } from '@/lib/i18n';
import { CourseVisual } from './course-card';

// English only for now (D-028); becomes per-request when a second language is added.
const t = getMessages();
const c = t.courseCatalog;

/**
 * A catalog course (Slice 3.7b; D-145): marketing fields and an outline of titles — no lesson content, no file links.
 * There is no Enrol action until self-enrolment is decided (D-046): the page says how to get the course instead.
 * The title is the page heading (PageHeader); sections are h2, modules h3.
 */
export function CatalogCourseDetailView({ course }: { course: CatalogCourseDetail }) {
  const details: [string, string][] = [
    [c.details.category, course.category?.name ?? c.notSet],
    [c.details.level, course.level ? t.courses.levels[course.level] : c.notSet],
    [
      c.details.format,
      course.deliveryMode ? t.courses.deliveryModes[course.deliveryMode] : c.notSet,
    ],
    [c.details.language, t.courseAdmin.languages[course.language]],
    [
      c.details.duration,
      course.durationMinutes !== null ? formatDuration(course.durationMinutes) : c.notSet,
    ],
    [
      c.details.tags,
      course.tags.length > 0 ? course.tags.map((tag) => tag.name).join(', ') : c.notSet,
    ],
    [c.details.version, c.versionNumber(course.versionNumber)],
    [c.details.published, formatDate(course.publishedAt)],
  ];
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="flex min-w-0 flex-col gap-6">
        {course.hasCover ? (
          // A signed redirect, so not next/image; decorative — the heading names the course.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={catalogCoverUrl(course.id)}
            alt=""
            className="h-40 w-full rounded-2xl border object-cover sm:h-56"
          />
        ) : (
          <CourseVisual category={course.category?.name ?? null} size="lg" />
        )}

        {course.description ? (
          <Section title={c.aboutTitle}>
            <p className="text-sm whitespace-pre-line break-words">{course.description}</p>
          </Section>
        ) : null}

        {course.objectives.length > 0 ? (
          <Section title={c.outcomesTitle}>
            <ul className="list-disc space-y-1 pl-5 text-sm">
              {course.objectives.map((objective, i) => (
                <li key={i} className="break-words">
                  {objective}
                </li>
              ))}
            </ul>
          </Section>
        ) : null}

        {course.audience ? (
          <Section title={c.audienceTitle}>
            <p className="text-sm whitespace-pre-line break-words">{course.audience}</p>
          </Section>
        ) : null}

        {course.prerequisites ? (
          <Section title={c.prerequisitesTitle}>
            <p className="text-sm whitespace-pre-line break-words">{course.prerequisites}</p>
          </Section>
        ) : null}

        <Section title={c.outlineTitle}>
          <p className="text-sm text-muted-foreground">
            {c.modules(course.totals.modules)} · {c.lessons(course.totals.lessons)}
          </p>
          <ol className="flex flex-col gap-4">
            {course.modules.map((module, m) => (
              <li key={m} className="flex flex-col gap-2">
                <h3 className="font-medium break-words">{c.outlineModule(m + 1, module.title)}</h3>
                <ol className="flex flex-col divide-y rounded-lg border">
                  {module.lessons.map((lesson, l) => (
                    <li
                      key={l}
                      className="flex flex-col gap-1 px-3 py-2 text-sm sm:flex-row sm:items-center sm:justify-between"
                    >
                      <span className="break-words">
                        {m + 1}.{l + 1} {lesson.title}
                      </span>
                      <span className="flex shrink-0 flex-wrap gap-x-3 text-muted-foreground">
                        <span>{t.courseContent.types[lesson.type]}</span>
                        {lesson.durationMinutes !== null ? (
                          <span>{formatDuration(lesson.durationMinutes)}</span>
                        ) : null}
                        {!lesson.required ? <span>{c.optional}</span> : null}
                      </span>
                    </li>
                  ))}
                </ol>
              </li>
            ))}
          </ol>
        </Section>
      </div>

      <aside className="flex flex-col gap-4 lg:sticky lg:top-20 lg:self-start">
        <section
          aria-labelledby="catalog-details"
          className="flex flex-col gap-3 rounded-xl border bg-card p-4"
        >
          <h2 id="catalog-details" className="font-semibold">
            {c.detailsTitle}
          </h2>
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 text-sm">
            {details.map(([term, value]) => (
              <div key={term} className="contents">
                <dt className="text-muted-foreground">{term}</dt>
                <dd className="break-words">{value}</dd>
              </div>
            ))}
          </dl>
        </section>
        <p className="rounded-xl border bg-muted/40 p-4 text-sm">{c.askManager}</p>
      </aside>
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  const id = `catalog-${title.toLowerCase().replace(/[^a-z]+/g, '-')}`;
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3">
      <h2 id={id} className="text-lg font-semibold">
        {title}
      </h2>
      {children}
    </section>
  );
}
