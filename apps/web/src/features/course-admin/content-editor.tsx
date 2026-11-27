'use client';

import * as React from 'react';
import {
  ArrowDown,
  ArrowUp,
  FolderInput,
  GripVertical,
  Pencil,
  Plus,
  Trash2,
  TriangleAlert,
} from 'lucide-react';
import { monitorForElements } from '@atlaskit/pragmatic-drag-and-drop/element/adapter';
import {
  type ContentLesson,
  type ContentModule,
  type CourseContentView,
  type LessonType,
} from '@vachelearn/contracts';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { EmptyState } from '@/components/empty-state';
import { FormField } from '@/components/form-field';
import { IconButton } from '@/components/icon-button';
import { InlineAlert, useFocusOnChange } from '@/components/inline-alert';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Sheet, SheetTrigger } from '@/components/ui/sheet';
import { currentSession } from '@/lib/api/auth';
import type { ApiResult } from '@/lib/api/client';
import {
  addLesson,
  addModule,
  deleteLesson,
  deleteModule,
  moveLesson,
  readCourseContent,
  renameModule,
  reorderModules,
} from '@/lib/api/course-content';
import { getMessages } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { LessonPanel } from './lesson-panel';
import { contentErrorMessage } from './messages';
import {
  extractClosestEdge,
  isArea,
  isItem,
  useLessonArea,
  useSortableRow,
  type Edge,
} from './use-outline-drag';

// English only for now (D-028); becomes per-request when a second language is added.
const t = getMessages();
const c = t.courseContent;

const TYPES: readonly LessonType[] = ['text', 'video', 'document', 'link', 'assessment'];

type Change = (csrfToken: string, version: number) => Promise<ApiResult<CourseContentView>>;
/** A refused change: our message, and the invalid field when the caller shows it on its own form. */
type Outcome = { ok: true } | { ok: false; field?: string; message: string };
type MutateOptions = {
  /** The calling form shows a field error itself (422 `fieldErrors`), so the outline's alert does not. */
  ownFieldErrors?: boolean;
  /** Announce only when asked (a delete: after its dialog has closed, so the page is not hidden from readers). */
  deferAnnouncement?: boolean;
};
type Mutate = (
  change: Change,
  announce: (view: CourseContentView) => string,
  options?: MutateOptions,
) => Promise<Outcome>;
/** A delete from a confirmation dialog; `focusAfter` is where focus goes when it succeeds. */
type Delete = (
  change: Change,
  announce: (view: CourseContentView) => string,
  focusAfter: string,
) => Promise<void>;

/** Where focus goes once the outline has re-rendered: a CSS selector, with a fallback (an edge's other move button). */
type FocusTarget = { selector: string; fallback?: string; n: number };

const moveSelector = (id: string, dir: 'up' | 'down') =>
  `[data-move="${id}|${dir}"]:not(:disabled)`;

/**
 * The content editor (Slice 3.5b; D-136, D-137, D-139): a draft's modules and lessons, changed one step at a time
 * through the API. Every change sends the token the editor holds and shows the outline the API answers with; a change
 * made elsewhere meanwhile → 409, shown with a reload. Reordering: Move up / Move down, "Move to module", or drag
 * (a convenience — every drag has a button equivalent); each move is announced and focus stays on the moved item.
 * Readers without `course.update` see the same outline without controls.
 */
