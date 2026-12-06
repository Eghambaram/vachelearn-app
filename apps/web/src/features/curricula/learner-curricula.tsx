import Link from 'next/link';
import {
  ArrowRight,
  Award,
  CalendarClock,
  Check,
  Circle,
  Clock,
  Lock,
  PlayCircle,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { formatDuration } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { Curriculum, LearnerCurriculum, LearnerStepState, LibraryCourse } from './types';

/*
 * The learner's curricula (D-150 demo pass; D-155 Needs decision): each assigned path with its progress and next
 * course, and the path itself as a timeline — done, in progress, ready, or locked with the reason. Sample data.
 */

const STATE: Record<LearnerStepState, { label: string; icon: typeof Check; dot: string }> = {
  completed: {
    label: 'Completed',
    icon: Check,
    dot: 'bg-success text-[var(--vl-color-on-primary)]',
  },
  in_progress: {
    label: 'In progress',
    icon: PlayCircle,
    dot: 'bg-info text-[var(--vl-color-on-primary)]',
  },
  available: {
    label: 'Ready to start',
    icon: Circle,
    dot: 'border-2 border-primary bg-card text-primary',
  },
  locked: {
    label: 'Locked',
    icon: Lock,
    dot: 'border-2 border-dashed bg-card text-muted-foreground',
  },
};

export function progressOf(entry: LearnerCurriculum) {
  const done = entry.states.filter((s) => s === 'completed').length;
  return {
    done,
    total: entry.states.length,
    percent: Math.round((done / entry.states.length) * 100),
  };
}

export function LearnerCurriculaList({
  entries,
  curricula,
  library,
}: {
  entries: readonly LearnerCurriculum[];
  curricula: readonly Curriculum[];
  library: readonly LibraryCourse[];
}) {
  return (
    <ul className="grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-3">
      {entries.map((entry) => {
        const c = curricula.find((x) => x.id === entry.curriculumId)!;
        const { done, total, percent } = progressOf(entry);
        const nextIndex = entry.states.findIndex((s) => s === 'in_progress' || s === 'available');
        const next =
          nextIndex >= 0 ? library.find((l) => l.id === c.steps[nextIndex]!.courseId) : null;
        const finished = done === total;
        return (
          <li key={c.id}>
            <article className="group relative flex h-full flex-col gap-4 rounded-2xl border bg-card p-5 shadow-sm transition-shadow focus-within:ring-2 focus-within:ring-ring hover:shadow-md">
              <div className="flex items-start gap-4">
                <ProgressRing percent={percent} />
                <div className="flex min-w-0 flex-col gap-1">
                  <h2 className="leading-snug font-semibold">
                    <Link
                      href={`/learn/curricula/${c.id}`}
                      className="outline-hidden after:absolute after:inset-0"
                    >
                      {c.name}
                    </Link>
                  </h2>
                  <p className="text-sm text-muted-foreground">
                    {done} of {total} courses completed
                  </p>
                </div>
              </div>
              {/* Segmented bar: one segment per course. */}
              <div aria-hidden="true" className="flex gap-1">
                {entry.states.map((s, i) => (
                  <span
                    key={i}
                    className={cn(
                      'h-1.5 flex-1 rounded-full',
                      s === 'completed'
                        ? 'bg-success'
                        : s === 'in_progress'
                          ? 'bg-info'
                          : 'bg-muted',
                    )}
                  />
                ))}
              </div>
              {finished ? (
                <p className="flex items-center gap-2 text-sm font-medium text-success">
                  <Award aria-hidden="true" className="size-4" />
                  Completed{c.recertifyMonths ? ` · repeats every ${c.recertifyMonths} months` : ''}
                </p>
              ) : next ? (
                <p className="text-sm">
                  <span className="text-muted-foreground">Next: </span>
                  <span className="font-medium">{next.title}</span>
                </p>
              ) : null}
              <p className="mt-auto flex items-center gap-1.5 text-xs text-muted-foreground">
                <CalendarClock aria-hidden="true" className="size-3.5" />
                Started {entry.startedOn} · due {entry.dueOn}
              </p>
            </article>
          </li>
        );
      })}
    </ul>
  );
}

function ProgressRing({ percent }: { percent: number }) {
  const r = 22;
  const circumference = 2 * Math.PI * r;
  return (
    <span className="relative flex size-14 shrink-0 items-center justify-center">
      <svg aria-hidden="true" viewBox="0 0 56 56" className="size-14 -rotate-90">
        <circle cx="28" cy="28" r={r} fill="none" strokeWidth="6" className="stroke-muted" />
        <circle
          cx="28"
          cy="28"
          r={r}
          fill="none"
          strokeWidth="6"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - percent / 100)}
          className="stroke-primary"
        />
      </svg>
      <span className="absolute text-xs font-semibold tabular-nums">{percent}%</span>
    </span>
  );
}

