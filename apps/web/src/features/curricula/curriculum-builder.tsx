'use client';

import * as React from 'react';
import {
  ArrowDown,
  ArrowUp,
  Award,
  Clock,
  Lock,
  Plus,
  RefreshCcw,
  Search,
  Trash2,
  Users,
} from 'lucide-react';
import { StatusBadge } from '@/components/status-badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { Switch } from '@/components/ui/switch';
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { formatDuration } from '@/lib/format';
import { cn } from '@/lib/utils';
import { useDemoNotice } from '@/features/demo-screens/demo-table';
import type { Curriculum, CurriculumStep, LibraryCourse } from './types';

type Learner = {
  name: string;
  branch: string;
  done: number;
  current: string;
  due: string;
  status: 'completed' | 'in_progress' | 'overdue' | 'not_started';
};

/*
 * Curriculum builder (D-150 demo pass; D-155 Needs decision): the ordered path of courses with required/optional,
 * unlock-after-previous and due-day rules, a course picker that shows where each course is already reused, the
 * completion and audience settings, and the learners on it. Edits stay in the page; saving or publishing says so.
 */
export function CurriculumBuilder({
  curriculum,
  library,
  usage,
  learners,
}: {
  curriculum: Curriculum;
  library: readonly LibraryCourse[];
  /** How many curricula use each course id (reuse). */
  usage: Record<string, number>;
  learners: readonly Learner[];
}) {
  const [steps, setSteps] = React.useState<CurriculumStep[]>(curriculum.steps);
  const [sequence, setSequence] = React.useState(curriculum.sequence);
  const [certificate, setCertificate] = React.useState(curriculum.certificate);
  const [autoEnrol, setAutoEnrol] = React.useState(curriculum.autoEnrolNewHires);
  const [recertify, setRecertify] = React.useState(String(curriculum.recertifyMonths ?? 0));
  const [pickerOpen, setPickerOpen] = React.useState(false);
  const [announce, setAnnounce] = React.useState('');
  const { notice, show } = useDemoNotice();

  const course = (id: string) => library.find((l) => l.id === id)!;
  const total = steps.reduce((s, st) => s + course(st.courseId).durationMinutes, 0);
  const required = steps.filter((s) => s.required).length;

  const update = (i: number, patch: Partial<CurriculumStep>) =>
    setSteps((list) => list.map((s, j) => (j === i ? { ...s, ...patch } : s)));

  function move(i: number, by: -1 | 1) {
    const id = steps[i]!.courseId;
    setSteps((list) => {
      const next = [...list];
      const [s] = next.splice(i, 1);
      next.splice(i + by, 0, s!);
      return next;
    });
    setAnnounce(`${course(id).title} moved to step ${i + by + 1} of ${steps.length}.`);
    requestAnimationFrame(() =>
      document.getElementById(`step-${by < 0 ? 'up' : 'down'}-${id}`)?.focus(),
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {notice}
      <p className="sr-only" role="status">
        {announce}
      </p>
      <Tabs defaultValue="path" className="gap-4">
        <TabsList className="h-auto flex-wrap">
          <TabsTrigger value="path">Courses ({steps.length})</TabsTrigger>
          <TabsTrigger value="learners">Learners ({learners.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="path">
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
            <section aria-labelledby="path-heading" className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 id="path-heading" className="text-base font-semibold">
                  Learning path
                </h2>
                <Button type="button" variant="outline" onClick={() => setPickerOpen(true)}>
                  <Plus aria-hidden="true" />
                  Add courses
                </Button>
              </div>
              <ol className="relative flex flex-col gap-3">
                {steps.map((st, i) => {
                  const c = course(st.courseId);
                  const locked = sequence === 'ordered' && st.afterPrevious && i > 0;
                  return (
                    <li key={st.courseId} className="relative flex gap-3">
                      {/* Connector between the step numbers. */}
                      {i < steps.length - 1 ? (
                        <span
                          aria-hidden="true"
                          className="absolute top-10 bottom-[-0.75rem] left-[1.1rem] w-0.5 bg-border"
                        />
                      ) : null}
                      <span
                        aria-hidden="true"
                        className={cn(
                          'relative z-[1] flex size-9 shrink-0 items-center justify-center rounded-full text-sm font-semibold',
                          st.required
                            ? 'bg-primary text-primary-foreground'
                            : 'border-2 border-dashed bg-card text-muted-foreground',
                        )}
                      >
                        {i + 1}
                      </span>
                      <div className="flex min-w-0 flex-1 flex-col gap-3 rounded-xl border bg-card p-4 shadow-sm">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="flex min-w-0 flex-col gap-1">
                            <h3 className="font-semibold">
                              <span className="sr-only">Step {i + 1}: </span>
                              {c.title}
                            </h3>
                            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                              <span>{c.category}</span>
                              <span>{c.mode}</span>
                              <span className="flex items-center gap-1">
                                <Clock aria-hidden="true" className="size-3.5" />
                                {formatDuration(c.durationMinutes)}
                              </span>
                              {(usage[c.id] ?? 0) > 1 ? (
                                <span className="rounded-full bg-info-subtle px-2 py-0.5 font-medium text-info">
                                  Reused in {usage[c.id]} curriculums
                                </span>
                              ) : null}
                              {locked ? (
                                <span className="flex items-center gap-1">
                                  <Lock aria-hidden="true" className="size-3.5" />
                                  Unlocks after step {i}
                                </span>
                              ) : null}
                            </p>
                          </div>
                          <div className="flex gap-1">
                            <Button
                              id={`step-up-${c.id}`}
                              type="button"
                              variant="ghost"
                              size="icon"
                              disabled={i === 0}
                              onClick={() => move(i, -1)}
                              aria-label={`Move ${c.title} up`}
                            >
                              <ArrowUp aria-hidden="true" />
                            </Button>
                            <Button
                              id={`step-down-${c.id}`}
                              type="button"
                              variant="ghost"
                              size="icon"
                              disabled={i === steps.length - 1}
                              onClick={() => move(i, 1)}
                              aria-label={`Move ${c.title} down`}
                            >
                              <ArrowDown aria-hidden="true" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              onClick={() => {
                                setSteps((list) => list.filter((_, j) => j !== i));
                                setAnnounce(`${c.title} removed from the path.`);
                              }}
                              aria-label={`Remove ${c.title}`}
                            >
                              <Trash2 aria-hidden="true" />
                            </Button>
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-x-6 gap-y-3 border-t pt-3">
                          <div className="flex items-center gap-2">
                            <Switch
                              id={`req-${c.id}`}
                              checked={st.required}
                              onCheckedChange={(v) => update(i, { required: v })}
                            />
                            <Label htmlFor={`req-${c.id}`}>Required</Label>
                          </div>
                          {sequence === 'ordered' && i > 0 ? (
                            <div className="flex items-center gap-2">
                              <Switch
                                id={`after-${c.id}`}
                                checked={st.afterPrevious}
                                onCheckedChange={(v) => update(i, { afterPrevious: v })}
                              />
                              <Label htmlFor={`after-${c.id}`}>Unlock after previous</Label>
                            </div>
                          ) : null}
                          <div className="flex items-center gap-2">
                            <Label htmlFor={`due-${c.id}`}>Due within</Label>
                            <Input
                              id={`due-${c.id}`}
                              type="number"
                              min={1}
                              value={st.dueDays}
                              onChange={(e) =>
                                update(i, { dueDays: Math.max(1, Number(e.target.value) || 1) })
                              }
                              className="h-8 w-20"
                            />
                            <span className="text-sm text-muted-foreground">days of starting</span>
                          </div>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ol>
              {steps.length === 0 ? (
                <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
                  No courses yet. Add courses from the library to build the path.
                </p>
              ) : (
                <div className="flex items-center gap-3 rounded-xl border border-dashed bg-muted/30 p-4">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-success-subtle text-success">
                    <Award aria-hidden="true" className="size-5" />
                  </span>
                  <p className="text-sm">
                    {certificate
                      ? 'Completing every required course issues the curriculum certificate.'
                      : 'Completing every required course completes the curriculum (no certificate).'}
                  </p>
                </div>
              )}
            </section>

            <aside className="flex flex-col gap-4">
              <Card>
                <CardHeader>
                  <CardTitle>
                    <h2 className="text-base font-semibold">Summary</h2>
                  </CardTitle>
                  <CardDescription>
                    {steps.length} courses · {required} required · {formatDuration(total)}
                  </CardDescription>
                </CardHeader>
                <CardContent className="flex flex-col gap-4">
                  <fieldset className="flex flex-col gap-2">
                    <legend className="mb-1 text-sm font-medium">Order of courses</legend>
                    <RadioGroup
                      value={sequence}
                      onValueChange={(v) => setSequence(v as Curriculum['sequence'])}
                    >
                      {(
                        [
                          ['ordered', 'In order'],
                          ['any', 'Any order'],
                        ] as const
                      ).map(([value, label]) => (
                        <div key={value} className="flex items-center gap-2">
                          <RadioGroupItem id={`seq-${value}`} value={value} />
                          <Label htmlFor={`seq-${value}`}>{label}</Label>
                        </div>
                      ))}
                    </RadioGroup>
                  </fieldset>
                  <div className="flex items-center justify-between gap-3">
                    <Label htmlFor="cert">Certificate on completion</Label>
                    <Switch id="cert" checked={certificate} onCheckedChange={setCertificate} />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="recert">Repeat the curriculum</Label>
                    <select
                      id="recert"
                      value={recertify}
                      onChange={(e) => setRecertify(e.target.value)}
                      className="h-9 rounded-md border bg-transparent px-3 text-sm"
                    >
                      <option value="0">Never</option>
                      <option value="12">Every 12 months</option>
                      <option value="24">Every 24 months</option>
                      <option value="36">Every 36 months</option>
                    </select>
                  </div>
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle>
                    <h2 className="text-base font-semibold">Who takes it</h2>
                  </CardTitle>
                </CardHeader>
                <CardContent className="flex flex-col gap-4">
                  <ul className="flex flex-wrap gap-1.5" aria-label="Audience">
                    {curriculum.audience.map((a) => (
                      <li
                        key={a}
                        className="flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium"
                      >
                        <Users aria-hidden="true" className="size-3.5" />
                        {a}
                      </li>
                    ))}
                  </ul>
                  <div className="flex items-center justify-between gap-3">
                    <Label htmlFor="auto">Enrol new hires automatically</Label>
                    <Switch id="auto" checked={autoEnrol} onCheckedChange={setAutoEnrol} />
                  </div>
                  {curriculum.enrolled > 0 ? (
                    <p className="flex items-start gap-2 rounded-lg bg-muted p-3 text-xs text-muted-foreground">
                      <RefreshCcw aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
                      Publishing creates version {curriculum.version + 1}. The {curriculum.enrolled}{' '}
                      learners already on version {curriculum.version} keep their path.
                    </p>
                  ) : null}
                </CardContent>
              </Card>
              <div className="flex flex-col gap-2">
                <Button
                  type="button"
                  onClick={() =>
                    show(
                      `Demo — version ${curriculum.version + 1} was not published. Once connected, publishing checks every course is published and freezes this path.`,
                    )
                  }
                >
                  Publish version {curriculum.version + 1}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => show('Demo — the draft was not saved.')}
                >
                  Save draft
                </Button>
              </div>
            </aside>
          </div>
        </TabsContent>

        <TabsContent value="learners">
          <Table containerLabel="Learners on this curriculum">
            <TableCaption className="sr-only">Learners on this curriculum</TableCaption>
            <TableHeader>
              <TableRow>
                <TableHead>Learner</TableHead>
                <TableHead>Branch</TableHead>
                <TableHead>Progress</TableHead>
                <TableHead>Current course</TableHead>
                <TableHead>Due</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {learners.map((l) => (
                <TableRow key={l.name}>
                  <TableCell className="font-medium">{l.name}</TableCell>
                  <TableCell>{l.branch}</TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <div aria-hidden="true" className="h-2 w-24 rounded-full bg-muted">
                        <div
                          className="h-2 rounded-full bg-primary"
                          style={{
                            width: `${Math.round((l.done / Math.max(curriculum.steps.length, 1)) * 100)}%`,
                          }}
                        />
                      </div>
                      <span className="text-sm tabular-nums">
                        {l.done} of {curriculum.steps.length}
                      </span>
                    </div>
                  </TableCell>
                  <TableCell>{l.current}</TableCell>
                  <TableCell>{l.due}</TableCell>
                  <TableCell>
                    <StatusBadge entity="enrollment" status={l.status} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TabsContent>
      </Tabs>

      <CoursePicker
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        library={library}
        usage={usage}
        chosen={steps.map((s) => s.courseId)}
        onAdd={(ids) => {
          setSteps((list) => [
            ...list,
            ...ids.map((id) => ({
              courseId: id,
              required: true,
              afterPrevious: true,
              dueDays: 30,
            })),
          ]);
          setAnnounce(
            `${ids.length} ${ids.length === 1 ? 'course' : 'courses'} added to the path.`,
          );
          setPickerOpen(false);
        }}
      />
    </div>
  );
}

function CoursePicker({
  open,
  onOpenChange,
  library,
  usage,
  chosen,
  onAdd,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  library: readonly LibraryCourse[];
  usage: Record<string, number>;
  chosen: string[];
  onAdd: (ids: string[]) => void;
}) {
  const [query, setQuery] = React.useState('');
  const [picked, setPicked] = React.useState<string[]>([]);
  const searchId = React.useId();
  const needle = query.trim().toLowerCase();
  const shown = library.filter(
    (c) =>
      !needle ||
      c.title.toLowerCase().includes(needle) ||
      c.category.toLowerCase().includes(needle),
  );
  return (
    <Sheet
      open={open}
      onOpenChange={(o) => {
        if (!o) {
          setPicked([]);
          setQuery('');
        }
        onOpenChange(o);
      }}
    >
      <SheetContent side="right" className="w-full gap-0 sm:max-w-md">
        <SheetHeader className="border-b">
          <SheetTitle className="text-lg">Add courses</SheetTitle>
          <SheetDescription>
            Published courses from your library. A course can be in many curriculums.
          </SheetDescription>
        </SheetHeader>
        <div className="flex flex-1 flex-col gap-3 overflow-y-auto p-4">
          <div className="relative">
            <Label htmlFor={searchId} className="sr-only">
              Search courses
            </Label>
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              id={searchId}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Title or category"
              className="pl-8"
            />
          </div>
          <ul className="flex flex-col gap-1">
            {shown.map((c) => {
              const inPath = chosen.includes(c.id);
              const id = `${searchId}-${c.id}`;
              return (
                <li key={c.id}>
                  <label
                    htmlFor={id}
                    className={cn(
                      'flex min-h-14 items-center gap-3 rounded-lg px-2 py-2',
                      inPath ? 'opacity-60' : 'cursor-pointer hover:bg-muted',
                    )}
                  >
                    <input
                      id={id}
                      type="checkbox"
                      disabled={inPath}
                      checked={inPath || picked.includes(c.id)}
                      onChange={() =>
                        setPicked((p) =>
                          p.includes(c.id) ? p.filter((x) => x !== c.id) : [...p, c.id],
                        )
                      }
                      className="size-4 accent-primary"
                    />
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="text-sm font-medium">{c.title}</span>
                      <span className="text-xs text-muted-foreground">
                        {c.category} · {formatDuration(c.durationMinutes)} ·{' '}
                        {inPath
                          ? 'already in this path'
                          : `used in ${usage[c.id] ?? 0} ${(usage[c.id] ?? 0) === 1 ? 'curriculum' : 'curriculums'}`}
                      </span>
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        </div>
        <div className="border-t p-4">
          <Button
            type="button"
            className="w-full"
            disabled={picked.length === 0}
            onClick={() => onAdd(picked)}
          >
            <Plus aria-hidden="true" />
            {picked.length === 0
              ? 'Choose courses to add'
              : `Add ${picked.length} ${picked.length === 1 ? 'course' : 'courses'}`}
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
