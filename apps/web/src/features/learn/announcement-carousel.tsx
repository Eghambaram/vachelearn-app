'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Building2,
  ChevronLeft,
  ChevronRight,
  Megaphone,
  Pause,
  Play,
  BellRing,
  FlaskConical,
} from 'lucide-react';
import { getMessages } from '@/lib/i18n';
import { usePrefersReducedMotion } from '@/lib/use-local-preference';
import { cn } from '@/lib/utils';

// English only for now (D-028); becomes per-request when a second language is added.
const t = getMessages();
const a = t.announcements;

export type Announcement = {
  id: string;
  kind: 'promotion' | 'organisation' | 'reminder';
  tone: 'brand' | 'dark' | 'accent' | 'info';
  title: string;
  body: string;
  cta?: { label: string; href: string };
};

const ROTATE_MS = 7000;

const TONE: Record<Announcement['tone'], { surface: string; dark: boolean }> = {
  brand: { surface: 'bg-primary text-primary-foreground', dark: true },
  dark: { surface: 'bg-sidebar text-sidebar-foreground', dark: true },
  info: {
    surface: 'bg-[var(--vl-color-info-700)] text-[var(--vl-color-on-primary)]',
    dark: true,
  },
  accent: {
    surface: 'bg-[var(--vl-color-accent)] text-[var(--vl-color-on-accent)]',
    dark: false,
  },
};

const KIND_ICON = { promotion: Megaphone, organisation: Building2, reminder: BellRing } as const;

/**
 * Rotating banners on the learner home (D-150 demo pass): promotions and organisation news. WCAG 2.2.2: rotation
 * pauses on hover and keyboard focus, has a visible pause button, and never starts with reduced motion. Only the
 * shown slide is in the tab order and the accessibility tree; swipe works on touch screens.
 */
export function AnnouncementCarousel({ items }: { items: readonly Announcement[] }) {
  const [index, setIndex] = React.useState(0);
  const [paused, setPaused] = React.useState(false);
  const [hovered, setHovered] = React.useState(false);
  const [focused, setFocused] = React.useState(false);
  const reduced = usePrefersReducedMotion();
  const startX = React.useRef<number | null>(null);
  const count = items.length;

  const rotating = count > 1 && !paused && !hovered && !focused && !reduced;
  React.useEffect(() => {
    if (!rotating) return;
    const timer = setTimeout(() => setIndex((i) => (i + 1) % count), ROTATE_MS);
    return () => clearTimeout(timer);
  }, [rotating, index, count]);

  if (count === 0) return null;
  const go = (next: number) => setIndex((next + count) % count);

  return (
    <section
      aria-roledescription={a.roledescription}
      aria-label={a.label}
      className="relative overflow-hidden rounded-2xl shadow-sm"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setFocused(false);
      }}
      onPointerDown={(e) => {
        if (e.pointerType !== 'mouse') startX.current = e.clientX;
      }}
      onPointerUp={(e) => {
        if (startX.current === null) return;
        const dx = e.clientX - startX.current;
        startX.current = null;
        if (Math.abs(dx) > 40) go(index + (dx < 0 ? 1 : -1));
      }}
    >
      <div
        // Polite only while the user drives it; silent while rotating on its own (APG carousel pattern).
        aria-live={rotating ? 'off' : 'polite'}
        className="flex transition-transform duration-500 ease-out motion-reduce:transition-none"
        style={{ transform: `translateX(-${index * 100}%)` }}
      >
        {items.map((item, i) => {
          const tone = TONE[item.tone];
          const Icon = KIND_ICON[item.kind];
          const shown = i === index;
          return (
            <div
              key={item.id}
              role="group"
              aria-roledescription="slide"
              aria-label={a.slideLabel(i + 1, count)}
              aria-hidden={!shown}
              inert={!shown}
              className={cn(
                'relative w-full shrink-0 overflow-hidden',
                tone.surface,
                tone.dark && 'surface-dark',
              )}
            >
              <div
                aria-hidden="true"
                className="absolute -top-16 -right-10 size-64 rounded-full bg-current opacity-[0.07]"
              />
              <div
                aria-hidden="true"
                className="absolute -bottom-24 right-40 size-56 rounded-full bg-current opacity-[0.05]"
              />
              <div className="relative flex min-h-48 flex-col gap-3 px-5 pt-5 pb-14 sm:min-h-44 sm:px-8 sm:pt-7 sm:pr-40">
                <p className="flex flex-wrap items-center gap-2 text-xs font-semibold tracking-wide uppercase opacity-90">
                  <Icon aria-hidden="true" className="size-4" />
                  {a.kinds[item.kind]}
                  <span className="inline-flex items-center gap-1 rounded-full border border-current/40 px-2 py-0.5 text-[0.7rem] normal-case">
                    <FlaskConical aria-hidden="true" className="size-3" />
                    {t.demo.badge}
                  </span>
                </p>
                <h2 className="max-w-2xl text-xl font-semibold text-balance sm:text-2xl">
                  {item.title}
                </h2>
                <p className="max-w-2xl text-sm opacity-90 sm:text-base">{item.body}</p>
                {item.cta ? (
                  <Link
                    href={item.cta.href}
                    className="mt-1 inline-flex w-fit items-center gap-1.5 rounded-lg bg-[var(--vl-color-surface)] px-3.5 py-2 text-sm font-semibold text-[var(--vl-color-text)] shadow-sm hover:opacity-90"
                  >
                    {item.cta.label}
                    <ArrowRight aria-hidden="true" className="size-4" />
                  </Link>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>

      {count > 1 ? (
        <div
          className={cn(
            'absolute right-3 bottom-3 left-5 flex items-center justify-between gap-2 sm:left-8',
            TONE[items[index]!.tone].surface.split(' ').find((cls) => cls.startsWith('text-')),
            TONE[items[index]!.tone].dark && 'surface-dark',
          )}
        >
          <div className="flex items-center gap-1.5">
            {items.map((item, i) => (
              <button
                key={item.id}
                type="button"
                aria-label={a.goTo(i + 1)}
                aria-current={i === index ? 'true' : undefined}
                onClick={() => go(i)}
                className="flex size-6 items-center justify-center rounded-full"
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    'block h-2 rounded-full bg-current transition-all',
                    i === index ? 'w-6 opacity-100' : 'w-2 opacity-50',
                  )}
                />
              </button>
            ))}
          </div>
          <div className="flex items-center gap-1">
            <CarouselButton label={paused ? a.play : a.pause} onClick={() => setPaused((p) => !p)}>
              {paused ? <Play aria-hidden="true" /> : <Pause aria-hidden="true" />}
            </CarouselButton>
            <CarouselButton label={a.previous} onClick={() => go(index - 1)}>
              <ChevronLeft aria-hidden="true" />
            </CarouselButton>
            <CarouselButton label={a.next} onClick={() => go(index + 1)}>
              <ChevronRight aria-hidden="true" />
            </CarouselButton>
          </div>
        </div>
      ) : null}
    </section>
  );
}

function CarouselButton({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="flex size-9 items-center justify-center rounded-full border border-current/30 bg-current/10 hover:bg-current/20 [&_svg]:size-4"
    >
      {children}
    </button>
  );
}
