'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import {
  BRAND_COLOR_EXAMPLE,
  BRAND_MIN_CONTRAST,
  HexColor,
  brandContrast,
  displayRatio,
  suggestBrandColor,
  type BrandingView,
  type UpdateBrandingBody,
} from '@vachelearn/contracts';
import { FormField } from '@/components/form-field';
import { InlineAlert } from '@/components/inline-alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { currentSession } from '@/lib/api/auth';
import { brandLogoUrl, pendingLogoUrl, updateBranding, uploadBrandLogo } from '@/lib/api/tenancy';
import { getMessages } from '@/lib/i18n';
import { useApiAction } from '@/lib/use-api-action';
import { brandingErrorMessage, logoUploadMessage } from './messages';

// English only for now (D-028); becomes per-request when a second language is added.
const t = getMessages();
const b = t.branding;

/*
 * D-146 measures the colour against white: the preview and the logo tile sit on the white surface token, and the
 * preview's button text uses the white on-primary token (the design system has no white utility class).
 */
const WHITE_SURFACE = 'var(--vl-color-surface)';
const WHITE_TEXT = 'var(--vl-color-on-primary)';
const ratioText = (hex: string) => displayRatio(brandContrast(hex)).toFixed(2);

/** A typed colour, checked as the API checks it (D-146): empty → VacheLearn's colour; else `#rrggbb` or invalid. */
function parseColor(text: string): { ok: true; value: string | null } | { ok: false } {
  const trimmed = text.trim();
  if (trimmed === '') return { ok: true, value: null };
  // A pasted "0f6e56" without the "#" is meant as a hex colour too.
  const parsed = HexColor.safeParse(trimmed.startsWith('#') ? trimmed : `#${trimmed}`);
  return parsed.success ? { ok: true, value: parsed.data } : { ok: false };
}

type Values = { color: string; logoAssetId: string | null; logoName: string | null };

const valuesOf = (branding: BrandingView): Values => ({
  color: branding.primaryColor ?? '',
  logoAssetId: branding.logo?.assetId ?? null,
  logoName: branding.logo?.fileName ?? null,
});

/**
 * The organisation's branding (Slice 3.8b; D-146–D-149): logo and primary colour in one form, saved with the version
 * read (409 → reload). The colour's contrast against white is shown as the admin types, with the nearest darker shade
 * that passes; a failing colour cannot be saved (the API refuses it too). Readers see the saved values.
 */
