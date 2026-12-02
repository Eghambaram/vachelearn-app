'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type {
  CourseAdminView,
  CourseContentView,
  CoursePublishIssue,
  CourseVersionListPage,
  CourseVersionSummary,
  PublishCheckView,
} from '@vachelearn/contracts';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { FormField } from '@/components/form-field';
import { InlineAlert, useFocusOnChange } from '@/components/inline-alert';
import { ReasonDialog } from '@/components/reason-dialog';
import { StatusBadge } from '@/components/status-badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  discardCourseDraft,
  listCourseVersions,
  publishCourseVersion,
  setCourseArchived,
  startCourseDraft,
} from '@/lib/api/course-admin';
import { formatDateTime } from '@/lib/format';
import { getMessages } from '@/lib/i18n';
import { useApiAction } from '@/lib/use-api-action';
import {
  publishingErrorMessage,
  publishingRefusal,
  withParam,
  type PublishingRefusal,
} from './messages';

// English only for now (D-028); becomes per-request when a second language is added.
const t = getMessages();
const p = t.coursePublishing;

/*
 * Publishing, versions and archive in the course admin (Slice 3.6b; D-022, D-140–D-142). Every action re-renders the
 * page from the API. An action whose button disappears with its result (publish, discard, Edit course, archive,
 * restore) moves to the page with `?notice=…`, where the result is shown and focused (WCAG 2.4.3, 4.1.3). A refusal
 * that changes what the page shows (already published, a draft exists, the draft changed) moves to `?refused=…` the
 * same way, so its message survives the re-render; other refusals stay in place (UX review 3.6b).
 */

const coursePath = (courseId: string) => `/admin/courses/${encodeURIComponent(courseId)}`;
const linkClass = 'font-medium text-primary underline-offset-4 hover:underline';

/** `useApiAction` that also remembers which page-changing refusal (if any) the last call met. */
function usePublishingAction() {
  const refusal = React.useRef<PublishingRefusal | null>(null);
  const action = useApiAction((result) => {
    refusal.current = publishingRefusal(result);
    return publishingErrorMessage(result);
  });
  return {
    ...action,
    /** Runs the action; the result also says which page-changing refusal it met, if any. */
    async runWithRefusal<T>(...args: Parameters<typeof action.run<T>>) {
      refusal.current = null;
      const failure = await action.run<T>(...args);
      return { failure, refusal: failure ? refusal.current : null };
    },
  };
}

/** "Edit course" (D-141): a new draft copied from the current published version. */
export function StartDraftButton({ courseId, returnTo }: { courseId: string; returnTo: string }) {
  const router = useRouter();
  const { runWithRefusal, pending, error, statusRef, clear } = usePublishingAction();
  return (
    <div className="flex flex-col gap-2">
      {error ? (
        <InlineAlert ref={statusRef} tone="danger">
          {error}
        </InlineAlert>
      ) : null}
      <span>
        <Button
          type="button"
          aria-disabled={pending || undefined}
          onClick={async () => {
            const { refusal } = await runWithRefusal(
              (csrf) => startCourseDraft(courseId, csrf),
              p.draftStarted,
              { onSuccess: () => router.replace(withParam(returnTo, 'notice', 'draft-started')) },
            );
            // A draft exists already (or the course was archived): this button goes with the re-render.
            if (refusal) {
              clear();
              router.replace(withParam(returnTo, 'refused', refusal));
            }
          }}
        >
          {pending ? p.startingDraft : p.startDraft}
        </Button>
      </span>
    </div>
  );
}

/**
 * Shown on Basic information, Content and Preview when the course has no draft: which published version the page
 * shows, and — for a Tenant Admin — "Edit course". An archived course says how to change it again.
 */
