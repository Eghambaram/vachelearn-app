'use client';

import * as React from 'react';
import {
  ASSET_RULES,
  CONTENT_LIMITS,
  LESSON_ASSET_KIND,
  type ContentLesson,
  type CourseContentView,
  type LessonDetailView,
  type UpdateLessonBody,
} from '@vachelearn/contracts';
import { FormField } from '@/components/form-field';
import { InlineAlert, useFocusOnChange } from '@/components/inline-alert';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { Textarea } from '@/components/ui/textarea';
import { currentSession } from '@/lib/api/auth';
import { uploadAsset } from '@/lib/api/course-admin';
import { LibraryPicker } from '@/features/content-library/library-picker';
import { readLesson, updateLesson } from '@/lib/api/course-content';
import { getMessages } from '@/lib/i18n';
import { contentErrorMessage, lessonFileMessage } from './messages';

// English only for now (D-028); becomes per-request when a second language is added.
const t = getMessages();
const c = t.courseContent;
const p = c.panel;

type Fields = {
  title: string;
  required: boolean;
  duration: string;
  body: string;
  url: string;
  assetId: string | null;
  fileName: string | null;
};
type FieldErrors = Partial<Record<'title' | 'duration' | 'body' | 'url' | 'file', string>>;

const fieldsOf = (l: LessonDetailView): Fields => ({
  title: l.title,
  required: l.required,
  duration: l.durationMinutes === null ? '' : String(l.durationMinutes),
  body: l.body ?? '',
  url: l.url ?? '',
  assetId: l.asset?.id ?? null,
  fileName: l.asset?.fileName ?? null,
});

const httpsAddress = (value: string) => {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password && url.hostname !== '';
  } catch {
    return false;
  }
};

/**
 * The lesson editor (Slice 3.5b): a side panel with the fields every lesson has (title, required, duration) and the
 * content of its own type only (D-136) — text, a web address, a file, or nothing for a quiz. Saving sends only what
 * changed, with the outline's token; the answer is the whole outline, handed to the editor. The type is fixed (D-137).
 */
