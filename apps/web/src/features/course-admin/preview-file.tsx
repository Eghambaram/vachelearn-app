'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { CircleAlert, ExternalLink, FileText, RotateCw } from 'lucide-react';
import type { ContentAssetRef } from '@vachelearn/contracts';
import { Button } from '@/components/ui/button';
import { assetContentUrl } from '@/lib/api/course-admin';
import { getMessages } from '@/lib/i18n';

// English only for now (D-028); becomes per-request when a second language is added.
const t = getMessages();
const f = t.coursePreview.file;

/*
 * A lesson's file in the preview (Slice 3.5c; spec §6 AC "broken asset shows recoverable error in preview"). Files load
 * through `/api/v1/assets/:id/content`, which checks access on every load and redirects to a 5-minute signed link
 * (D-135, D-138). A file that is still processing, failed, or does not load says so in words and offers a way on:
 * "Try again" for everyone, "Fix in Content" for those who can edit.
 */

function FileProblem({
  message,
  fixHref,
  onRetry,
  announce = false,
  retryRef,
  status,
  busy = false,
}: {
  message: string;
  fixHref?: string;
  onRetry: () => void;
  /** Announce (a failure that happened on this page), rather than a state the page was rendered with. */
  announce?: boolean;
  retryRef?: React.Ref<HTMLButtonElement>;
  /** The result of the last "Try again" when nothing changed (polite live region). */
  status?: string;
  busy?: boolean;
}) {
  return (
    <div
      role={announce ? 'alert' : undefined}
      className="flex flex-col gap-3 rounded-xl border border-dashed px-4 py-6 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex flex-col gap-1">
        <p className="flex items-start gap-2 text-sm">
          <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-danger" />
          <span>{message}</span>
        </p>
        <p aria-live="polite" className="text-sm text-muted-foreground empty:hidden">
          {status}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          ref={retryRef}
          type="button"
          variant="outline"
          size="sm"
          aria-disabled={busy || undefined}
          onClick={() => !busy && onRetry()}
        >
          <RotateCw aria-hidden="true" />
          {f.tryAgain}
        </Button>
        {fixHref ? (
          <Button asChild variant="outline" size="sm">
            <Link href={fixHref}>{f.fix}</Link>
          </Button>
        ) : null}
      </div>
    </div>
  );
}

/**
 * "Try again" for a file the server says is not ready (UX review 3.5c): reads the lesson again; if nothing changed it
 * says so (each check is announced, the text alternates a trailing space so a repeat is read again); once the file is
 * ready, focus moves to it rather than dropping to the page.
 */
function useCheckAgain(ready: boolean, target: React.RefObject<HTMLElement | null>) {
  const router = useRouter();
  const [pending, startTransition] = React.useTransition();
  const [checks, setChecks] = React.useState(0);
  const asked = React.useRef(false);
  React.useEffect(() => {
    if (asked.current && ready) {
      asked.current = false;
      target.current?.focus();
    }
  }, [ready, target]);
  const check = () => {
    asked.current = true;
    startTransition(() => {
      router.refresh();
      setChecks((n) => n + 1);
    });
  };
  const status = checks > 0 && !pending ? f.stillNotReady + (checks % 2 ? '' : '\u00a0') : '';
  return { check, pending, status };
}

export function PreviewVideo({
  asset,
  title,
  fixHref,
}: {
  asset: ContentAssetRef;
  title: string;
  fixHref?: string;
}) {
  const [attempt, setAttempt] = React.useState(0);
  const [failed, setFailed] = React.useState(false);
  const videoRef = React.useRef<HTMLVideoElement>(null);
  const retryRef = React.useRef<HTMLButtonElement>(null);
  const retried = React.useRef(false);

  // A server-rendered player starts loading before React attaches `onError`: a file that failed meanwhile is caught
  // here from the element's own state (e2e 3.5c: opening the preview directly missed the error).
  React.useEffect(() => {
    const el = videoRef.current;
    // Only `error`: `networkState` reads NETWORK_NO_SOURCE for a moment while any load starts.
    if (el?.error) setFailed(true);
  }, [attempt, asset.status]);

  // After "Try again", focus follows the outcome: the player, or the button again if it failed once more.
  React.useEffect(() => {
    if (!retried.current) return;
    (failed ? retryRef.current : videoRef.current)?.focus();
  }, [failed, attempt]);
  const again = useCheckAgain(asset.status === 'ready', videoRef);

  if (asset.status !== 'ready') {
    return (
      <FileProblem
        message={asset.status === 'processing' ? f.processing : f.failed}
        fixHref={asset.status === 'failed' ? fixHref : undefined}
        onRetry={again.check}
        busy={again.pending}
        status={again.status}
      />
    );
  }
  if (failed) {
    return (
      <FileProblem
        message={f.loadFailed}
        fixHref={fixHref}
        announce
        retryRef={retryRef}
        onRetry={() => {
          retried.current = true;
          setFailed(false);
          setAttempt((n) => n + 1);
        }}
      />
    );
  }
  return (
    <figure className="flex flex-col gap-2">
      {/* A fresh element per attempt asks the API for a fresh signed link. No captions exist yet (logged). */}
      <video
        key={attempt}
        ref={videoRef}
        controls
        // Focusable in every engine, so "Try again" can hand focus back to it.
        tabIndex={0}
        preload="metadata"
        playsInline
        aria-label={f.videoLabel(title)}
        className="aspect-video w-full rounded-xl bg-sidebar"
        src={assetContentUrl(asset.id)}
        onError={() => setFailed(true)}
      />
      <figcaption className="text-sm text-muted-foreground">{f.noCaptions}</figcaption>
    </figure>
  );
}

export function PreviewDocument({ asset, fixHref }: { asset: ContentAssetRef; fixHref?: string }) {
  const linkRef = React.useRef<HTMLAnchorElement>(null);
  const again = useCheckAgain(asset.status === 'ready', linkRef);
  if (asset.status !== 'ready') {
    return (
      <FileProblem
        message={asset.status === 'processing' ? f.processingFile : f.failed}
        fixHref={asset.status === 'failed' ? fixHref : undefined}
        onRetry={again.check}
        busy={again.pending}
        status={again.status}
      />
    );
  }
  return (
    <div className="flex flex-col gap-2 rounded-xl border px-4 py-4">
      <p className="flex items-center gap-2 font-medium break-all">
        <FileText aria-hidden="true" className="size-5 shrink-0 text-muted-foreground" />
        {asset.fileName}
      </p>
      <p className="text-sm text-muted-foreground">{f.documentHint}</p>
      <div>
        <Button asChild variant="outline" size="sm">
          <a
            ref={linkRef}
            href={assetContentUrl(asset.id)}
            target="_blank"
            rel="noopener noreferrer"
          >
            <ExternalLink aria-hidden="true" />
            {f.openDocument(asset.fileName)}{' '}
            <span className="sr-only">{t.coursePreview.link.newTab}</span>
          </a>
        </Button>
      </div>
    </div>
  );
}