export function PublishedVersionNotice({
  course,
  returnTo,
}: {
  course: Pick<
    CourseAdminView,
    'id' | 'status' | 'publishedVersion' | 'canStartDraft' | 'canArchive'
  >;
  returnTo: string;
}) {
  if (course.status === 'archived') {
    return (
      <section className="flex flex-col gap-3 rounded-xl border bg-card p-4 sm:p-6">
        <p className="text-sm">{course.canArchive ? p.archivedNotice : p.archivedNoticeReader}</p>
        {course.canArchive ? (
          <p>
            <Link href={`${coursePath(course.id)}/publishing`} className={linkClass}>
              {t.courseAdmin.sections.publishing}
            </Link>
          </p>
        ) : null}
      </section>
    );
  }
  const n = course.publishedVersion;
  if (n === null) return null;
  return (
    <section className="flex flex-col gap-3 rounded-xl border bg-card p-4 sm:p-6">
      <p className="text-sm">
        {course.canStartDraft ? p.publishedNoticeEdit(n) : p.publishedNotice(n)}
      </p>
      {course.canStartDraft ? <StartDraftButton courseId={course.id} returnTo={returnTo} /> : null}
    </section>
  );
}

type Names = { modules: Map<string, string>; lessons: Map<string, string> };

function namesOf(outline: CourseContentView | null): Names {
  const modules = new Map<string, string>();
  const lessons = new Map<string, string>();
  for (const m of outline?.modules ?? []) {
    modules.set(m.id, m.title);
    for (const l of m.lessons) lessons.set(l.id, l.title);
  }
  return { modules, lessons };
}

/** One D-140 problem in our words. A module or lesson removed since the list was read gets its own sentence. */
function issueText(issue: CoursePublishIssue, names: Names) {
  const i = p.issue;
  switch (issue.code) {
    case 'summary_required':
    case 'category_required':
    case 'objective_required':
    case 'lesson_required':
    case 'required_lesson_needed':
      return i[issue.code];
    case 'empty_module': {
      const name = issue.moduleId && names.modules.get(issue.moduleId);
      return name ? i.empty_module(name) : p.unknownModule;
    }
    default: {
      const name = issue.lessonId && names.lessons.get(issue.lessonId);
      return name ? i[issue.code](name) : p.unknownLesson;
    }
  }
}

function issueLink(courseId: string, issue: CoursePublishIssue) {
  const base = coursePath(courseId);
  if (issue.lessonId) {
    return {
      href: `${base}/content?edit=${encodeURIComponent(issue.lessonId)}`,
      label: p.goToLesson,
    };
  }
  if (issue.field === 'modules' || issue.moduleId) {
    return { href: `${base}/content`, label: p.goToContent };
  }
  return { href: base, label: p.goToBasics };
}

/**
 * The Publish section (D-140, D-141): the draft's problems, each with a link to where it is fixed, or — when there are
 * none — an optional note and "Publish version N" behind a confirmation. Readers see the same list without actions.
 * With no draft it says which version learners get and offers "Edit course". The page keys it by draft, so a note
 * typed for one version never carries over to the next (UX review 3.6b).
 */
