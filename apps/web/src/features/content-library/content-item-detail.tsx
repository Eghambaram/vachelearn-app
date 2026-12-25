'use client';

import * as React from 'react';
import Link from 'next/link';
import { CourseLanguage, type ContentItemView } from '@vachelearn/contracts';
import { FormField } from '@/components/form-field';
import { InlineAlert, useFocusOnChange } from '@/components/inline-alert';
import { ReasonDialog } from '@/components/reason-dialog';
import { StatusBadge } from '@/components/status-badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { libraryErrorMessage } from '@/features/course-admin/messages';
import { PreviewDocument, PreviewVideo } from '@/features/course-admin/preview-file';
import { currentSession } from '@/lib/api/auth';
import { setContentItemArchived, updateContentItem } from '@/lib/api/content-library';
import { formatDate, formatFileSize } from '@/lib/format';
import { getMessages } from '@/lib/i18n';
import { KindLabel } from './library-list';

// English only for now (D-028); becomes per-request when a second language is added.
const t = getMessages();
const l = t.contentLibrary;
const NONE = 'none';

type Fields = { title: string; description: string; language: string; duration: string };
const fieldsOf = (i: ContentItemView): Fields => ({
  title: i.title,
  description: i.description ?? '',
  language: i.language ?? NONE,
  duration: i.durationMinutes === null ? '' : String(i.durationMinutes),
});

/**
 * One Content library item (Slice 3.9b, D-158): a preview of its file, its details (editable by `content.manage`
 * holders, saved with the version read), where it is used, and archive / restore with a reason. Every answer replaces
 * the shown item with the API's, never a local guess.
 */
