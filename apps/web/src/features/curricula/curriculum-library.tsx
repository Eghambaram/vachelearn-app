'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  BookOpen,
  Check,
  Clock,
  Layers,
  ListOrdered,
  Plus,
  Recycle,
  Route,
  Search,
  Shuffle,
  Users,
} from 'lucide-react';
import { StatusBadge } from '@/components/status-badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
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
import { Textarea } from '@/components/ui/textarea';
import { formatDuration } from '@/lib/format';
import { cn } from '@/lib/utils';
import { useDemoNotice } from '@/features/demo-screens/demo-table';
import type { Curriculum, LibraryCourse } from './types';

/*
 * Curriculum library (D-150 demo pass; D-155 Needs decision): what a curriculum is next to a course, every
 * curriculum as a card, and a reuse matrix showing the same course in several curricula. Sample data from props.
 */

export function totalMinutes(c: Curriculum, library: readonly LibraryCourse[]) {
  return c.steps.reduce(
    (sum, s) => sum + (library.find((l) => l.id === s.courseId)?.durationMinutes ?? 0),
    0,
  );
}

export function CurriculumLibrary({
  curricula,
  library,
}: {
  curricula: readonly Curriculum[];
  library: readonly LibraryCourse[];
}) {
  const [query, setQuery] = React.useState('');
  const [createOpen, setCreateOpen] = React.useState(false);
  const { notice, show } = useDemoNotice();
  const searchId = React.useId();
  const needle = query.trim().toLowerCase();
  const shown = curricula.filter(
    (c) =>
      !needle ||
      c.name.toLowerCase().includes(needle) ||
      c.audience.some((a) => a.toLowerCase().includes(needle)),
  );

  return (
    <div className="flex flex-col gap-6">
      <Explainer />
      {notice}
      <Tabs defaultValue="curricula" className="gap-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <TabsList>
            <TabsTrigger value="curricula">Curriculums ({curricula.length})</TabsTrigger>
            <TabsTrigger value="reuse">Course reuse</TabsTrigger>
          </TabsList>
          <Button type="button" onClick={() => setCreateOpen(true)}>
            <Plus aria-hidden="true" />
            New curriculum
          </Button>
        </div>

        <TabsContent value="curricula" className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5 sm:w-80">
            <Label htmlFor={searchId}>Search curriculums</Label>
            <div className="relative">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
              />
              <Input
                id={searchId}
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Name or audience"
                className="pl-8"
              />
            </div>
          </div>
          <p className="text-sm text-muted-foreground" aria-live="polite">
            {shown.length === 1 ? '1 curriculum' : `${shown.length} curriculums`}
          </p>
          <ul className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {shown.map((c) => (
              <li key={c.id}>
                <CurriculumCard curriculum={c} library={library} />
              </li>
            ))}
          </ul>
        </TabsContent>

        <TabsContent value="reuse">
          <ReuseMatrix curricula={curricula} library={library} />
        </TabsContent>
      </Tabs>

      <CreateDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        onDone={(name) =>
          show(
            `Demo — “${name}” was not created. Once connected it opens as a draft in the builder.`,
          )
        }
      />
    </div>
  );
}

function Explainer() {
  const items = [
    {
      icon: BookOpen,
      title: 'Course',
      body: 'One training programme on one topic or skill — for example Fire Safety or Machine Operation.',
    },
    {
      icon: Route,
      title: 'Curriculum',
      body: 'Several courses in a set order for one objective — for example New Employee Training.',
    },
    {
      icon: Recycle,
      title: 'Reuse',
      body: 'A curriculum holds many courses, and the same course can sit in many curriculums. Update it once.',
    },
  ];
  return (
    <section aria-label="Courses and curriculums" className="grid gap-3 md:grid-cols-3">
      {items.map((item) => (
        <div key={item.title} className="flex gap-3 rounded-xl border bg-card p-4">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <item.icon aria-hidden="true" className="size-5" />
          </span>
          <div className="flex flex-col gap-0.5">
            <p className="font-semibold">{item.title}</p>
            <p className="text-sm text-muted-foreground">{item.body}</p>
          </div>
        </div>
      ))}
    </section>
  );
}

