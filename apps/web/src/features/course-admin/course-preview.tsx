import Link from 'next/link';
import { ArrowLeft, ArrowRight, Eye, ExternalLink } from 'lucide-react';
import type { ContentLesson, CourseContentView, LessonDetailView } from '@vachelearn/contracts';
import { EmptyState } from '@/components/empty-state';
import { Button } from '@/components/ui/button';
import { getMessages } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { LessonText, safeHttpsLink } from './lesson-text';
import { PreviewDocument, PreviewVideo } from './preview-file';
import { LessonHeading, LinkPending } from './preview-focus';

// English only for now (D-028); becomes per-request when a second language is added.
const t = getMessages();
const p = t.coursePreview;
const cc = t.courseContent;

type Entry = { lesson: ContentLesson; number: string; moduleNumber: number; moduleTitle: string };

/** Every lesson in outline order, numbered as the editor numbers them ("2.1"). */
export function previewOrder(view: CourseContentView): Entry[] {
  return view.modules.flatMap((module, mi) =>
    module.lessons.map((lesson, li) => ({
      lesson,
      number: `${mi + 1}.${li + 1}`,
      moduleNumber: mi + 1,
      moduleTitle: module.title,
    })),
  );
}

/**
 * The course preview (Slice 3.5c; spec §6 AC; D-137, D-138): the draft lesson by lesson in the saved order, for
 * every course reader. Nothing here records progress. The lesson shown is in the URL (`?lesson=`), so the server
 * renders it and Back works. At 360 px the lesson comes first; the outline follows it.
 */
export function CoursePreview({
  view,
  lesson,
  notice,
  failed,
}: {
  view: CourseContentView;
  /** The lesson shown, read with its text; null when the outline is empty or it could not be read (`failed`). */
  lesson: LessonDetailView | null;
  notice?: string;
  failed?: React.ReactNode;
}) {
  const base = `/admin/courses/${encodeURIComponent(view.courseId)}`;
  const entries = previewOrder(view);
  const href = (id: string) => `${base}/preview?lesson=${encodeURIComponent(id)}`;
  const banner = (
    <p className="flex items-center gap-2 rounded-lg border border-info/40 bg-info-subtle px-3 py-2.5 text-sm">
      <Eye aria-hidden="true" className="size-4 shrink-0 text-info" />
      {p.banner}
    </p>
  );

  if (entries.length === 0) {
    return (
      <div className="flex flex-col gap-4">
        {banner}
        <EmptyState
          headingLevel="h2"
          title={p.emptyTitle}
          description={p.emptyBody}
          action={
            <Button asChild variant="outline">
              <Link href={`${base}/content`}>{p.goToContent}</Link>
            </Button>
          }
        />
      </div>
    );
  }

  const index = lesson ? entries.findIndex((e) => e.lesson.id === lesson.id) : -1;
  const current = index >= 0 ? entries[index] : null;
  const prev = index > 0 ? entries[index - 1] : null;
  const next = index >= 0 && index < entries.length - 1 ? entries[index + 1] : null;
  const fixHref =
    view.canEdit && lesson ? `${base}/content?edit=${encodeURIComponent(lesson.id)}` : undefined;

  return (
    <div className="flex flex-col gap-4">
      {banner}
      {notice ? <p className="text-sm text-muted-foreground">{notice}</p> : null}
      <div className="grid gap-6 lg:grid-cols-[18rem_minmax(0,1fr)]">
        <section aria-labelledby="preview-lesson-title" className="flex min-w-0 flex-col gap-5">
          {lesson && current ? (
            <>
              <header className="flex flex-col gap-1">
                <p className="text-sm text-muted-foreground">
                  {p.moduleLabel(current.moduleNumber, current.moduleTitle)}
                </p>
                <LessonHeading lessonId={lesson.id} className="text-2xl font-semibold break-words">
                  {current.number} {lesson.title}
                </LessonHeading>
                <p className="text-sm text-muted-foreground">
                  {p.lessonMeta(cc.types[lesson.type], lesson.required, lesson.durationMinutes)}
                </p>
              </header>
              <LessonBody lesson={lesson} fixHref={fixHref} />
              <nav
                aria-label={p.pager}
                className="flex flex-col gap-2 border-t pt-4 sm:flex-row sm:justify-between"
              >
                {prev ? (
                  <Button
                    asChild
                    variant="outline"
                    className="h-auto min-h-10 justify-start whitespace-normal"
                  >
                    <Link href={href(prev.lesson.id)}>
                      <ArrowLeft aria-hidden="true" />
                      {p.previous(prev.lesson.title)}
                      <LinkPending />
                    </Link>
                  </Button>
                ) : null}
                {next ? (
                  <Button
                    asChild
                    className="sm:ml-auto h-auto min-h-10 justify-start whitespace-normal"
                  >
                    <Link href={href(next.lesson.id)}>
                      <LinkPending />
                      {p.next(next.lesson.title)}
                      <ArrowRight aria-hidden="true" />
                    </Link>
                  </Button>
                ) : null}
              </nav>
            </>
          ) : (
            <>
              <h2 id="preview-lesson-title" className="sr-only">
                {p.title}
              </h2>
              {failed}
            </>
          )}
        </section>
        {/* In the DOM after the lesson, so at 360 px (one column) the lesson comes first; at lg it is drawn on the
            left but still reached after the lesson by keyboard — the lesson is the main content (UX review 3.5c). */}
        <nav aria-label={p.outlineLabel} className="order-last lg:order-first">
          <ol className="flex flex-col gap-4">
            {view.modules.map((module, mi) => (
              <li key={module.id} className="flex flex-col gap-1">
                <p className="text-sm font-semibold">{p.moduleLabel(mi + 1, module.title)}</p>
                <ol className="flex flex-col">
                  {module.lessons.map((l, li) => {
                    const active = l.id === lesson?.id;
                    return (
                      <li key={l.id}>
                        <Link
                          href={href(l.id)}
                          // "step": the page itself is the current "Preview" section tab (UX review 3.5c).
                          aria-current={active ? 'step' : undefined}
                          className={cn(
                            'flex min-h-10 items-center gap-2 rounded-r-md border-l-2 px-2 py-1.5 text-sm break-words',
                            active
                              ? 'border-primary bg-muted font-medium text-foreground'
                              : 'border-transparent text-muted-foreground hover:bg-muted hover:text-foreground',
                          )}
                        >
                          <span className="tabular-nums">
                            {mi + 1}.{li + 1}
                          </span>
                          <span className="min-w-0">{l.title}</span>
                          <LinkPending />
                        </Link>
                      </li>
                    );
                  })}
                </ol>
              </li>
            ))}
          </ol>
        </nav>
      </div>
    </div>
  );
}