export function ContentItemDetail({
  item: initial,
  canManage,
  arrival,
}: {
  item: ContentItemView;
  canManage: boolean;
  /** `added`: just uploaded; `details`: uploaded, but its details were refused. */
  arrival: 'added' | 'details' | null;
}) {
  const [item, setItem] = React.useState(initial);
  const [values, setValues] = React.useState<Fields>(fieldsOf(initial));
  const [errors, setErrors] = React.useState<Partial<Record<keyof Fields, string>>>({});
  const [message, setMessage] = React.useState<{ tone: 'success' | 'danger'; text: string } | null>(
    arrival === 'added'
      ? { tone: 'success', text: l.added(initial.title) }
      : arrival === 'details'
        ? { tone: 'danger', text: l.addedButDetails }
        : null,
  );
  const [pending, setPending] = React.useState(false);
  const statusRef = useFocusOnChange<HTMLDivElement>(message?.text ?? null);
  const set = <K extends keyof Fields>(key: K, value: Fields[K]) => {
    setValues((v) => ({ ...v, [key]: value }));
    setMessage(null);
  };

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const title = values.title.trim();
    const description = values.description.trim();
    const duration = values.duration.trim() === '' ? null : Number(values.duration.trim());
    const local = {
      title: title.length < 1 || title.length > 200 ? l.errors.title : undefined,
      description: description.length > 2000 ? l.errors.description : undefined,
      duration:
        duration !== null && !(Number.isInteger(duration) && duration >= 1 && duration <= 1440)
          ? l.errors.duration
          : undefined,
    };
    setErrors(local);
    if (Object.values(local).some(Boolean)) return;
    const language = values.language === NONE ? null : values.language;
    const patch = {
      ...(title !== item.title ? { title } : {}),
      ...(description !== (item.description ?? '') ? { description: description || null } : {}),
      ...(language !== item.language ? { language } : {}),
      ...(duration !== item.durationMinutes ? { durationMinutes: duration } : {}),
    };
    if (Object.keys(patch).length === 0) {
      setMessage({ tone: 'success', text: l.nothingChanged });
      return;
    }
    setPending(true);
    const session = await currentSession();
    const result = session.ok
      ? await updateContentItem(
          item.id,
          { version: item.version, ...patch },
          session.data.csrfToken,
        )
      : session;
    setPending(false);
    if (result.ok) {
      setItem(result.data);
      setValues(fieldsOf(result.data));
      setMessage({ tone: 'success', text: l.saved });
      return;
    }
    const text = libraryErrorMessage(result);
    const field = result.error.fieldErrors?.[0]?.field;
    const key =
      field === 'durationMinutes'
        ? 'duration'
        : (['title', 'description'] as const).find((k) => k === field);
    if (key) setErrors({ [key]: text });
    setMessage({ tone: 'danger', text });
  }

  async function lifecycle(archived: boolean, reason: string): Promise<string | null> {
    const session = await currentSession();
    const result = session.ok
      ? await setContentItemArchived(item.id, archived, reason, session.data.csrfToken)
      : session;
    if (!result.ok) return libraryErrorMessage(result);
    setItem(result.data);
    setValues(fieldsOf(result.data));
    setMessage({ tone: 'success', text: archived ? l.archivedDone : l.restoredDone });
    return null;
  }

  const asset = {
    id: item.file.assetId,
    kind: item.kind,
    fileName: item.file.fileName,
    status: item.file.status,
  };
  const archived = item.status === 'archived';

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-3">
        <StatusBadge entity="catalogItem" status={item.status} />
        <KindLabel kind={item.kind} />
        <span className="text-sm text-muted-foreground">
          {l.addedBy(item.createdBy?.displayName ?? null, formatDate(item.createdAt))}
        </span>
        {canManage ? (
          <div className="ms-auto">
            <ReasonDialog
              trigger={
                <Button type="button" variant="outline" size="sm">
                  {archived ? l.restore : l.archive}
                </Button>
              }
              title={archived ? l.restoreTitle(item.title) : l.archiveTitle(item.title)}
              impact={archived ? l.restoreImpact : l.archiveImpact(item.usedInLessons)}
              confirmLabel={archived ? l.restore : l.archive}
              reasonLabel={l.reason}
              reasonHelp={l.reasonHelp}
              reasonError={l.reasonError}
              destructive={!archived}
              onCloseAutoFocus={(event) => {
                if (!message) return;
                event.preventDefault();
                statusRef.current?.focus();
              }}
              onConfirm={(reason) => lifecycle(!archived, reason)}
            />
          </div>
        ) : null}
      </div>

      {message ? (
        <InlineAlert ref={statusRef} tone={message.tone} className="max-w-3xl">
          {message.text}
        </InlineAlert>
      ) : null}
      {archived && item.archivedAt ? (
        <p className="text-sm text-muted-foreground">
          {l.archivedNotice(formatDate(item.archivedAt), item.archivedReason)}
        </p>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-2">
        <section aria-labelledby="item-preview" className="flex flex-col gap-3">
          <h2 id="item-preview" className="text-lg font-semibold">
            {l.preview}
          </h2>
          {item.kind === 'video' ? (
            <PreviewVideo asset={asset} title={item.title} />
          ) : (
            <PreviewDocument asset={asset} />
          )}
          <p className="text-sm text-muted-foreground break-all">
            {l.fileInfo(
              item.file.fileName,
              formatFileSize(item.file.sizeBytes),
              item.file.contentType,
            )}
          </p>
        </section>

        <section aria-labelledby="item-details" className="flex flex-col gap-3">
          <h2 id="item-details" className="text-lg font-semibold">
            {l.details}
          </h2>
          <form onSubmit={save} noValidate className="flex flex-col gap-4">
            <FormField label={l.itemTitle} error={errors.title} required>
              {(field) => (
                <Input
                  {...field}
                  value={values.title}
                  maxLength={200}
                  readOnly={!canManage}
                  onChange={(e) => set('title', e.target.value)}
                />
              )}
            </FormField>
            <FormField
              label={l.itemDescription}
              help={l.itemDescriptionHelp}
              error={errors.description}
            >
              {(field) => (
                <Textarea
                  {...field}
                  value={values.description}
                  rows={4}
                  maxLength={2000}
                  readOnly={!canManage}
                  onChange={(e) => set('description', e.target.value)}
                />
              )}
            </FormField>
            <div className="flex flex-col gap-4 sm:flex-row">
              <FormField label={l.language} className="sm:w-56">
                {(field) => (
                  <Select
                    value={values.language}
                    onValueChange={(v) => set('language', v)}
                    disabled={!canManage}
                  >
                    <SelectTrigger {...field} className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NONE}>{l.noLanguage}</SelectItem>
                      {CourseLanguage.options.map((code) => (
                        <SelectItem key={code} value={code}>
                          {t.courseAdmin.languages[code]}
                        </SelectItem>
                      ))}
                      {values.language !== NONE &&
                      !(CourseLanguage.options as readonly string[]).includes(values.language) ? (
                        <SelectItem value={values.language}>{values.language}</SelectItem>
                      ) : null}
                    </SelectContent>
                  </Select>
                )}
              </FormField>
              <FormField
                label={l.duration}
                help={l.durationHelp}
                error={errors.duration}
                className="sm:w-56"
              >
                {(field) => (
                  <Input
                    {...field}
                    value={values.duration}
                    inputMode="numeric"
                    maxLength={4}
                    className="w-32"
                    readOnly={!canManage}
                    onChange={(e) => set('duration', e.target.value)}
                  />
                )}
              </FormField>
            </div>
            {canManage ? (
              <div>
                <Button type="submit" aria-disabled={pending || undefined}>
                  {pending ? l.saving : l.save}
                </Button>
              </div>
            ) : null}
          </form>
        </section>
      </div>

      <section aria-labelledby="item-usage" className="flex flex-col gap-3">
        <h2 id="item-usage" className="text-lg font-semibold">
          {l.usageTitle}
        </h2>
        {item.usage.length === 0 ? (
          <p className="text-sm text-muted-foreground">{l.usageEmpty}</p>
        ) : (
          <div className="overflow-x-auto rounded-xl border">
            <table className="w-full text-sm">
              <caption className="sr-only">{l.usageTitle}</caption>
              <thead className="bg-muted/50 text-left">
                <tr>
                  <th scope="col" className="px-4 py-2 font-medium">
                    {l.usageColumns.course}
                  </th>
                  <th scope="col" className="px-4 py-2 font-medium">
                    {l.usageColumns.version}
                  </th>
                  <th scope="col" className="px-4 py-2 font-medium">
                    {l.usageColumns.lesson}
                  </th>
                </tr>
              </thead>
              <tbody>
                {item.usage.map((u) => (
                  <tr key={u.lessonId} className="border-t">
                    <td className="px-4 py-2">
                      <Link
                        href={`/admin/courses/${u.courseId}/content`}
                        className="font-medium text-primary underline-offset-4 hover:underline"
                      >
                        {u.courseTitle}
                      </Link>
                    </td>
                    <td className="px-4 py-2">
                      {u.versionNumber === null ? l.usageDraft : l.usageVersion(u.versionNumber)}
                    </td>
                    <td className="px-4 py-2">{u.lessonTitle}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