export function BrandingSettings({
  branding,
  orgName,
  editable,
  support = false,
}: {
  branding: BrandingView;
  orgName: string;
  /** `branding.update` and not a support session; the API re-checks. */
  editable: boolean;
  /** A support session: read-only for that reason, not for lack of a role. */
  support?: boolean;
}) {
  const router = useRouter();
  const lastCode = React.useRef<string | null>(null);
  const { run, pending, error, done, statusRef, clear } = useApiAction((result) => {
    lastCode.current = result.error.code;
    return brandingErrorMessage(result);
  });
  const [values, setValues] = React.useState<Values>(() => valuesOf(branding));
  const [colorError, setColorError] = React.useState<string | undefined>();
  const [logoError, setLogoError] = React.useState<string | undefined>();
  const [conflict, setConflict] = React.useState(false);
  const [nothing, setNothing] = React.useState(false);
  const colorRef = React.useRef<HTMLInputElement>(null);
  const logoRef = React.useRef<HTMLInputElement>(null);

  // A re-render from the API (after saving or reloading) becomes the new starting point.
  const [shown, setShown] = React.useState(branding);
  if (branding !== shown) {
    setShown(branding);
    setValues(valuesOf(branding));
    setConflict(false);
  }

  const saved = valuesOf(branding);
  const parsed = parseColor(values.color);

  if (!editable) {
    return (
      <div className="flex max-w-3xl flex-col gap-6">
        <p className="text-sm text-muted-foreground">
          {support ? b.errors.supportReadOnly : b.readOnlyNote}
        </p>
        <Section id="branding-logo" title={b.logoTitle} help={b.logoUse}>
          <LogoImage assetId={saved.logoAssetId} pending={false} orgName={orgName} />
        </Section>
        <Section id="branding-color" title={b.colorTitle} help={b.colorUse}>
          <p className="flex items-center gap-3 text-sm">
            <Swatch hex={branding.primaryColor} />
            <span>
              <span className="text-muted-foreground">{b.color}: </span>
              {branding.primaryColor ?? b.colorDefault}
            </span>
          </p>
        </Section>
      </div>
    );
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNothing(false);
    setConflict(false);
    clear();
    setLogoError(undefined);
    if (!parsed.ok) {
      setColorError(b.colorInvalid(BRAND_COLOR_EXAMPLE));
      colorRef.current?.focus();
      return;
    }
    if (parsed.value !== null && brandContrast(parsed.value) < BRAND_MIN_CONTRAST) {
      setColorError(b.lowContrastError(ratioText(parsed.value), suggestBrandColor(parsed.value)));
      colorRef.current?.focus();
      return;
    }
    setColorError(undefined);
    const body: UpdateBrandingBody = { version: branding.version };
    if (parsed.value !== branding.primaryColor) body.primaryColor = parsed.value;
    if (values.logoAssetId !== saved.logoAssetId) body.logoAssetId = values.logoAssetId;
    if (Object.keys(body).length === 1) {
      setNothing(true);
      return;
    }
    lastCode.current = null;
    const failure = await run((csrf) => updateBranding(body, csrf), b.saved);
    if (!failure) return;
    if (failure.fieldCodes.primaryColor === 'low_contrast' && parsed.value) {
      clear();
      setColorError(b.lowContrastError(ratioText(parsed.value), suggestBrandColor(parsed.value)));
      colorRef.current?.focus();
    } else if (failure.fields.includes('primaryColor')) {
      clear();
      setColorError(b.colorInvalid(BRAND_COLOR_EXAMPLE));
      colorRef.current?.focus();
    } else if (failure.fields.includes('logoAssetId')) {
      clear();
      setLogoError(b.errors.logoUnavailable);
      logoRef.current?.focus();
    } else if (lastCode.current === 'CONFLICT') {
      setConflict(true);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="flex max-w-3xl flex-col gap-6">
      <Section id="branding-logo" title={b.logoTitle} help={b.logoUse}>
        <LogoField
          inputRef={logoRef}
          orgName={orgName}
          assetId={values.logoAssetId}
          fileName={values.logoName}
          savedAssetId={saved.logoAssetId}
          error={logoError}
          onError={setLogoError}
          onChange={(logoAssetId, logoName) => {
            setValues((v) => ({ ...v, logoAssetId, logoName }));
            setLogoError(undefined);
            setNothing(false);
            // "Branding saved." no longer describes what is on screen.
            clear();
          }}
        />
      </Section>
      <Section id="branding-color" title={b.colorTitle} help={b.colorUse}>
        <ColorField
          inputRef={colorRef}
          text={values.color}
          error={colorError}
          onChange={(color) => {
            setValues((v) => ({ ...v, color }));
            setColorError(undefined);
            setNothing(false);
            clear();
          }}
        />
      </Section>
      {error || done ? (
        <InlineAlert ref={statusRef} tone={error ? 'danger' : 'success'}>
          {error ?? done}
        </InlineAlert>
      ) : null}
      {/* Always present, so its text is announced when it appears. */}
      <p role="status" className="text-sm text-muted-foreground empty:hidden">
        {nothing ? b.nothingToSave : null}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" aria-disabled={pending || undefined}>
          {pending ? b.saving : b.save}
        </Button>
        {conflict ? (
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              clear();
              setConflict(false);
              router.refresh();
            }}
          >
            {b.reload}
          </Button>
        ) : null}
      </div>
    </form>
  );
}

/**
 * The colour: hex text (the value that is saved), a native picker, the live D-146 check and a preview. What the check
 * says is announced once, after a pause in typing or dragging, from one region that is always present (UX review
 * 3.8b); the visible text updates at once.
 */