function Missing({ text, fixHref }: { text: string; fixHref?: string }) {
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-dashed px-4 py-6 text-sm sm:flex-row sm:items-center sm:justify-between">
      <p>{text}</p>
      {fixHref ? (
        <Button asChild variant="outline" size="sm">
          <Link href={fixHref}>{p.file.fix}</Link>
        </Button>
      ) : null}
    </div>
  );
}

function LessonBody({ lesson, fixHref }: { lesson: LessonDetailView; fixHref?: string }) {
  switch (lesson.type) {
    case 'text':
      return lesson.body?.trim() ? (
        <LessonText body={lesson.body} />
      ) : (
        <Missing text={p.missing.body} fixHref={fixHref} />
      );
    case 'link': {
      if (!lesson.url) return <Missing text={p.missing.url} fixHref={fixHref} />;
      const link = safeHttpsLink(lesson.url);
      if (!link) return <Missing text={p.link.unsafe} fixHref={fixHref} />;
      return (
        <div className="flex flex-col gap-2 rounded-xl border px-4 py-4">
          <p className="text-sm text-muted-foreground">{p.link.leaving}</p>
          <p className="font-mono text-sm break-all">{link.host}</p>
          <div>
            <Button asChild variant="outline" size="sm">
              <a href={link.href} target="_blank" rel="noopener noreferrer">
                <ExternalLink aria-hidden="true" />
                {p.link.open(link.host)} <span className="sr-only">{p.link.newTab}</span>
              </a>
            </Button>
          </div>
        </div>
      );
    }
    case 'video':
      return lesson.asset ? (
        <PreviewVideo asset={lesson.asset} title={lesson.title} fixHref={fixHref} />
      ) : (
        <Missing text={p.missing.file} fixHref={fixHref} />
      );
    case 'document':
      return lesson.asset ? (
        <PreviewDocument asset={lesson.asset} fixHref={fixHref} />
      ) : (
        <Missing text={p.missing.file} fixHref={fixHref} />
      );
    case 'assessment':
      return <Missing text={p.missing.assessment} />;
  }
}