export function PublishPanel({
  course,
  check,
  outline,
}: {
  course: CourseAdminView;
  /** Null when the course has no draft. */
  check: PublishCheckView | null;
  /** The draft's outline, to name modules and lessons in the list. */
  outline: CourseContentView | null;
}) {
  const router = useRouter();
  const { runWithRefusal, pending, error, statusRef, onCloseAutoFocus, clear } =
    usePublishingAction();
  const [note, setNote] = React.useState('');
  const [noteError, setNoteError] = React.useState<string | undefined>();
  const noteRef = React.useRef<HTMLInputElement>(null);
  const base = coursePath(course.id);
  const publishing = `${base}/publishing`;
  const names = namesOf(outline);

  // "Check again": re-read the page, then say what changed (or move focus to "Ready" when the button goes).
  const [checking, startCheck] = React.useTransition();
  const [checkRequested, setCheckRequested] = React.useState(false);
  const readyRef = React.useRef<HTMLHeadingElement>(null);
  const issueCount = check?.issues.length ?? 0;
  const checkedDone = checkRequested && !checking && check !== null;
  const announced = checkedDone && issueCount > 0 ? p.checked(issueCount) : null;
  React.useEffect(() => {
    if (checkedDone && issueCount === 0) readyRef.current?.focus();
  }, [checkedDone, issueCount]);

  if (!check) {
    const n = course.publishedVersion;
    return (
      <Section id="course-publish" title={p.publishTitle}>
        {course.status === 'archived' ? (
          <p className="text-sm">{course.canArchive ? p.archivedNotice : p.archivedNoticeReader}</p>
        ) : n !== null ? (
          <>
            <p className="text-sm">{p.noDraftBody(n)}</p>
            {course.canStartDraft ? (
              <StartDraftButton courseId={course.id} returnTo={publishing} />
            ) : null}
          </>
        ) : null}
      </Section>
    );
  }

  // An archived course keeps its draft frozen (D-142): say why nothing can be published, not who may publish.
  if (course.status === 'archived') {
    return (
      <Section id="course-publish" title={p.publishTitle}>
        <p className="text-sm">{course.canArchive ? p.archivedPublish : p.archivedNoticeReader}</p>
      </Section>
    );
  }

  const n = check.nextVersionNumber;
  const ready = check.issues.length === 0;

  async function publish() {
    setNoteError(undefined);
    const trimmed = note.trim();
    const { failure, refusal } = await runWithRefusal(
      (csrf) =>
        publishCourseVersion(
          course.id,
          check!.draftId,
          { version: check!.version, ...(trimmed ? { note: trimmed } : {}) },
          csrf,
        ),
      p.published(n),
      {
        from: 'confirm-dialog',
        onSuccess: () => router.replace(withParam(publishing, 'notice', 'published')),
      },
    );
    if (!failure) return;
    if (failure.field === 'note') setNoteError(p.noteInvalid);
    else if (refusal) {
      // Already published, the draft changed or was discarded: show the page as it is now, and say why.
      clear();
      router.replace(withParam(publishing, 'refused', refusal));
    }
  }

  return (
    <Section id="course-publish" title={p.publishTitle}>
      {error ? (
        <InlineAlert ref={statusRef} tone="danger">
          {error}
        </InlineAlert>
      ) : null}
      {ready ? (
        <div className="flex flex-col gap-1">
          <h3 ref={readyRef} tabIndex={-1} className="font-medium outline-none">
            {p.readyHeading(n)}
          </h3>
          <p className="text-sm text-muted-foreground">{p.readyBody}</p>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <h3 className="font-medium">{p.checkHeading}</h3>
          <p className="text-sm">{p.issuesIntro(check.issues.length)}</p>
          <ul className="flex flex-col gap-2">
            {check.issues.map((issue) => {
              const link = issueLink(course.id, issue);
              return (
                <li
                  key={`${issue.code}:${issue.field}`}
                  className="flex flex-col gap-1 rounded-lg border px-3 py-2 sm:flex-row sm:items-center sm:justify-between"
                >
                  <span className="text-sm">{issueText(issue, names)}</span>
                  {course.canPublish || course.canEdit ? (
                    <Link href={link.href} className={`${linkClass} shrink-0 text-sm`}>
                      {link.label}
                    </Link>
                  ) : null}
                </li>
              );
            })}
          </ul>
          {course.canPublish ? (
            <span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                aria-disabled={checking || undefined}
                onClick={() => {
                  if (checking) return;
                  setCheckRequested(true);
                  startCheck(() => router.refresh());
                }}
              >
                {checking ? p.checking : p.checkAgain}
              </Button>
            </span>
          ) : null}
        </div>
      )}
      <p role="status" className="sr-only">
        {announced}
      </p>
      {!course.canPublish ? <p className="text-sm text-muted-foreground">{p.readerNote}</p> : null}
      {course.canPublish && ready ? (
        <div className="flex max-w-xl flex-col gap-4">
          <FormField label={p.note} help={p.noteHelp} error={noteError}>
            {(field) => (
              <Input
                {...field}
                ref={noteRef}
                value={note}
                maxLength={500}
                autoComplete="off"
                onChange={(e) => setNote(e.target.value)}
              />
            )}
          </FormField>
          <ConfirmDialog
            trigger={
              <Button type="button" className="self-start" aria-disabled={pending || undefined}>
                {pending ? p.publishing : p.publish(n)}
              </Button>
            }
            title={p.confirmTitle(n)}
            impact={`${p.confirmImpact(n, course.publishedVersion === null)} ${
              p.confirmVisibility[course.draft?.visibility ?? 'assigned_only']
            }`}
            confirmLabel={p.publish(n)}
            onCloseAutoFocus={(event) => {
              // The API refused the note: focus the field, whose error is linked to it.
              if (noteError) {
                event.preventDefault();
                noteRef.current?.focus();
                return;
              }
              onCloseAutoFocus(event);
            }}
            onConfirm={publish}
          />
        </div>
      ) : null}
      {course.canEdit && course.publishedVersion !== null && course.draft ? (
        <DiscardDraft course={course} version={course.draft.version} />
      ) : null}
    </Section>
  );
}

