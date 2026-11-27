'use client';

import * as React from 'react';
import { useLinkStatus } from 'next/link';
import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * The shown lesson's title (UX review 3.5c, WCAG 2.4.3): moving to another lesson keeps this page mounted, so focus
 * would stay on the "Next" link, which by then names a different lesson. When the lesson changes, focus moves here
 * and the new title is read; on first load focus is left alone.
 */
export function LessonHeading({
  lessonId,
  className,
  children,
}: {
  lessonId: string;
  className?: string;
  children: React.ReactNode;
}) {
  const ref = React.useRef<HTMLHeadingElement>(null);
  const shown = React.useRef(lessonId);
  React.useEffect(() => {
    if (shown.current === lessonId) return;
    shown.current = lessonId;
    ref.current?.focus();
  }, [lessonId]);
  return (
    <h2
      ref={ref}
      id="preview-lesson-title"
      tabIndex={-1}
      className={cn(
        'rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring',
        className,
      )}
    >
      {children}
    </h2>
  );
}

/** Inside a lesson link: a spinner while the next lesson loads (search-param navigations show no `loading.tsx`). */
export function LinkPending() {
  const { pending } = useLinkStatus();
  return pending ? <Loader2 aria-hidden="true" className="size-4 shrink-0 animate-spin" /> : null;
}