function CurriculumCard({
  curriculum: c,
  library,
}: {
  curriculum: Curriculum;
  library: readonly LibraryCourse[];
}) {
  const courses = c.steps.map((s) => library.find((l) => l.id === s.courseId)!);
  return (
    <article className="group relative flex h-full flex-col gap-4 rounded-2xl border bg-card p-5 shadow-sm transition-shadow focus-within:ring-2 focus-within:ring-ring hover:shadow-md">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex min-w-0 flex-col gap-1">
          <h2 className="text-lg leading-snug font-semibold">
            <Link
              href={`/admin/curricula/${c.id}`}
              className="outline-hidden after:absolute after:inset-0"
            >
              {c.name}
            </Link>
          </h2>
          <p className="text-sm text-muted-foreground">{c.objective}</p>
        </div>
        <StatusBadge entity="course" status={c.status} />
      </div>

      {/* The path at a glance: numbered courses joined by a line. */}
      <ol aria-label={`Courses in ${c.name}`} className="flex flex-wrap items-center gap-1.5">
        {courses.map((course, i) => (
          <li key={course.id} className="flex items-center gap-1.5">
            <span
              className={cn(
                'inline-flex max-w-48 items-center gap-1.5 truncate rounded-full border px-2.5 py-1 text-xs',
                !c.steps[i]!.required && 'border-dashed text-muted-foreground',
              )}
            >
              <span className="font-semibold tabular-nums">{i + 1}</span>
              <span className="truncate">{course.title.replace(' (Demo)', '')}</span>
              {!c.steps[i]!.required ? <span className="sr-only">(optional)</span> : null}
            </span>
            {i < courses.length - 1 ? (
              <ArrowRight aria-hidden="true" className="size-3 text-muted-foreground" />
            ) : null}
          </li>
        ))}
      </ol>

      <ul className="mt-auto flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
        <li className="flex items-center gap-1.5">
          <Layers aria-hidden="true" className="size-4" />
          {courses.length} courses
        </li>
        <li className="flex items-center gap-1.5">
          <Clock aria-hidden="true" className="size-4" />
          {formatDuration(totalMinutes(c, library))}
        </li>
        <li className="flex items-center gap-1.5">
          {c.sequence === 'ordered' ? (
            <ListOrdered aria-hidden="true" className="size-4" />
          ) : (
            <Shuffle aria-hidden="true" className="size-4" />
          )}
          {c.sequence === 'ordered' ? 'In order' : 'Any order'}
        </li>
        <li className="flex items-center gap-1.5">
          <Users aria-hidden="true" className="size-4" />
          {c.enrolled} enrolled
        </li>
      </ul>
      {c.enrolled > 0 ? (
        <div className="flex items-center gap-3">
          <div aria-hidden="true" className="h-2 flex-1 rounded-full bg-muted">
            <div
              className="h-2 rounded-full bg-primary"
              style={{ width: `${c.completedPercent}%` }}
            />
          </div>
          <span className="text-sm font-medium tabular-nums">{c.completedPercent}% completed</span>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">Not assigned yet · version {c.version}</p>
      )}
    </article>
  );
}