/** "Discard changes" (D-141): deletes the draft, back to the current published version. */
function DiscardDraft({ course, version }: { course: CourseAdminView; version: number }) {
  const router = useRouter();
  const { runWithRefusal, error, statusRef, onCloseAutoFocus, clear } = usePublishingAction();
  const n = course.publishedVersion ?? 0;
  const publishing = `${coursePath(course.id)}/publishing`;
  return (
    <div className="flex flex-col gap-2 border-t pt-4">
      {error ? (
        <InlineAlert ref={statusRef} tone="danger">
          {error}
        </InlineAlert>
      ) : null}
      <ConfirmDialog
        trigger={
          <Button type="button" variant="outline" className="self-start">
            {p.discard}
          </Button>
        }
        title={p.discardTitle}
        impact={p.discardImpact(n)}
        confirmLabel={p.discard}
        destructive
        onCloseAutoFocus={onCloseAutoFocus}
        onConfirm={async () => {
          const { refusal } = await runWithRefusal(
            (csrf) => discardCourseDraft(course.id, version, csrf),
            p.discarded(n),
            {
              from: 'confirm-dialog',
              onSuccess: () => router.replace(withParam(publishing, 'notice', 'discarded')),
            },
          );
          if (refusal) {
            clear();
            router.replace(withParam(publishing, 'refused', refusal));
          }
        }}
      />
    </div>
  );
}

/**
 * Published versions, newest first, 25 at a time (D-141). A table in a focusable, labelled scroll region, so it can be
 * scrolled by keyboard at 360 px; after "Show older versions" focus moves to the first added version.
 */