export function LessonPanel({
  courseId,
  lesson,
  version,
  onSaved,
  onConflict,
}: {
  courseId: string;
  lesson: ContentLesson;
  /** The outline's current token. */
  version: number;
  onSaved: (view: CourseContentView, title: string) => void;
  onConflict: () => void;
}) {
  const kind = LESSON_ASSET_KIND[lesson.type] ?? null;
  const [detail, setDetail] = React.useState<LessonDetailView | null>(null);
  const [loadFailed, setLoadFailed] = React.useState(false);
  const [values, setValues] = React.useState<Fields | null>(null);
  const [errors, setErrors] = React.useState<FieldErrors>({});
  const [message, setMessage] = React.useState<{ tone: 'success' | 'danger'; text: string } | null>(
    null,
  );
  const [conflict, setConflict] = React.useState(false);
  const [pending, setPending] = React.useState(false);
  const [uploading, setUploading] = React.useState(false);
  const [fileNote, setFileNote] = React.useState<string | null>(null);
  const statusRef = useFocusOnChange<HTMLDivElement>(
    conflict ? 'conflict' : (message?.text ?? null),
  );
  const refs = {
    title: React.useRef<HTMLInputElement>(null),
    duration: React.useRef<HTMLInputElement>(null),
    body: React.useRef<HTMLTextAreaElement>(null),
    url: React.useRef<HTMLInputElement>(null),
    file: React.useRef<HTMLInputElement>(null),
  };

  // The lesson with its text, read when the panel opens (and again on "Try again").
  const [attempt, setAttempt] = React.useState(0);
  React.useEffect(() => {
    let live = true;
    void readLesson(courseId, lesson.id).then((result) => {
      if (!live) return;
      if (!result.ok) return setLoadFailed(true);
      setDetail(result.data);
      setValues(fieldsOf(result.data));
    });
    return () => {
      live = false;
    };
  }, [courseId, lesson.id, attempt]);
  const retry = () => {
    setLoadFailed(false);
    setAttempt((n) => n + 1);
  };

  // An edit makes the last "saved" or "nothing changed" message stale.
  const set = <K extends keyof Fields>(key: K, value: Fields[K]) => {
    setValues((v) => (v ? { ...v, [key]: value } : v));
    setMessage(null);
  };

  async function chooseFile(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || uploading || !kind) return;
    setUploading(true);
    setFileNote(null);
    setErrors((e) => ({ ...e, file: undefined }));
    const session = await currentSession();
    const result = session.ok ? await uploadAsset(kind, file, session.data.csrfToken) : session;
    setUploading(false);
    if (result.ok) {
      set('assetId', result.data.id);
      set('fileName', result.data.fileName);
      setFileNote(p.fileUploaded);
      return;
    }
    setErrors((e) => ({ ...e, file: lessonFileMessage(kind)(result) }));
    refs.file.current?.focus();
  }

  function changes(saved: Fields, now: Fields): Omit<UpdateLessonBody, 'version'> {
    const patch: Omit<UpdateLessonBody, 'version'> = {};
    if (now.title.trim() !== saved.title) patch.title = now.title.trim();
    if (now.required !== saved.required) patch.required = now.required;
    if (now.duration.trim() !== saved.duration)
      patch.durationMinutes = now.duration.trim() === '' ? null : Number(now.duration.trim());
    if (lesson.type === 'text' && now.body.trim() !== saved.body.trim())
      patch.body = now.body.trim() === '' ? null : now.body;
    if (lesson.type === 'link' && now.url.trim() !== saved.url)
      patch.url = now.url.trim() === '' ? null : now.url.trim();
    if (kind && now.assetId !== saved.assetId) patch.assetId = now.assetId;
    return patch;
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!values || !detail || pending || uploading) return;
    const local: FieldErrors = {};
    const title = values.title.trim();
    if (title.length < 1 || title.length > 120) local.title = c.errors.titleInvalid;
    const duration = values.duration.trim();
    if (duration && !(/^\d+$/.test(duration) && Number(duration) <= 600))
      local.duration = c.errors.durationInvalid;
    if (values.body.length > CONTENT_LIMITS.textChars) local.body = c.errors.bodyInvalid;
    if (values.url.trim() && !httpsAddress(values.url.trim())) local.url = c.errors.urlInvalid;
    setErrors(local);
    const first = (['title', 'duration', 'body', 'url'] as const).find((k) => local[k]);
    if (first) return refs[first].current?.focus();

    const patch = changes(fieldsOf(detail), values);
    if (Object.keys(patch).length === 0) {
      setMessage({ tone: 'success', text: p.nothingChanged });
      return;
    }
    setPending(true);
    setMessage(null);
    const session = await currentSession();
    const result = session.ok
      ? await updateLesson(courseId, lesson.id, { version, ...patch }, session.data.csrfToken)
      : session;
    setPending(false);
    if (result.ok) {
      const saved = result.data.modules.flatMap((m) => m.lessons).find((l) => l.id === lesson.id);
      // The saved state, as the API now holds it (the text is not in the outline: keep what was sent).
      const next: LessonDetailView = {
        ...detail,
        ...(saved ?? {}),
        body:
          lesson.type === 'text' ? (values.body.trim() === '' ? null : values.body.trim()) : null,
        version: result.data.version,
      };
      setDetail(next);
      setValues(fieldsOf(next));
      setFileNote(null);
      setMessage({ tone: 'success', text: p.saved });
      onSaved(result.data, next.title);
      return;
    }
    if (result.status === 409 && result.error.code === 'CONFLICT') {
      setConflict(true);
      return;
    }
    const text = contentErrorMessage(result);
    const field = result.error.fieldErrors?.[0]?.field;
    const key =
      field === 'durationMinutes'
        ? 'duration'
        : field === 'assetId'
          ? 'file'
          : (['title', 'body', 'url'] as const).find((k) => k === field);
    if (key) setErrors({ [key]: text });
    setMessage({ tone: 'danger', text });
  }

  const typeName = c.types[lesson.type];
  const asset = detail?.asset ?? null;
  const unsavedFile = values && detail ? values.assetId !== (detail.asset?.id ?? null) : false;

  return (
    <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-lg" closeLabel={p.close}>
      <SheetHeader className="pr-12">
        <SheetTitle className="break-words">{p.title(lesson.title)}</SheetTitle>
        <SheetDescription>
          {p.description(typeName, c.rules[lesson.completionRule])}
        </SheetDescription>
      </SheetHeader>
      <div className="flex flex-col gap-4 px-4 pb-4">
        {loadFailed ? (
          <InlineAlert tone="danger">
            <span className="flex flex-col gap-2">
              <span>{p.loadFailed}</span>
              <span>
                <Button type="button" size="sm" variant="outline" onClick={retry}>
                  {p.retry}
                </Button>
              </span>
            </span>
          </InlineAlert>
        ) : !values ? (
          <p role="status" className="text-sm text-muted-foreground">
            {p.loading}
          </p>
        ) : (
          <form onSubmit={submit} noValidate className="flex flex-col gap-4">
            {conflict ? (
              <InlineAlert ref={statusRef} tone="danger">
                <span className="flex flex-col gap-2">
                  <span className="font-medium">{c.conflictTitle}</span>
                  <span>{c.conflictBody}</span>
                  <span>
                    <Button type="button" size="sm" variant="outline" onClick={onConflict}>
                      {c.reload}
                    </Button>
                  </span>
                </span>
              </InlineAlert>
            ) : message ? (
              <InlineAlert ref={statusRef} tone={message.tone}>
                {message.text}
              </InlineAlert>
            ) : null}
            <FormField label={p.lessonTitle} help={p.titleHelp} error={errors.title} required>
              {(field) => (
                <Input
                  {...field}
                  ref={refs.title}
                  value={values.title}
                  maxLength={120}
                  autoComplete="off"
                  onChange={(e) => set('title', e.target.value)}
                />
              )}
            </FormField>
            <div className="flex items-center gap-2">
              <Checkbox
                id={`lesson-${lesson.id}-required`}
                checked={values.required}
                onCheckedChange={(checked) => set('required', checked === true)}
              />
              <Label htmlFor={`lesson-${lesson.id}-required`}>{p.required}</Label>
            </div>
            <FormField label={p.duration} help={p.durationHelp} error={errors.duration}>
              {(field) => (
                <Input
                  {...field}
                  ref={refs.duration}
                  value={values.duration}
                  inputMode="numeric"
                  className="w-32"
                  maxLength={3}
                  onChange={(e) => set('duration', e.target.value)}
                />
              )}
            </FormField>

            {lesson.type === 'text' ? (
              <FormField label={p.body} help={p.bodyHelp} error={errors.body}>
                {(field) => (
                  <Textarea
                    {...field}
                    ref={refs.body}
                    value={values.body}
                    rows={12}
                    maxLength={CONTENT_LIMITS.textChars}
                    onChange={(e) => set('body', e.target.value)}
                  />
                )}
              </FormField>
            ) : null}

            {lesson.type === 'link' ? (
              <FormField label={p.url} help={p.urlHelp} error={errors.url}>
                {(field) => (
                  <Input
                    {...field}
                    ref={refs.url}
                    value={values.url}
                    type="url"
                    inputMode="url"
                    maxLength={CONTENT_LIMITS.urlChars}
                    autoComplete="off"
                    placeholder="https://"
                    onChange={(e) => set('url', e.target.value)}
                  />
                )}
              </FormField>
            ) : null}

            {kind ? (
              <FormField
                label={values.assetId ? p.fileReplace(kind) : p.fileChoose(kind)}
                help={p.fileHelp(kind)}
                error={errors.file}
              >
                {(field) => (
                  <div className="flex flex-col gap-2">
                    <Input
                      {...field}
                      ref={refs.file}
                      type="file"
                      accept={ASSET_RULES[kind].types.join(',')}
                      // Busy, not disabled: a disabled input would drop keyboard focus (UX review 3.5b).
                      aria-disabled={uploading || undefined}
                      onClick={(e) => uploading && e.preventDefault()}
                      onChange={chooseFile}
                    />
                    <LibraryPicker
                      kind={kind}
                      onChoose={(item) => {
                        setErrors((e) => ({ ...e, file: undefined }));
                        set('assetId', item.file.assetId);
                        set('fileName', item.file.fileName);
                        setFileNote(t.contentLibrary.pickerChosen(item.title));
                      }}
                    />
                    <p role="status" className="text-sm text-muted-foreground">
                      {uploading
                        ? p.fileUploading
                        : unsavedFile && values.fileName
                          ? `${fileNote ?? ''} ${p.filePending(values.fileName)}`.trim()
                          : asset
                            ? `${p.fileCurrent(asset.fileName)} · ${p.fileStatus[asset.status]}`
                            : p.fileNone}
                    </p>
                    {!unsavedFile && asset?.status === 'failed' ? (
                      <p className="text-sm text-danger">{c.fileFailed}</p>
                    ) : null}
                  </div>
                )}
              </FormField>
            ) : null}

            {lesson.type === 'assessment' ? (
              <p className="rounded-md border border-dashed p-3 text-sm text-muted-foreground">
                {p.quiz}
              </p>
            ) : null}

            <p className="text-sm text-muted-foreground">{c.typeHelp}</p>
            <SheetFooter className="flex-row justify-start gap-2 p-0">
              <Button type="submit" disabled={uploading} aria-disabled={pending || undefined}>
                {pending ? p.saving : p.save}
              </Button>
            </SheetFooter>
          </form>
        )}
      </div>
    </SheetContent>
  );
}