export function LearnerPath({
  entry,
  curriculum: c,
  library,
}: {
  entry: LearnerCurriculum;
  curriculum: Curriculum;
  library: readonly LibraryCourse[];
}) {
  const { done, total, percent } = progressOf(entry);
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <section aria-labelledby="path-title" className="flex flex-col gap-4">
        <h2 id="path-title" className="text-base font-semibold">
          Your path
        </h2>
        <ol className="flex flex-col">
          {c.steps.map((st, i) => {
            const course = library.find((l) => l.id === st.courseId)!;
            const state = entry.states[i]!;
            const meta = STATE[state];
            const Icon = meta.icon;
            const prev = i > 0 ? library.find((l) => l.id === c.steps[i - 1]!.courseId) : null;
            return (
              <li key={st.courseId} className="relative flex gap-4 pb-6 last:pb-0">
                {i < c.steps.length - 1 ? (
                  <span
                    aria-hidden="true"
                    className={cn(
                      'absolute top-10 bottom-0 left-[1.1rem] w-0.5',
                      state === 'completed' ? 'bg-success' : 'bg-border',
                    )}
                  />
                ) : null}
                <span
                  aria-hidden="true"
                  className={cn(
                    'relative z-[1] flex size-9 shrink-0 items-center justify-center rounded-full',
                    meta.dot,
                  )}
                >
                  <Icon className="size-4" />
                </span>
                <div
                  className={cn(
                    'flex min-w-0 flex-1 flex-col gap-2 rounded-xl border bg-card p-4',
                    state === 'in_progress' && 'border-info shadow-sm',
                    state === 'locked' && 'bg-muted/40',
                  )}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex min-w-0 flex-col gap-0.5">
                      <p className="text-xs font-medium text-muted-foreground">
                        Step {i + 1} · {course.category}
                        {st.required ? '' : ' · optional'}
                      </p>
                      <h3 className="font-semibold">{course.title}</h3>
                    </div>
                    <span
                      className={cn(
                        'rounded-full px-2.5 py-0.5 text-xs font-semibold',
                        state === 'completed' && 'bg-success-subtle text-success',
                        state === 'in_progress' && 'bg-info-subtle text-info',
                        state === 'available' && 'bg-primary/10 text-primary',
                        state === 'locked' && 'bg-muted text-muted-foreground',
                      )}
                    >
                      {meta.label}
                    </span>
                  </div>
                  <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                    <span className="flex items-center gap-1">
                      <Clock aria-hidden="true" className="size-3.5" />
                      {formatDuration(course.durationMinutes)}
                    </span>
                    <span>{course.mode}</span>
                    <span>Due within {st.dueDays} days of starting</span>
                  </p>
                  {state === 'in_progress' ? (
                    <div className="flex items-center gap-2">
                      <div aria-hidden="true" className="h-2 flex-1 rounded-full bg-muted">
                        <div
                          className="h-2 rounded-full bg-info"
                          style={{ width: `${entry.currentPercent}%` }}
                        />
                      </div>
                      <span className="text-xs tabular-nums">{entry.currentPercent}%</span>
                    </div>
                  ) : null}
                  {state === 'locked' && prev ? (
                    <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                      <Lock aria-hidden="true" className="size-3.5" />
                      Finish {prev.title} to unlock.
                    </p>
                  ) : null}
                  {state === 'in_progress' || state === 'available' ? (
                    <Button asChild size="sm" className="w-fit">
                      <Link href="/learn/my-learning">
                        {state === 'in_progress' ? 'Continue' : 'Start'}{' '}
                        <span className="sr-only">{course.title}</span>
                        <ArrowRight aria-hidden="true" />
                      </Link>
                    </Button>
                  ) : null}
                </div>
              </li>
            );
          })}
          <li className="relative flex gap-4 pt-6">
            <span
              aria-hidden="true"
              className={cn(
                'flex size-9 shrink-0 items-center justify-center rounded-full',
                done === total
                  ? 'bg-success text-[var(--vl-color-on-primary)]'
                  : 'bg-muted text-muted-foreground',
              )}
            >
              <Award className="size-4" />
            </span>
            <p className="self-center text-sm font-medium">
              {c.certificate
                ? done === total
                  ? 'Curriculum certificate issued.'
                  : 'Finish every required course to earn the curriculum certificate.'
                : done === total
                  ? 'Curriculum completed.'
                  : 'Finish every required course to complete the curriculum.'}
            </p>
          </li>
        </ol>
      </section>

      <aside className="flex flex-col gap-4 lg:sticky lg:top-24 lg:self-start">
        <div className="flex flex-col items-center gap-3 rounded-2xl border bg-card p-6 text-center shadow-sm">
          <ProgressRing percent={percent} />
          <p className="text-sm">
            <span className="font-semibold">
              {done} of {total}
            </span>{' '}
            courses completed
          </p>
          <dl className="grid w-full grid-cols-2 gap-x-3 gap-y-2 border-t pt-3 text-left text-sm">
            <dt className="text-muted-foreground">Started</dt>
            <dd className="font-medium">{entry.startedOn}</dd>
            <dt className="text-muted-foreground">Due</dt>
            <dd className="font-medium">{entry.dueOn}</dd>
            <dt className="text-muted-foreground">Order</dt>
            <dd className="font-medium">{c.sequence === 'ordered' ? 'In order' : 'Any order'}</dd>
            <dt className="text-muted-foreground">Repeats</dt>
            <dd className="font-medium">
              {c.recertifyMonths ? `Every ${c.recertifyMonths} months` : 'No'}
            </dd>
          </dl>
        </div>
        <p className="rounded-xl bg-muted p-4 text-sm text-muted-foreground">{c.objective}</p>
      </aside>
    </div>
  );
}