export function VersionHistory({
  courseId,
  initial,
}: {
  courseId: string;
  initial: CourseVersionListPage;
}) {
  const [rows, setRows] = React.useState<CourseVersionSummary[]>(initial.data);
  const [cursor, setCursor] = React.useState(initial.page.nextCursor);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [firstAdded, setFirstAdded] = React.useState<string | null>(null);
  const [announced, setAnnounced] = React.useState<string | null>(null);
  const errorRef = useFocusOnChange<HTMLDivElement>(error);
  const addedRef = useFocusOnChange<HTMLTableCellElement>(firstAdded);

  // A re-render from the API (after publishing) replaces the list.
  const [shown, setShown] = React.useState(initial);
  if (initial !== shown) {
    setShown(initial);
    setRows(initial.data);
    setCursor(initial.page.nextCursor);
    setFirstAdded(null);
    setAnnounced(null);
  }

  async function more() {
    if (!cursor || loading) return;
    setLoading(true);
    setError(null);
    setAnnounced(null);
    const result = await listCourseVersions(courseId, cursor);
    setLoading(false);
    if (!result.ok) {
      setError(p.historyError);
      return;
    }
    setRows((r) => [...r, ...result.data.data]);
    setCursor(result.data.page.nextCursor);
    setFirstAdded(result.data.data[0]?.id ?? null);
    setAnnounced(p.olderShown(result.data.data.length));
  }

  return (
    <Section id="course-history" title={p.historyTitle}>
      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">{p.historyEmpty}</p>
      ) : (
        <div
          role="region"
          aria-label={p.historyLabel}
          tabIndex={0}
          className="overflow-x-auto rounded-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          <table className="w-full min-w-[36rem] text-left text-sm">
            <caption className="sr-only">{p.historyLabel}</caption>
            <thead className="border-b text-muted-foreground">
              <tr>
                <th scope="col" className="py-2 pr-4 font-medium">
                  {p.columns.version}
                </th>
                <th scope="col" className="py-2 pr-4 font-medium">
                  {p.columns.title}
                </th>
                <th scope="col" className="py-2 pr-4 font-medium">
                  {p.columns.published}
                </th>
                <th scope="col" className="py-2 pr-4 font-medium">
                  {p.columns.by}
                </th>
                <th scope="col" className="py-2 font-medium">
                  {p.columns.note}
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((v) => (
                <tr key={v.id} className="border-b last:border-b-0 align-top">
                  <th
                    scope="row"
                    ref={v.id === firstAdded ? addedRef : undefined}
                    tabIndex={v.id === firstAdded ? -1 : undefined}
                    className="py-2 pr-4 font-medium whitespace-nowrap focus-visible:outline-none"
                  >
                    <span className="flex flex-wrap items-center gap-2">
                      {p.versionNumber(v.versionNumber)}
                      {v.current ? (
                        <StatusBadge entity="course" status="published" label={p.current} />
                      ) : null}
                    </span>
                  </th>
                  <td className="py-2 pr-4 break-words">{v.title}</td>
                  <td className="py-2 pr-4 whitespace-nowrap">{formatDateTime(v.publishedAt)}</td>
                  <td className="py-2 pr-4">{v.publishedBy?.displayName ?? p.unknownPublisher}</td>
                  <td className="py-2 break-words">
                    {v.note ?? <span className="text-muted-foreground">{p.noNote}</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p role="status" className="sr-only">
        {announced}
      </p>
      {error ? (
        <InlineAlert ref={errorRef} tone="danger">
          {error}
        </InlineAlert>
      ) : null}
      {cursor ? (
        <span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-disabled={loading || undefined}
            onClick={more}
          >
            {loading ? p.loadingMore : p.loadMore}
          </Button>
        </span>
      ) : null}
    </Section>
  );
}

/** Archive or restore with a reason (D-142). Everyone who reads the course sees its status; the reason only archivers. */
export function CourseStatusSection({ course }: { course: CourseAdminView }) {
  const router = useRouter();
  const { runWithRefusal, onCloseAutoFocus } = usePublishingAction();
  const archived = course.status === 'archived';
  return (
    <Section id="course-status" title={p.statusTitle}>
      <div className="flex flex-col gap-1">
        <span>
          <StatusBadge entity="course" status={course.status} />
        </span>
        {course.archived ? (
          <>
            <p className="text-sm text-muted-foreground">
              {p.archivedOn(formatDateTime(course.archived.at))}
            </p>
            {course.archived.reason ? (
              <p className="text-sm break-words">{p.archivedReason(course.archived.reason)}</p>
            ) : null}
          </>
        ) : (
          <p className="text-sm text-muted-foreground">{p.activeBody}</p>
        )}
      </div>
      {course.canArchive ? (
        <ReasonDialog
          trigger={
            <Button
              type="button"
              variant={archived ? 'outline' : 'destructive'}
              className="self-start"
            >
              {archived ? p.restore : p.archive}
            </Button>
          }
          title={archived ? p.restoreTitle(course.title) : p.archiveTitle(course.title)}
          impact={archived ? p.restoreImpact : p.archiveImpact}
          confirmLabel={archived ? p.restore : p.archive}
          reasonLabel={p.reason}
          reasonHelp={p.reasonHelp}
          reasonError={p.reasonError}
          destructive={!archived}
          onCloseAutoFocus={onCloseAutoFocus}
          onConfirm={async (reason) => {
            const { failure, refusal } = await runWithRefusal(
              (csrf) => setCourseArchived(course.id, !archived, reason, csrf),
              archived ? p.restored : p.archived,
              {
                from: 'reason-dialog',
                onSuccess: () =>
                  router.replace(
                    withParam(
                      `${coursePath(course.id)}/publishing`,
                      'notice',
                      archived ? 'restored' : 'archived',
                    ),
                  ),
              },
            );
            // Refused because the status changed meanwhile: the dialog says so, the page behind it shows it.
            if (refusal) router.refresh();
            return failure?.message ?? null;
          }}
        />
      ) : null}
    </Section>
  );
}

function Section({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section
      aria-labelledby={id}
      className="flex flex-col gap-4 rounded-xl border bg-card p-4 sm:p-6"
    >
      <h2 id={id} className="text-lg font-semibold">
        {title}
      </h2>
      {children}
    </section>
  );
}
