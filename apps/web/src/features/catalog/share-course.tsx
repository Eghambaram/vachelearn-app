'use client';

import * as React from 'react';
import { Copy, Mail, MessageCircle, Briefcase, Share2, Users, Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { getMessages } from '@/lib/i18n';

// English only for now (D-028); becomes per-request when a second language is added.
const t = getMessages();
const s = t.shareCourse;

/**
 * Share a course link (D-150 demo pass). Copies the page's own address or hands it to the viewer's email or chat app;
 * VacheLearn sends nothing and records nothing. `audience` says who can open the link: anyone (public tenant page) or
 * signed-in members of the organisation (learner catalog).
 */
export function ShareCourse({
  path,
  title,
  audience,
}: {
  /** The course page's path, e.g. `/t/demo-manufacturing/courses/abc`; made absolute in the browser. */
  path: string;
  title: string;
  audience: 'public' | 'members';
}) {
  const [url, setUrl] = React.useState(path);
  const [status, setStatus] = React.useState<'idle' | 'copied' | 'failed'>('idle');
  const [canShare, setCanShare] = React.useState(false);
  const inputId = React.useId();
  const inputRef = React.useRef<HTMLInputElement>(null);

  function onOpenChange(open: boolean) {
    if (!open) return;
    setUrl(new URL(path, window.location.origin).toString());
    setStatus('idle');
    setCanShare(typeof navigator.share === 'function');
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setStatus('copied');
    } catch {
      setStatus('failed');
      inputRef.current?.select();
    }
  }

  const text = s.message(title, url);
  const channels = [
    {
      label: s.email,
      icon: Mail,
      href: `mailto:?subject=${encodeURIComponent(s.emailSubject(title))}&body=${encodeURIComponent(text)}`,
      external: false,
    },
    {
      label: s.whatsapp,
      icon: MessageCircle,
      href: `https://wa.me/?text=${encodeURIComponent(text)}`,
      external: true,
    },
    {
      label: s.linkedin,
      icon: Briefcase,
      href: `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}`,
      external: true,
    },
    {
      label: s.teams,
      icon: Users,
      href: `https://teams.microsoft.com/share?href=${encodeURIComponent(url)}&msgText=${encodeURIComponent(title)}`,
      external: true,
    },
  ];

  return (
    <Dialog onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button type="button" variant="outline">
          <Share2 aria-hidden="true" />
          {s.button}
          <span className="sr-only">{s.buttonSuffix(title)}</span>
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{s.title}</DialogTitle>
          <DialogDescription>{s.description(title)}</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-2">
          <Label htmlFor={inputId}>{s.linkLabel}</Label>
          <div className="flex gap-2">
            <Input
              ref={inputRef}
              id={inputId}
              readOnly
              value={url}
              onFocus={(e) => e.currentTarget.select()}
              className="font-mono text-xs"
            />
            <Button type="button" onClick={copy} className="shrink-0">
              {status === 'copied' ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
              {s.copy}
            </Button>
          </div>
          <p role="status" className="min-h-5 text-sm text-muted-foreground">
            {status === 'copied' ? s.copied : status === 'failed' ? s.copyFailed : ''}
          </p>
        </div>
        <div className="flex flex-col gap-2">
          <p className="text-sm font-medium">{s.via}</p>
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {channels.map((ch) => (
              <li key={ch.label}>
                <a
                  href={ch.href}
                  {...(ch.external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
                  className="flex h-20 flex-col items-center justify-center gap-1.5 rounded-xl border text-sm font-medium hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                  <ch.icon aria-hidden="true" className="size-5 text-primary" />
                  {ch.label}
                  {ch.external ? (
                    <>
                      {' '}
                      <span className="sr-only">{s.newTab}</span>
                    </>
                  ) : null}
                </a>
              </li>
            ))}
          </ul>
          {canShare ? (
            <Button
              type="button"
              variant="ghost"
              className="self-start"
              onClick={() =>
                navigator.share({ title, text: s.message(title, ''), url }).catch(() => {})
              }
            >
              <Share2 aria-hidden="true" />
              {s.more}
            </Button>
          ) : null}
        </div>
        <p className="rounded-lg bg-muted p-3 text-sm text-muted-foreground">
          {audience === 'public' ? s.publicNote : s.memberNote}
        </p>
      </DialogContent>
    </Dialog>
  );
}