function ColorField({
  inputRef,
  text,
  error,
  onChange,
}: {
  inputRef: React.RefObject<HTMLInputElement | null>;
  text: string;
  error?: string;
  onChange: (text: string) => void;
}) {
  const parsed = parseColor(text);
  const empty = text.trim() === '';
  const hex = parsed.ok ? parsed.value : null;
  const ratio = hex ? brandContrast(hex) : null;
  const passes = ratio !== null && ratio >= BRAND_MIN_CONTRAST;
  const suggestion = hex && !passes ? suggestBrandColor(hex) : null;
  const pickerId = React.useId();
  // The picker keeps the last valid colour while the text is half-typed.
  const [picker, setPicker] = React.useState(hex ?? BRAND_COLOR_EXAMPLE);

  const summary = empty
    ? b.colorDefault
    : !parsed.ok
      ? b.colorIncomplete
      : hex && passes
        ? `${b.contrast(ratioText(hex))} ${b.contrastPasses}`
        : hex && suggestion
          ? `${b.contrast(ratioText(hex))} ${b.contrastFails} ${b.suggestion(suggestion)}`
          : '';
  const [announced, setAnnounced] = React.useState('');
  const [touched, setTouched] = React.useState(false);
  React.useEffect(() => {
    if (!touched) return;
    const timer = window.setTimeout(() => setAnnounced(summary), 700);
    return () => window.clearTimeout(timer);
  }, [summary, touched]);

  function change(next: string, focusText = false) {
    const p = parseColor(next);
    if (p.ok && p.value) setPicker(p.value);
    setTouched(true);
    onChange(next);
    // The button that was used may go with this change: keep the keyboard on the colour field (UX review 3.8b).
    if (focusText) inputRef.current?.focus();
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <FormField
          label={b.color}
          help={b.colorHelp(BRAND_COLOR_EXAMPLE)}
          error={error}
          className="sm:w-72"
        >
          {(field) => (
            <Input
              {...field}
              ref={inputRef}
              value={text}
              maxLength={20}
              spellCheck={false}
              autoComplete="off"
              placeholder={BRAND_COLOR_EXAMPLE}
              onChange={(e) => change(e.target.value)}
            />
          )}
        </FormField>
        <div className="flex flex-col gap-1.5">
          <label htmlFor={pickerId} className="text-sm font-medium">
            {b.colorPicker}
          </label>
          <input
            id={pickerId}
            type="color"
            value={hex ?? picker}
            onChange={(e) => change(e.target.value)}
            className="h-9 w-16 cursor-pointer rounded-md border border-input bg-card p-1"
          />
        </div>
      </div>
      {empty ? (
        <p className="flex items-center gap-3 text-sm">
          <Swatch hex={null} />
          {b.colorDefault}
        </p>
      ) : !parsed.ok || !hex ? (
        <p className="text-sm text-muted-foreground">{b.colorIncomplete}</p>
      ) : (
        <div className="flex flex-col gap-2">
          <p className="flex items-center gap-3 text-sm">
            <Swatch hex={hex} />
            <span>
              {b.contrast(ratioText(hex))}{' '}
              <span className={passes ? 'font-medium' : 'font-medium text-danger'}>
                {passes ? b.contrastPasses : b.contrastFails}
              </span>
            </span>
          </p>
          {suggestion ? (
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <p className="flex items-center gap-3 text-sm">
                <Swatch hex={suggestion} />
                {b.suggestion(suggestion)}
              </p>
              <span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => change(suggestion, true)}
                >
                  {b.useSuggestion(suggestion)}
                </Button>
              </span>
            </div>
          ) : null}
        </div>
      )}
      <p role="status" className="sr-only">
        {announced}
      </p>
      {hex !== null && passes ? (
        // Only a passing colour is previewed with text on it: a failing one would show unreadable text.
        <figure className="flex flex-col gap-2">
          <figcaption className="text-sm text-muted-foreground">{b.previewLabel}</figcaption>
          <div
            className="flex flex-wrap items-center gap-4 rounded-lg border p-4"
            style={{ backgroundColor: WHITE_SURFACE }}
          >
            <span
              className="inline-flex h-9 items-center rounded-lg px-4 text-sm font-medium"
              style={{ backgroundColor: hex, color: WHITE_TEXT }}
            >
              {b.previewButton}
            </span>
            <span className="text-sm font-medium underline" style={{ color: hex }}>
              {b.previewLink}
            </span>
          </div>
        </figure>
      ) : null}
      {!empty ? (
        <span>
          <Button type="button" size="sm" variant="outline" onClick={() => change('', true)}>
            {b.useDefault}
          </Button>
        </span>
      ) : null}
    </div>
  );
}

/**
 * The logo (D-148, D-149): uploading stores the image at once (the API checks its type and size); it becomes the logo
 * when the form is saved. A saved logo is shown through `/tenant/branding/logo`, an unsaved one through the asset route;
 * both check access on every load and redirect to a 5-minute link.
 */
