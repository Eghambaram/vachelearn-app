'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ASSET_RULES, CourseLanguage, type ContentItemKind } from '@vachelearn/contracts';
import { FormField } from '@/components/form-field';
import { InlineAlert, useFocusOnChange } from '@/components/inline-alert';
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
import { lessonFileMessage, libraryErrorMessage } from '@/features/course-admin/messages';
import { currentSession } from '@/lib/api/auth';
import { updateContentItem } from '@/lib/api/content-library';
import { uploadAsset } from '@/lib/api/course-admin';
import { getMessages } from '@/lib/i18n';

// English only for now (D-028); becomes per-request when a second language is added.
const t = getMessages();
const l = t.contentLibrary;
const NONE = 'none';
const ACCEPT = [...ASSET_RULES.video.types, ...ASSET_RULES.document.types].join(',');

/** The library kind of a chosen file, from the browser's type (the API checks the contents again). */
export function kindOf(file: File): ContentItemKind | null {
  if ((ASSET_RULES.video.types as readonly string[]).includes(file.type)) return 'video';
  if ((ASSET_RULES.document.types as readonly string[]).includes(file.type)) return 'document';
  return null;
}

type FieldName = 'file' | 'title' | 'description' | 'duration';

/**
 * Add content (Slice 3.9b, D-158): one video or PDF, uploaded with the existing upload (D-131, checked by its
 * contents), then its title and details saved on the new library item. Opens the item when done.
 */
export function AddContentForm() {
  const router = useRouter();
  const [file, setFile] = React.useState<File | null>(null);
  const [language, setLanguage] = React.useState<string>(NONE);
  const [errors, setErrors] = React.useState<Partial<Record<FieldName, string>>>({});
  const [error, setError] = React.useState<string | null>(null);
  const [stage, setStage] = React.useState<'idle' | 'uploading' | 'saving'>('idle');
  const errorRef = useFocusOnChange<HTMLDivElement>(error);
  const fileRef = React.useRef<HTMLInputElement>(null);
  const refs = {
    file: fileRef,
    title: React.useRef<HTMLInputElement>(null),
    description: React.useRef<HTMLTextAreaElement>(null),
    duration: React.useRef<HTMLInputElement>(null),
  };

  React.useEffect(() => fileRef.current?.focus(), []);

  function fail(found: Partial<Record<FieldName, string>>) {
    setErrors(found);
    const first = (['file', 'title', 'description', 'duration'] as const).find((k) => found[k]);
    if (first) refs[first].current?.focus();
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (stage !== 'idle') return;
    setError(null);
    const data = new FormData(event.currentTarget);
    const title = String(data.get('title') ?? '').trim();
    const description = String(data.get('description') ?? '').trim();
    const durationText = String(data.get('duration') ?? '').trim();
    const duration = durationText === '' ? null : Number(durationText);
    const kind = file ? kindOf(file) : null;
    const local: Partial<Record<FieldName, string>> = {
      file: !file ? l.fileRequired : !kind ? l.fileUnsupported : undefined,
      title: title.length > 200 ? l.errors.title : undefined,
      description: description.length > 2000 ? l.errors.description : undefined,
      duration:
        duration !== null && !(Number.isInteger(duration) && duration >= 1 && duration <= 1440)
          ? l.errors.duration
          : undefined,
    };
    if (Object.values(local).some(Boolean) || !file || !kind) return fail(local);
    setErrors({});

    setStage('uploading');
    const session = await currentSession();
    if (!session.ok) {
      setStage('idle');
      return setError(libraryErrorMessage(session));
    }
    const uploaded = await uploadAsset(kind, file, session.data.csrfToken);
    if (!uploaded.ok) {
      setStage('idle');
      return fail({ file: lessonFileMessage(kind)(uploaded) });
    }
    const itemId = uploaded.data.contentItemId;
    if (!itemId) {
      setStage('idle');
      return setError(l.errors.invalid);
    }
    const details = {
      ...(title ? { title } : {}),
      ...(description ? { description } : {}),
      ...(language !== NONE ? { language } : {}),
      ...(duration !== null ? { durationMinutes: duration } : {}),
    };
    let saved = true;
    if (Object.keys(details).length > 0) {
      setStage('saving');
      // A new item is version 1: nobody else has seen it yet.
      const result = await updateContentItem(
        itemId,
        { version: 1, ...details },
        session.data.csrfToken,
      );
      saved = result.ok;
    }
    router.push(`/admin/library/${itemId}?added=${saved ? '1' : 'details'}`);
  }

  const busy = stage !== 'idle';
  return (
    <form onSubmit={submit} noValidate className="flex max-w-2xl flex-col gap-4">
      <p className="text-sm text-muted-foreground">{l.newDescription}</p>
      {error ? (
        <InlineAlert ref={errorRef} tone="danger">
          {error}
        </InlineAlert>
      ) : null}
      <FormField label={l.file} help={l.fileHelp} error={errors.file} required>
        {(field) => (
          <Input
            {...field}
            ref={refs.file}
            name="file"
            type="file"
            accept={ACCEPT}
            aria-disabled={busy || undefined}
            onClick={(e) => busy && e.preventDefault()}
            onChange={(e) => {
              setFile(e.target.files?.[0] ?? null);
              setErrors((x) => ({ ...x, file: undefined }));
            }}
          />
        )}
      </FormField>
      <FormField label={l.itemTitle} help={l.itemTitleHelp} error={errors.title}>
        {(field) => (
          <Input {...field} ref={refs.title} name="title" maxLength={200} autoComplete="off" />
        )}
      </FormField>
      <FormField label={l.itemDescription} help={l.itemDescriptionHelp} error={errors.description}>
        {(field) => (
          <Textarea
            {...field}
            ref={refs.description}
            name="description"
            rows={4}
            maxLength={2000}
          />
        )}
      </FormField>
      <div className="flex flex-col gap-4 sm:flex-row">
        <FormField label={l.language} className="sm:w-56">
          {(field) => (
            <Select value={language} onValueChange={setLanguage}>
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
              ref={refs.duration}
              name="duration"
              inputMode="numeric"
              maxLength={4}
              className="w-32"
            />
          )}
        </FormField>
      </div>
      <p role="status" className="text-sm text-muted-foreground">
        {stage === 'uploading' ? l.uploading : stage === 'saving' ? l.saving : ''}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" aria-disabled={busy || undefined}>
          {busy ? (stage === 'uploading' ? l.uploading : l.saving) : l.uploadAndSave}
        </Button>
        <Button asChild variant="outline">
          <Link href="/admin/library">{l.cancel}</Link>
        </Button>
      </div>
    </form>
  );
}