/** Courses × curricula: where each course is used, with its step number. The text equivalent of reuse. */
function ReuseMatrix({
  curricula,
  library,
}: {
  curricula: readonly Curriculum[];
  library: readonly LibraryCourse[];
}) {
  const used = library
    .map((course) => ({
      course,
      places: curricula.map((c) => c.steps.findIndex((s) => s.courseId === course.id)),
    }))
    .sort(
      (a, b) =>
        b.places.filter((p) => p >= 0).length - a.places.filter((p) => p >= 0).length ||
        a.course.title.localeCompare(b.course.title),
    );
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted-foreground">
        Each number is the course’s step in that curriculum. A change to a course reaches every
        curriculum that uses it, as a new version.
      </p>
      <Table containerLabel="Course reuse across curriculums">
        <TableCaption className="sr-only">Course reuse across curriculums</TableCaption>
        <TableHeader>
          <TableRow>
            <TableHead>Course</TableHead>
            <TableHead className="text-right">Used in</TableHead>
            {curricula.map((c) => (
              <TableHead key={c.id} className="min-w-28 text-center text-xs">
                {c.name.replace(' (Demo)', '')}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {used.map(({ course, places }) => {
            const count = places.filter((p) => p >= 0).length;
            return (
              <TableRow key={course.id}>
                <TableCell className="font-medium">
                  {course.title}
                  <span className="block text-xs font-normal text-muted-foreground">
                    {course.category} · {course.mode}
                  </span>
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {count === 0 ? (
                    <span className="text-muted-foreground">Not used</span>
                  ) : (
                    `${count} ${count === 1 ? 'curriculum' : 'curriculums'}`
                  )}
                </TableCell>
                {places.map((p, i) => (
                  <TableCell key={curricula[i]!.id} className="text-center">
                    {p >= 0 ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-success-subtle px-2 py-0.5 text-xs font-semibold text-success">
                        <Check aria-hidden="true" className="size-3" />
                        Step {p + 1}
                      </span>
                    ) : (
                      <span className="text-muted-foreground">
                        <span aria-hidden="true">–</span>
                        <span className="sr-only">Not included</span>
                      </span>
                    )}
                  </TableCell>
                ))}
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}

function CreateDialog({
  open,
  onOpenChange,
  onDone,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDone: (name: string) => void;
}) {
  const [name, setName] = React.useState('');
  const [objective, setObjective] = React.useState('');
  const [sequence, setSequence] = React.useState('ordered');
  const [error, setError] = React.useState(false);
  const nameRef = React.useRef<HTMLInputElement>(null);
  const nameId = React.useId();
  const objId = React.useId();
  const errId = React.useId();
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) {
          setName('');
          setObjective('');
          setError(false);
        }
        onOpenChange(o);
      }}
    >
      <DialogContent className="sm:max-w-lg">
        <form
          noValidate
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim()) {
              setError(true);
              nameRef.current?.focus();
              return;
            }
            onDone(name.trim());
            onOpenChange(false);
            setName('');
            setObjective('');
          }}
        >
          <DialogHeader>
            <DialogTitle>New curriculum</DialogTitle>
            <DialogDescription>
              Name it after the objective. You add courses in the builder next.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={nameId}>Name</Label>
            <Input
              ref={nameRef}
              id={nameId}
              value={name}
              onChange={(e) => setName(e.target.value)}
              aria-invalid={error || undefined}
              aria-describedby={error ? errId : undefined}
              placeholder="e.g. New Employee Training"
            />
            {error ? (
              <p id={errId} className="text-sm text-danger">
                Enter a name.
              </p>
            ) : null}
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={objId}>Learning objective (optional)</Label>
            <Textarea id={objId} value={objective} onChange={(e) => setObjective(e.target.value)} />
          </div>
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 text-sm font-medium">Order of courses</legend>
            <RadioGroup value={sequence} onValueChange={setSequence}>
              {[
                ['ordered', 'In order', 'Each course unlocks when the one before is complete.'],
                ['any', 'Any order', 'Learners take the courses in any order.'],
              ].map(([value, label, help]) => (
                <label
                  key={value}
                  htmlFor={`${nameId}-${value}`}
                  className="flex cursor-pointer items-start gap-3 rounded-lg border p-3 has-[[data-state=checked]]:border-primary"
                >
                  <RadioGroupItem id={`${nameId}-${value}`} value={value!} className="mt-0.5" />
                  <span className="flex flex-col">
                    <span className="text-sm font-medium">{label}</span>
                    <span className="text-sm text-muted-foreground">{help}</span>
                  </span>
                </label>
              ))}
            </RadioGroup>
          </fieldset>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit">Create draft</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