export function ContentEditor({
  courseId,
  initial,
  notice,
  openLesson,
}: {
  courseId: string;
  initial: CourseContentView;
  /** Why the outline is read-only (shown when the API says it cannot be changed). */
  notice?: string;
  /** A lesson whose panel opens on arrival (`?edit=`, from the preview's "Fix in Content"; Slice 3.5c). */
  openLesson?: string;
}) {
  const [view, setView] = React.useState(initial);
  const [conflict, setConflict] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [announcement, setAnnouncement] = React.useState('');
  const [focusTarget, setFocusTarget] = React.useState<FocusTarget | null>(null);
  const pending = React.useRef(false);
  const focusCount = React.useRef(0);
  const statusRef = useFocusOnChange<HTMLDivElement>(conflict ? 'conflict' : error);
  const headingRef = React.useRef<HTMLHeadingElement>(null);
  const editable = view.canEdit;

  // `?edit=` opens that lesson's panel once (UX review 3.5c): it is dropped from the address, so a reload does not
  // reopen it, and forgotten when that panel closes — the panel is modal, so the lesson cannot be moved (and its row
  // remounted, open again) before then.
  const [openOnArrival, setOpenOnArrival] = React.useState(openLesson);
  React.useEffect(() => {
    if (openLesson) window.history.replaceState(window.history.state, '', window.location.pathname);
  }, [openLesson]);
  const arrivalDone = React.useCallback(() => setOpenOnArrival(undefined), []);

  // A fresh read from the server (navigation, refresh) replaces what the editor holds.
  const [shown, setShown] = React.useState(initial);
  if (initial !== shown) {
    setShown(initial);
    setView(initial);
    setConflict(false);
  }

  React.useEffect(() => {
    if (!focusTarget) return;
    const el =
      document.querySelector<HTMLElement>(focusTarget.selector) ??
      (focusTarget.fallback ? document.querySelector<HTMLElement>(focusTarget.fallback) : null);
    el?.focus();
  }, [focusTarget, view]);

  const focusLater = (selector: string, fallback?: string) =>
    setFocusTarget({ selector, fallback, n: ++focusCount.current });

  // A repeated sentence is still announced: alternate a trailing no-break space.
  const announce = (text: string) =>
    setAnnouncement((previous) => (previous === text ? `${text} ` : text));

  const deferred = React.useRef<string | null>(null);
  const mutate: Mutate = async (change, describe, options = {}) => {
    if (pending.current) return { ok: false, message: '' };
    pending.current = true;
    setError(null);
    const session = await currentSession();
    const result = session.ok ? await change(session.data.csrfToken, view.version) : session;
    pending.current = false;
    if (result.ok) {
      setView(result.data);
      setConflict(false);
      const text = describe(result.data);
      if (options.deferAnnouncement) deferred.current = text;
      else announce(text);
      return { ok: true };
    }
    if (result.status === 409 && result.error.code === 'CONFLICT') {
      setConflict(true);
      return { ok: false, message: c.conflictBody };
    }
    const message = contentErrorMessage(result);
    const field = result.error.fieldErrors?.[0]?.field;
    if (options.ownFieldErrors && field) return { ok: false, field, message };
    setError(message);
    return { ok: false, message };
  };

  // Deletes (UX review 3.5b): the outcome is announced and focus moved only once the dialog has closed — while it is
  // open, the rest of the page is hidden from screen readers. Success: the next item (or the previous, or the
  // heading); failure: the alert that explains it.
  const deletion = React.useRef<{ ok: boolean; focusAfter: string } | null>(null);
  const confirmDelete: Delete = async (change, describe, focusAfter) => {
    const outcome = await mutate(change, describe, { deferAnnouncement: true });
    deletion.current = { ok: outcome.ok, focusAfter };
  };
  const afterDelete = (event: Event) => {
    const done = deletion.current;
    deletion.current = null;
    if (!done) return; // Cancelled: focus returns to the Delete button.
    event.preventDefault();
    if (!done.ok) {
      statusRef.current?.focus();
      return;
    }
    if (deferred.current) announce(deferred.current);
    deferred.current = null;
    focusLater(done.focusAfter, '#course-outline');
  };

  /** A change made elsewhere on the page (the lesson panel) answered with this outline. */
  const accept = (next: CourseContentView, text: string) => {
    setView(next);
    setConflict(false);
    setError(null);
    announce(text);
  };

  async function reload() {
    const result = await readCourseContent(courseId);
    if (!result.ok) {
      setError(contentErrorMessage(result));
      return;
    }
    setView(result.data);
    setConflict(false);
    setError(null);
    announce(c.announce.reloaded);
    headingRef.current?.focus();
  }

  const moduleTitle = (moduleId: string, v: CourseContentView = view) =>
    v.modules.find((m) => m.id === moduleId)?.title ?? '';

  async function moveModuleTo(moduleId: string, to: number, dir?: 'up' | 'down') {
    const ids = view.modules.map((m) => m.id).filter((id) => id !== moduleId);
    ids.splice(to, 0, moduleId);
    const title = moduleTitle(moduleId);
    const { ok: done } = await mutate(
      (csrf, version) => reorderModules(courseId, version, ids, csrf),
      (v) => c.announce.moved(title, to + 1, v.modules.length),
    );
    if (done && dir)
      focusLater(moveSelector(moduleId, dir), moveSelector(moduleId, dir === 'up' ? 'down' : 'up'));
  }

  async function moveLessonTo(
    lesson: { id: string; title: string; moduleId: string },
    moduleId: string,
    position: number,
    focus?: 'up' | 'down' | 'menu',
  ) {
    const { ok: done } = await mutate(
      (csrf, version) => moveLesson(courseId, lesson.id, { version, moduleId, position }, csrf),
      (v) => {
        const total = v.modules.find((m) => m.id === moduleId)?.lessons.length ?? 0;
        return moduleId === lesson.moduleId
          ? c.announce.moved(lesson.title, position + 1, total)
          : c.announce.movedTo(lesson.title, moduleTitle(moduleId, v), position + 1, total);
      },
    );
    if (!done || !focus) return;
    if (focus === 'menu') focusLater(`[data-lesson-menu="${lesson.id}"]`);
    else
      focusLater(
        moveSelector(lesson.id, focus),
        moveSelector(lesson.id, focus === 'up' ? 'down' : 'up'),
      );
  }

  // Drag (D-139): a drop becomes the same call a button makes.
  React.useEffect(() => {
    if (!editable) return;
    return monitorForElements({
      canMonitor: ({ source }) => isItem(source.data),
      onDrop({ source, location }) {
        const dragged = source.data;
        if (!isItem(dragged)) return;
        const targets = location.current.dropTargets.map((target) => target.data);
        if (dragged.kind === 'module') {
          const target = targets.find((d) => isItem(d) && d.kind === 'module');
          if (!target || !isItem(target)) return;
          const ids = view.modules.map((m) => m.id);
          const from = ids.indexOf(dragged.id);
          let to = ids.indexOf(target.id) + (extractClosestEdge(target) === 'bottom' ? 1 : 0);
          if (from < to) to -= 1;
          if (from < 0 || to === from) return;
          void moveModuleTo(dragged.id, to);
          return;
        }
        const lesson = view.modules
          .flatMap((m) => m.lessons.map((l) => ({ ...l, moduleId: m.id })))
          .find((l) => l.id === dragged.id);
        if (!lesson) return;
        const row = targets.find((d) => isItem(d) && d.kind === 'lesson');
        const area = targets.find((d) => isArea(d));
        let moduleId: string;
        let position: number;
        if (row && isItem(row) && row.kind === 'lesson') {
          moduleId = row.moduleId;
          const ids = view.modules.find((m) => m.id === moduleId)?.lessons.map((l) => l.id) ?? [];
          position = ids.indexOf(row.id) + (extractClosestEdge(row) === 'bottom' ? 1 : 0);
          if (moduleId === lesson.moduleId) {
            const from = ids.indexOf(lesson.id);
            if (from < position) position -= 1;
            if (position === from) return;
          }
        } else if (area && isArea(area)) {
          moduleId = area.moduleId;
          const count = view.modules.find((m) => m.id === moduleId)?.lessons.length ?? 0;
          position = moduleId === lesson.moduleId ? count - 1 : count;
          if (moduleId === lesson.moduleId) {
            const from = view.modules
              .find((m) => m.id === moduleId)!
              .lessons.findIndex((l) => l.id === lesson.id);
            if (position === from) return;
          }
        } else return;
        void moveLessonTo(lesson, moduleId, position);
      },
    });
    // `moveLessonTo` and `moveModuleTo` read the current `view`: re-register when it changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editable, view]);

  return (
    <section aria-labelledby="course-outline" className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2
          id="course-outline"
          ref={headingRef}
          tabIndex={-1}
          className="text-lg font-semibold outline-none"
        >
          {c.outlineLabel}
        </h2>
        <p className="text-sm text-muted-foreground">
          {c.totals(view.totals.modules, view.totals.lessons, view.totals.durationMinutes)}
        </p>
        <p className="text-sm text-muted-foreground">
          {editable ? c.dragHint : (notice ?? c.readOnly)}
        </p>
      </div>
      <p id="outline-announcer" aria-live="polite" className="sr-only">
        {announcement}
      </p>
      {conflict ? (
        <InlineAlert ref={statusRef} tone="danger">
          <span className="flex flex-col gap-2">
            <span className="font-medium">{c.conflictTitle}</span>
            <span>{c.conflictBody}</span>
            <span>
              <Button type="button" size="sm" variant="outline" onClick={() => void reload()}>
                {c.reload}
              </Button>
            </span>
          </span>
        </InlineAlert>
      ) : error ? (
        <InlineAlert ref={statusRef} tone="danger">
          {error}
        </InlineAlert>
      ) : null}

      {view.modules.length === 0 ? (
        <EmptyState
          headingLevel="h3"
          title={c.noModulesTitle}
          description={editable ? c.noModulesBody : c.noModulesReadOnly}
        />
      ) : (
        <ol className="flex flex-col gap-4">
          {view.modules.map((module, index) => (
            <ModuleCard
              key={module.id}
              openLesson={editable ? openOnArrival : undefined}
              onArrivalDone={arrivalDone}
              courseId={courseId}
              module={module}
              index={index}
              view={view}
              editable={editable}
              mutate={mutate}
              onDelete={confirmDelete}
              onMove={(dir) => void moveModuleTo(module.id, index + (dir === 'up' ? -1 : 1), dir)}
              onMoveLesson={(lesson, moduleId, position, focus) =>
                void moveLessonTo({ ...lesson, moduleId: module.id }, moduleId, position, focus)
              }
              onFocus={focusLater}
              onConflict={() => void reload()}
              onAccept={accept}
              afterDelete={afterDelete}
            />
          ))}
        </ol>
      )}

      {editable ? <AddModuleForm courseId={courseId} mutate={mutate} /> : null}
    </section>
  );
}

function ModuleCard({
  courseId,
  module,
  index,
  view,
  editable,
  mutate,
  onDelete,
  onMove,
  onMoveLesson,
  onFocus,
  onConflict,
  onAccept,
  afterDelete,
  openLesson,
  onArrivalDone,
}: {
  courseId: string;
  module: ContentModule;
  index: number;
  view: CourseContentView;
  editable: boolean;
  mutate: Mutate;
  onDelete: Delete;
  onMove: (dir: 'up' | 'down') => void;
  onMoveLesson: (
    lesson: ContentLesson,
    moduleId: string,
    position: number,
    focus?: 'up' | 'down' | 'menu',
  ) => void;
  onFocus: (selector: string) => void;
  onConflict: () => void;
  onAccept: (view: CourseContentView, text: string) => void;
  afterDelete: (event: Event) => void;
  openLesson?: string;
  onArrivalDone?: () => void;
}) {
  const row = React.useRef<HTMLLIElement>(null);
  const handle = React.useRef<HTMLDivElement>(null);
  const area = React.useRef<HTMLDivElement>(null);
  const { edge, dragging } = useSortableRow(
    { kind: 'module', id: module.id },
    { row, handle },
    editable,
  );
  const over = useLessonArea(module.id, area, editable);
  const [renaming, setRenaming] = React.useState(false);
  const total = view.modules.length;
  const headingId = `module-${module.id}`;

  return (
    <li
      ref={row}
      aria-labelledby={headingId}
      className={cn(
        'relative flex flex-col gap-3 rounded-xl border bg-card p-4',
        dragging && 'opacity-50',
      )}
    >
      <DropLine edge={edge} />
      <div className="flex flex-wrap items-start gap-2">
        {editable ? <DragHandle ref={handle} /> : null}
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <h3 id={headingId} className="font-semibold break-words">
            {c.moduleHeading(index + 1, module.title)}
          </h3>
          <p className="text-sm text-muted-foreground">{c.lessonCount(module.lessons.length)}</p>
        </div>
        {editable && !renaming ? (
          <div className="flex flex-wrap gap-1">
            <Button
              type="button"
              variant="outline"
              size="sm"
              data-rename={module.id}
              aria-label={c.renameModule(module.title)}
              onClick={() => setRenaming(true)}
            >
              <Pencil aria-hidden="true" />
              {c.rename}
            </Button>
            <MoveButtons
              id={module.id}
              title={module.title}
              index={index}
              total={total}
              onMove={onMove}
            />
            <ConfirmDialog
              trigger={
                <IconButton
                  label={c.deleteModuleLabel(module.title)}
                  icon={<Trash2 />}
                  variant="outline"
                  size="icon-sm"
                />
              }
              title={c.deleteModuleTitle(module.title)}
              impact={c.deleteModuleImpact(module.lessons.length)}
              confirmLabel={c.deleteConfirm}
              destructive
              onCloseAutoFocus={afterDelete}
              onConfirm={() => {
                const near = view.modules[index + 1] ?? view.modules[index - 1];
                return onDelete(
                  (csrf, version) => deleteModule(courseId, module.id, version, csrf),
                  () => c.announce.moduleDeleted(module.title),
                  near ? `[data-rename="${near.id}"]` : '#course-outline',
                );
              }}
            />
          </div>
        ) : null}
      </div>

      {renaming ? (
        <RenameModuleForm
          courseId={courseId}
          module={module}
          mutate={mutate}
          onDone={() => {
            setRenaming(false);
            onFocus(`[data-rename="${module.id}"]`);
          }}
        />
      ) : null}

      <div ref={area} className={cn('rounded-lg', over && 'ring-2 ring-primary ring-offset-2')}>
        {module.lessons.length === 0 ? (
          <p className="rounded-lg border border-dashed p-3 text-sm text-muted-foreground">
            {c.noLessons}
          </p>
        ) : (
          <ol className="flex flex-col divide-y rounded-lg border">
            {module.lessons.map((lesson, li) => (
              <LessonRow
                key={lesson.id}
                openLesson={openLesson}
                onArrivalDone={onArrivalDone}
                courseId={courseId}
                lesson={lesson}
                moduleId={module.id}
                number={`${index + 1}.${li + 1}`}
                index={li}
                total={module.lessons.length}
                otherModules={view.modules.filter((m) => m.id !== module.id)}
                version={view.version}
                editable={editable}
                onDelete={(change, describe) => {
                  const near = module.lessons[li + 1] ?? module.lessons[li - 1];
                  return onDelete(
                    change,
                    describe,
                    near ? `[data-edit="${near.id}"]` : `[data-rename="${module.id}"]`,
                  );
                }}
                onMove={(dir) => onMoveLesson(lesson, module.id, li + (dir === 'up' ? -1 : 1), dir)}
                onMoveTo={(target) =>
                  onMoveLesson(lesson, target.id, target.lessons.length, 'menu')
                }
                onConflict={onConflict}
                onSaved={(next, title) => onAccept(next, c.announce.lessonSaved(title))}
                afterDelete={afterDelete}
              />
            ))}
          </ol>
        )}
      </div>

      {editable ? <AddLessonForm courseId={courseId} module={module} mutate={mutate} /> : null}
    </li>
  );
}

function LessonRow({
  courseId,
  lesson,
  moduleId,
  number,
  index,
  total,
  otherModules,
  version,
  editable,
  onDelete,
  onMove,
  onMoveTo,
  onConflict,
  onSaved,
  afterDelete,
  openLesson,
  onArrivalDone,
}: {
  courseId: string;
  lesson: ContentLesson;
  moduleId: string;
  number: string;
  index: number;
  total: number;
  otherModules: readonly ContentModule[];
  version: number;
  editable: boolean;
  onDelete: (change: Change, announce: (view: CourseContentView) => string) => Promise<void>;
  onMove: (dir: 'up' | 'down') => void;
  onMoveTo: (module: ContentModule) => void;
  onConflict: () => void;
  onSaved: (view: CourseContentView, title: string) => void;
  afterDelete: (event: Event) => void;
  openLesson?: string;
  onArrivalDone?: () => void;
}) {
  const row = React.useRef<HTMLLIElement>(null);
  const handle = React.useRef<HTMLDivElement>(null);
  const { edge, dragging } = useSortableRow(
    { kind: 'lesson', id: lesson.id, moduleId },
    { row, handle },
    editable,
  );
  const [panelOpen, setPanelOpen] = React.useState(openLesson === lesson.id);
  const details = [
    c.types[lesson.type],
    lesson.required ? c.required : c.optional,
    lesson.durationMinutes ? c.minutes(lesson.durationMinutes) : null,
    c.rules[lesson.completionRule],
  ].filter(Boolean);
  const problem =
    lesson.asset?.status === 'failed'
      ? c.fileFailed
      : lesson.missing
        ? c.missing[lesson.missing]
        : lesson.asset?.status === 'processing'
          ? c.fileProcessing
          : null;

  return (
    <li
      ref={row}
      className={cn('relative flex flex-wrap items-start gap-2 p-3', dragging && 'opacity-50')}
    >
      <DropLine edge={edge} />
      {editable ? <DragHandle ref={handle} /> : null}
      <div className="flex min-w-48 flex-1 flex-col gap-0.5">
        <p className="font-medium break-words">
          <span className="text-muted-foreground">{number}</span> {lesson.title}
        </p>
        <p className="text-sm text-muted-foreground">{details.join(' · ')}</p>
        {problem ? (
          <p className="flex items-center gap-1 text-sm text-warning">
            <TriangleAlert aria-hidden="true" className="size-4 shrink-0" />
            {problem}
          </p>
        ) : null}
      </div>
      {editable ? (
        <div className="flex flex-wrap gap-1">
          <Sheet
            open={panelOpen}
            onOpenChange={(open) => {
              setPanelOpen(open);
              if (!open && openLesson === lesson.id) onArrivalDone?.();
            }}
          >
            <SheetTrigger asChild>
              <Button
                type="button"
                variant="outline"
                size="sm"
                data-edit={lesson.id}
                aria-label={c.edit(lesson.title)}
              >
                <Pencil aria-hidden="true" />
                {c.editShort}
              </Button>
            </SheetTrigger>
            {panelOpen ? (
              <LessonPanel
                courseId={courseId}
                lesson={lesson}
                version={version}
                onSaved={onSaved}
                onConflict={() => {
                  setPanelOpen(false);
                  onConflict();
                }}
              />
            ) : null}
          </Sheet>
          <MoveButtons
            id={lesson.id}
            title={lesson.title}
            index={index}
            total={total}
            onMove={onMove}
          />
          {otherModules.length > 0 ? (
            <DropdownMenu modal={false}>
              <DropdownMenuTrigger asChild>
                <IconButton
                  label={`${c.moveTo}: ${lesson.title}`}
                  icon={<FolderInput />}
                  variant="outline"
                  size="icon-sm"
                  data-lesson-menu={lesson.id}
                />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuLabel>{c.moveTo}</DropdownMenuLabel>
                {otherModules.map((m) => (
                  <DropdownMenuItem key={m.id} onSelect={() => onMoveTo(m)}>
                    {c.moveToModule(m.title)}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          ) : null}
          <ConfirmDialog
            trigger={
              <IconButton
                label={c.deleteLessonLabel(lesson.title)}
                icon={<Trash2 />}
                variant="outline"
                size="icon-sm"
              />
            }
            title={c.deleteLessonTitle(lesson.title)}
            impact={c.deleteLessonImpact}
            confirmLabel={c.deleteConfirm}
            destructive
            onCloseAutoFocus={afterDelete}
            onConfirm={() =>
              onDelete(
                (csrf, v) => deleteLesson(courseId, lesson.id, v, csrf),
                () => c.announce.lessonDeleted(lesson.title),
              )
            }
          />
        </div>
      ) : null}
    </li>
  );
}

function MoveButtons({
  id,
  title,
  index,
  total,
  onMove,
}: {
  id: string;
  title: string;
  index: number;
  total: number;
  onMove: (dir: 'up' | 'down') => void;
}) {
  return (
    <>
      <IconButton
        label={c.moveUp(title)}
        icon={<ArrowUp />}
        variant="outline"
        size="icon-sm"
        data-move={`${id}|up`}
        disabled={index === 0}
        onClick={() => onMove('up')}
      />
      <IconButton
        label={c.moveDown(title)}
        icon={<ArrowDown />}
        variant="outline"
        size="icon-sm"
        data-move={`${id}|down`}
        disabled={index === total - 1}
        onClick={() => onMove('down')}
      />
    </>
  );
}

/** The drag handle: pointer only, hidden from assistive technology — the buttons do the same by keyboard (D-139). */
function DragHandle({ ref }: { ref: React.Ref<HTMLDivElement> }) {
  return (
    <div
      ref={ref}
      aria-hidden="true"
      className="flex h-8 w-6 shrink-0 cursor-grab touch-none items-center justify-center text-muted-foreground active:cursor-grabbing"
    >
      <GripVertical className="size-4" />
    </div>
  );
}

function DropLine({ edge }: { edge: Edge | null }) {
  if (!edge) return null;
  return (
    <span
      aria-hidden="true"
      className={cn(
        'pointer-events-none absolute inset-x-0 h-0.5 bg-primary',
        edge === 'top' ? '-top-px' : '-bottom-px',
      )}
    />
  );
}

function RenameModuleForm({
  courseId,
  module,
  mutate,
  onDone,
}: {
  courseId: string;
  module: ContentModule;
  mutate: Mutate;
  onDone: () => void;
}) {
  const [title, setTitle] = React.useState(module.title);
  const [error, setError] = React.useState<string | undefined>();
  const inputRef = React.useRef<HTMLInputElement>(null);
  React.useEffect(() => inputRef.current?.select(), []);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const next = title.trim();
    if (next.length < 1 || next.length > 120) {
      setError(c.errors.titleInvalid);
      inputRef.current?.focus();
      return;
    }
    if (next === module.title) return onDone();
    const outcome = await mutate(
      (csrf, version) => renameModule(courseId, module.id, version, next, csrf),
      () => c.announce.moduleRenamed(next),
      { ownFieldErrors: true },
    );
    if (outcome.ok) onDone();
    if (!outcome.ok && outcome.field) {
      setError(outcome.message);
      inputRef.current?.focus();
    }
  }

  return (
    <form
      onSubmit={submit}
      noValidate
      className="flex flex-wrap items-end gap-2"
      onKeyDown={(e) => {
        if (e.key === 'Escape') onDone();
      }}
    >
      <FormField label={c.renameLabel} error={error} required className="min-w-48 flex-1">
        {(field) => (
          <Input
            {...field}
            ref={inputRef}
            value={title}
            maxLength={120}
            autoComplete="off"
            onChange={(e) => setTitle(e.target.value)}
          />
        )}
      </FormField>
      <Button type="submit" size="sm">
        {c.saveName}
      </Button>
      <Button type="button" size="sm" variant="outline" onClick={onDone}>
        {c.cancel}
      </Button>
    </form>
  );
}

function AddLessonForm({
  courseId,
  module,
  mutate,
}: {
  courseId: string;
  module: ContentModule;
  mutate: Mutate;
}) {
  const [title, setTitle] = React.useState('');
  const [type, setType] = React.useState<LessonType>('text');
  const [error, setError] = React.useState<string | undefined>();
  const inputRef = React.useRef<HTMLInputElement>(null);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const next = title.trim();
    if (next.length < 1 || next.length > 120) {
      setError(c.errors.titleInvalid);
      inputRef.current?.focus();
      return;
    }
    setError(undefined);
    const outcome = await mutate(
      (csrf, version) => addLesson(courseId, module.id, { version, title: next, type }, csrf),
      () => c.announce.lessonAdded(next, module.title),
      { ownFieldErrors: true },
    );
    if (!outcome.ok && outcome.field) {
      setError(outcome.message);
      inputRef.current?.focus();
    }
    if (outcome.ok) {
      setTitle('');
      inputRef.current?.focus();
    }
  }

  return (
    <form
      onSubmit={submit}
      noValidate
      aria-label={c.addLessonTo(module.title)}
      className="flex flex-wrap items-end gap-2 border-t pt-3"
    >
      <FormField label={c.newLessonTitle} error={error} required className="min-w-48 flex-1">
        {(field) => (
          <Input
            {...field}
            ref={inputRef}
            value={title}
            maxLength={120}
            autoComplete="off"
            onChange={(e) => setTitle(e.target.value)}
          />
        )}
      </FormField>
      <FormField label={c.newLessonType} className="w-36">
        {(field) => (
          <Select value={type} onValueChange={(v) => setType(v as LessonType)}>
            <SelectTrigger {...field} className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {TYPES.map((option) => (
                <SelectItem key={option} value={option}>
                  {c.types[option]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </FormField>
      <Button type="submit" variant="outline">
        <Plus aria-hidden="true" />
        {c.addLesson}
      </Button>
    </form>
  );
}

function AddModuleForm({ courseId, mutate }: { courseId: string; mutate: Mutate }) {
  const [title, setTitle] = React.useState('');
  const [error, setError] = React.useState<string | undefined>();
  const inputRef = React.useRef<HTMLInputElement>(null);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const next = title.trim();
    if (next.length < 1 || next.length > 120) {
      setError(c.errors.titleInvalid);
      inputRef.current?.focus();
      return;
    }
    setError(undefined);
    const outcome = await mutate(
      (csrf, version) => addModule(courseId, version, next, csrf),
      () => c.announce.moduleAdded(next),
      { ownFieldErrors: true },
    );
    if (!outcome.ok && outcome.field) {
      setError(outcome.message);
      inputRef.current?.focus();
    }
    if (outcome.ok) {
      setTitle('');
      inputRef.current?.focus();
    }
  }

  return (
    <form
      onSubmit={submit}
      noValidate
      className="flex flex-wrap items-end gap-2 rounded-xl border border-dashed p-4"
    >
      <FormField label={c.addModuleLabel} error={error} required className="min-w-48 flex-1">
        {(field) => (
          <Input
            {...field}
            ref={inputRef}
            value={title}
            maxLength={120}
            autoComplete="off"
            onChange={(e) => setTitle(e.target.value)}
          />
        )}
      </FormField>
      <Button type="submit">
        <Plus aria-hidden="true" />
        {c.addModule}
      </Button>
    </form>
  );
}