function LogoField({
  inputRef,
  orgName,
  assetId,
  fileName,
  savedAssetId,
  error,
  onError,
  onChange,
}: {
  inputRef: React.RefObject<HTMLInputElement | null>;
  orgName: string;
  assetId: string | null;
  fileName: string | null;
  savedAssetId: string | null;
  error?: string;
  onError: (message: string | undefined) => void;
  onChange: (assetId: string | null, fileName: string | null) => void;
}) {
  const [uploading, setUploading] = React.useState(false);
  const [note, setNote] = React.useState<string | null>(null);
  // Focus the picker once it is enabled again after a refused upload (it is disabled while uploading).
  const [refusals, setRefusals] = React.useState(0);
  React.useEffect(() => {
    if (refusals > 0) inputRef.current?.focus();
  }, [refusals, inputRef]);
  const unsaved = assetId !== savedAssetId;

  async function choose(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || uploading) return;
    setUploading(true);
    setNote(null);
    onError(undefined);
    const session = await currentSession();
    const result = session.ok ? await uploadBrandLogo(file, session.data.csrfToken) : session;
    setUploading(false);
    if (result.ok) {
      onChange(result.data.id, result.data.fileName);
      setNote(b.logoUploaded);
      return;
    }
    onError(logoUploadMessage(result));
    setRefusals((n) => n + 1);
  }

  return (
    <FormField label={assetId ? b.logoReplace : b.logoChoose} help={b.logoHelp} error={error}>
      {(field) => (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
          <LogoImage assetId={assetId} pending={unsaved} orgName={orgName} />
          <div className="flex min-w-0 flex-col gap-2">
            <Input
              {...field}
              ref={inputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              disabled={uploading}
              onChange={choose}
            />
            {assetId ? (
              <span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={uploading}
                  onClick={() => {
                    onChange(null, null);
                    setNote(b.logoRemoved);
                    // This button goes with the logo: keep the keyboard on the file picker (UX review 3.8b).
                    inputRef.current?.focus();
                  }}
                >
                  {b.logoRemove}
                </Button>
              </span>
            ) : null}
            <p role="status" className="text-sm break-words text-muted-foreground">
              {uploading
                ? b.logoUploading
                : unsaved && assetId && fileName
                  ? `${note ?? ''} ${b.logoPending(fileName)}`.trim()
                  : unsaved
                    ? note
                    : assetId && fileName
                      ? b.logoFile(fileName)
                      : null}
            </p>
          </div>
        </div>
      )}
    </FormField>
  );
}

function LogoImage({
  assetId,
  pending,
  orgName,
}: {
  assetId: string | null;
  pending: boolean;
  orgName: string;
}) {
  // Keyed by the image address, so a new logo gets a fresh try.
  const src = assetId ? (pending ? pendingLogoUrl(assetId) : brandLogoUrl(assetId)) : null;
  const [failedSrc, setFailedSrc] = React.useState<string | null>(null);
  const box =
    'flex h-24 w-full max-w-56 shrink-0 items-center justify-center rounded-md border text-sm';
  if (!src) return <p className={`${box} border-dashed text-muted-foreground`}>{b.logoNone}</p>;
  if (failedSrc === src)
    return <p className={`${box} px-3 text-center text-danger`}>{b.logoBroken}</p>;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- a signed, short-lived link: next/image would cache it
    <img
      src={src}
      alt={b.logoAlt(orgName)}
      className="h-24 w-full max-w-56 shrink-0 rounded-md border object-contain p-2"
      style={{ backgroundColor: WHITE_SURFACE }}
      onError={() => setFailedSrc(src)}
    />
  );
}

/** A colour sample; decorative (the hex code is always written next to it). */
function Swatch({ hex }: { hex: string | null }) {
  return (
    <span
      aria-hidden="true"
      className={
        hex ? 'size-6 shrink-0 rounded-md border' : 'size-6 shrink-0 rounded-md border bg-primary'
      }
      style={hex ? { backgroundColor: hex } : undefined}
    />
  );
}

function Section({
  id,
  title,
  help,
  children,
}: {
  id: string;
  title: string;
  help: string;
  children: React.ReactNode;
}) {
  return (
    <section
      aria-labelledby={id}
      className="flex flex-col gap-4 rounded-xl border bg-card p-4 sm:p-6"
    >
      <div className="flex flex-col gap-1">
        <h2 id={id} className="text-lg font-semibold">
          {title}
        </h2>
        <p className="text-sm text-muted-foreground">{help}</p>
      </div>
      {children}
    </section>
  );
}
