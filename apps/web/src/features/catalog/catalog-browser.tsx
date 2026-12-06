'use client';

import * as React from 'react';
import { Search, SearchX, SlidersHorizontal, X } from 'lucide-react';
import { CourseLevel } from '@vachelearn/contracts';
import { EmptyState } from '@/components/empty-state';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { getMessages } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type { CatalogCourse } from './types';
import { CourseCard } from './course-card';

// English only for now (D-028); becomes per-request when a second language is added.
const t = getMessages();
const c = t.catalog;

export type BrowserCourse = Omit<CatalogCourse, 'modules'> & {
  href: string;
  enrollment?: { completed: boolean } | null;
};

type Price = 'any' | 'free' | 'paid';
type Length = 'any' | 'short' | 'medium' | 'long';
type Sort = 'title' | 'shortest' | 'free';
type Filters = { categories: string[]; price: Price; levels: string[]; length: Length };

const NONE: Filters = { categories: [], price: 'any', levels: [], length: 'any' };
const PRICES: Price[] = ['any', 'free', 'paid'];
const LENGTHS: Length[] = ['any', 'short', 'medium', 'long'];

const lengthOf = (minutes: number): Exclude<Length, 'any'> =>
  minutes < 60 ? 'short' : minutes <= 180 ? 'medium' : 'long';
const isFree = (course: BrowserCourse) => !course.price;

function matches(course: BrowserCourse, f: Filters, needle: string) {
  return (
    (f.categories.length === 0 || f.categories.includes(course.category?.name ?? '')) &&
    (f.price === 'any' || (f.price === 'free') === isFree(course)) &&
    (f.levels.length === 0 || f.levels.includes(course.level)) &&
    (f.length === 'any' || lengthOf(course.durationMinutes) === f.length) &&
    (!needle ||
      course.title.toLowerCase().includes(needle) ||
      course.summary.toLowerCase().includes(needle))
  );
}

const countOf = (f: Filters) =>
  f.categories.length +
  f.levels.length +
  (f.price !== 'any' ? 1 : 0) +
  (f.length !== 'any' ? 1 : 0);

const toggle = (list: string[], value: string) =>
  list.includes(value) ? list.filter((v) => v !== value) : [...list, value];

/**
 * Searchable, filterable course grid (demo catalog and public tenant pages, D-110/D-111). A quick category row for
 * the common case and a filter panel (category with its own search, price, level, length) that stays usable however
 * many categories an organisation adds (D-150 demo pass). Filtering is local to the page's sample courses; the count
 * is announced politely.
 */
export function CatalogBrowser({ courses }: { courses: readonly BrowserCourse[] }) {
  const [query, setQuery] = React.useState('');
  const [filters, setFilters] = React.useState<Filters>(NONE);
  const [sort, setSort] = React.useState<Sort>('title');
  const [open, setOpen] = React.useState(false);
  const searchId = React.useId();
  const sortId = React.useId();

  const categories = React.useMemo(
    () =>
      [
        ...new Set(courses.map((course) => course.category?.name).filter(Boolean)),
      ].sort() as string[],
    [courses],
  );
  const needle = query.trim().toLowerCase();
  const shown = courses
    .filter((course) => matches(course, filters, needle))
    .sort((a, b) =>
      sort === 'shortest'
        ? a.durationMinutes - b.durationMinutes
        : sort === 'free'
          ? Number(isFree(b)) - Number(isFree(a)) || a.title.localeCompare(b.title)
          : a.title.localeCompare(b.title),
    );
  const active = countOf(filters);

  const clear = () => {
    setQuery('');
    setFilters(NONE);
  };

  const chips: { key: string; label: string; remove: () => void }[] = [
    ...filters.categories.map((name) => ({
      key: `c-${name}`,
      label: name,
      remove: () =>
        setFilters((f) => ({ ...f, categories: f.categories.filter((v) => v !== name) })),
    })),
    ...(filters.price !== 'any'
      ? [
          {
            key: 'price',
            label: c.prices[filters.price],
            remove: () => setFilters((f) => ({ ...f, price: 'any' as const })),
          },
        ]
      : []),
    ...filters.levels.map((level) => ({
      key: `l-${level}`,
      label: t.courses.levels[level as CourseLevel],
      remove: () => setFilters((f) => ({ ...f, levels: f.levels.filter((v) => v !== level) })),
    })),
    ...(filters.length !== 'any'
      ? [
          {
            key: 'length',
            label: c.durations[filters.length],
            remove: () => setFilters((f) => ({ ...f, length: 'any' as const })),
          },
        ]
      : []),
  ];

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative w-full sm:max-w-sm">
          <label htmlFor={searchId} className="sr-only">
            {c.searchLabel}
          </label>
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            id={searchId}
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={c.searchPlaceholder}
            className="h-11 rounded-xl bg-card pl-9"
          />
        </div>
        <div className="flex items-center gap-2 sm:ml-auto">
          <Button
            type="button"
            variant="outline"
            className="h-11 rounded-xl bg-card"
            onClick={() => setOpen(true)}
          >
            <SlidersHorizontal aria-hidden="true" />
            {c.filters}
            {active > 0 ? (
              <span className="ml-0.5 inline-flex min-w-5 items-center justify-center rounded-full bg-[var(--site-accent,var(--vl-color-primary))] px-1.5 text-xs font-semibold text-primary-foreground">
                {active}
                <span className="sr-only">{`, ${c.filtersCount(active)}`}</span>
              </span>
            ) : null}
          </Button>
          <label id={sortId} className="sr-only">
            {c.sortLabel}
          </label>
          <Select value={sort} onValueChange={(v) => setSort(v as Sort)}>
            <SelectTrigger aria-labelledby={sortId} className="h-11 w-40 rounded-xl bg-card">
              <SelectValue>{c.sorts[sort]}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {(Object.keys(c.sorts) as Sort[]).map((key) => (
                <SelectItem key={key} value={key}>
                  {c.sorts[key]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Quick categories: one scrolling row, so more categories never push the grid down. */}
      <div
        role="group"
        aria-label={c.quickCategories}
        className="-mx-1 flex snap-x gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:thin]"
      >
        {[null, ...categories].map((name) => {
          const pressed =
            name === null ? filters.categories.length === 0 : filters.categories.includes(name);
          return (
            <button
              key={name ?? 'all'}
              type="button"
              aria-pressed={pressed}
              onClick={() =>
                setFilters((f) => ({
                  ...f,
                  categories: name === null ? [] : toggle(f.categories, name),
                }))
              }
              className={cn(
                'h-9 shrink-0 snap-start rounded-full border px-4 text-sm font-medium whitespace-nowrap transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                pressed
                  ? 'border-transparent bg-[var(--site-accent,var(--vl-color-primary))] text-primary-foreground'
                  : 'bg-card text-foreground hover:bg-muted',
              )}
            >
              {name ?? c.allCategories}
            </button>
          );
        })}
      </div>

      {chips.length > 0 ? (
        <ul aria-label={c.filtersCount(active)} className="flex flex-wrap items-center gap-2">
          {chips.map((chip) => (
            <li key={chip.key}>
              <button
                type="button"
                onClick={chip.remove}
                className="inline-flex h-8 items-center gap-1.5 rounded-full border bg-muted px-3 text-sm hover:bg-muted/70 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                <span aria-hidden="true">{chip.label}</span>
                <span className="sr-only">{c.removeFilter(chip.label)}</span>
                <X aria-hidden="true" className="size-3.5" />
              </button>
            </li>
          ))}
          <li>
            <Button type="button" variant="ghost" size="sm" onClick={() => setFilters(NONE)}>
              {c.clearAll}
            </Button>
          </li>
        </ul>
      ) : null}

      <p aria-live="polite" className="text-sm text-muted-foreground">
        {c.results(shown.length)}
      </p>

      {shown.length === 0 ? (
        <EmptyState
          icon={<SearchX />}
          title={c.noResultsTitle}
          description={c.noResultsBody}
          action={
            <Button variant="outline" onClick={clear}>
              {c.clearFilters}
            </Button>
          }
        />
      ) : (
        <ul className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {shown.map(({ href, enrollment, ...course }) => (
            <CourseCard
              key={course.id}
              course={{ ...course, modules: [] }}
              href={href}
              enrollment={enrollment ?? null}
            />
          ))}
        </ul>
      )}

      <FilterPanel
        open={open}
        onOpenChange={setOpen}
        courses={courses}
        categories={categories}
        needle={needle}
        applied={filters}
        onApply={(next) => {
          setFilters(next);
          setOpen(false);
        }}
      />
    </div>
  );
}

/** The filter panel: changes are a draft until "Show N courses", which says how many will match. */
function FilterPanel({
  open,
  onOpenChange,
  courses,
  categories,
  needle,
  applied,
  onApply,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  courses: readonly BrowserCourse[];
  categories: string[];
  needle: string;
  applied: Filters;
  onApply: (filters: Filters) => void;
}) {
  const [draft, setDraft] = React.useState(applied);
  const [find, setFind] = React.useState('');
  const findId = React.useId();
  const [wasOpen, setWasOpen] = React.useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setDraft(applied);
      setFind('');
    }
  }
  const matching = courses.filter((course) => matches(course, draft, needle)).length;
  const countFor = (patch: Partial<Filters>) =>
    courses.filter((course) => matches(course, { ...draft, ...patch }, needle)).length;
  const visibleCategories = categories.filter((name) =>
    name.toLowerCase().includes(find.trim().toLowerCase()),
  );

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full gap-0 sm:max-w-md">
        <SheetHeader className="border-b">
          <SheetTitle className="text-lg">{c.filterTitle}</SheetTitle>
          <SheetDescription>{c.filterDescription}</SheetDescription>
        </SheetHeader>
        <div className="flex flex-1 flex-col gap-7 overflow-y-auto p-4">
          <fieldset className="flex flex-col gap-3">
            <legend className="mb-2 text-sm font-semibold">{c.categoriesHeading}</legend>
            {categories.length > 6 ? (
              <div className="relative">
                <Label htmlFor={findId} className="sr-only">
                  {c.categorySearch}
                </Label>
                <Search
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
                />
                <Input
                  id={findId}
                  type="search"
                  value={find}
                  onChange={(e) => setFind(e.target.value)}
                  placeholder={c.categorySearch}
                  className="pl-8"
                />
              </div>
            ) : null}
            <ul className="flex max-h-64 flex-col gap-1 overflow-y-auto">
              {visibleCategories.map((name) => {
                const id = `${findId}-${name}`;
                return (
                  <li key={name}>
                    <label
                      htmlFor={id}
                      className="flex min-h-10 cursor-pointer items-center gap-3 rounded-lg px-2 hover:bg-muted"
                    >
                      <Checkbox
                        id={id}
                        checked={draft.categories.includes(name)}
                        onCheckedChange={() =>
                          setDraft((d) => ({ ...d, categories: toggle(d.categories, name) }))
                        }
                      />
                      <span className="flex-1 text-sm">{name}</span>
                      <span className="text-xs text-muted-foreground tabular-nums">
                        {courses.filter((course) => course.category?.name === name).length}
                      </span>
                    </label>
                  </li>
                );
              })}
              {visibleCategories.length === 0 ? (
                <li className="px-2 text-sm text-muted-foreground">{c.noCategory}</li>
              ) : null}
            </ul>
          </fieldset>

          <ChoiceGroup
            legend={c.priceHeading}
            value={draft.price}
            options={PRICES.map((p) => ({
              value: p,
              label: c.prices[p],
              count: countFor({ price: p }),
            }))}
            onChange={(price) => setDraft((d) => ({ ...d, price: price as Price }))}
          />

          <fieldset className="flex flex-col gap-1">
            <legend className="mb-2 text-sm font-semibold">{c.levelHeading}</legend>
            {CourseLevel.options.map((level) => {
              const id = `${findId}-level-${level}`;
              return (
                <label
                  key={level}
                  htmlFor={id}
                  className="flex min-h-10 cursor-pointer items-center gap-3 rounded-lg px-2 hover:bg-muted"
                >
                  <Checkbox
                    id={id}
                    checked={draft.levels.includes(level)}
                    onCheckedChange={() =>
                      setDraft((d) => ({ ...d, levels: toggle(d.levels, level) }))
                    }
                  />
                  <span className="text-sm">{t.courses.levels[level]}</span>
                </label>
              );
            })}
          </fieldset>

          <ChoiceGroup
            legend={c.durationHeading}
            value={draft.length}
            options={LENGTHS.map((l) => ({
              value: l,
              label: c.durations[l],
              count: countFor({ length: l }),
            }))}
            onChange={(length) => setDraft((d) => ({ ...d, length: length as Length }))}
          />
        </div>
        <SheetFooter className="flex-row border-t">
          <Button type="button" variant="ghost" onClick={() => setDraft(NONE)}>
            {c.clearAll}
          </Button>
          <Button type="button" className="flex-1" onClick={() => onApply(draft)}>
            {c.showResults(matching)}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}

function ChoiceGroup({
  legend,
  value,
  options,
  onChange,
}: {
  legend: string;
  value: string;
  options: { value: string; label: string; count: number }[];
  onChange: (value: string) => void;
}) {
  const id = React.useId();
  return (
    <fieldset className="flex flex-col gap-1">
      <legend className="mb-2 text-sm font-semibold">{legend}</legend>
      <RadioGroup value={value} onValueChange={onChange} className="gap-1">
        {options.map((o) => (
          <label
            key={o.value}
            htmlFor={`${id}-${o.value}`}
            className="flex min-h-10 cursor-pointer items-center gap-3 rounded-lg px-2 hover:bg-muted"
          >
            <RadioGroupItem id={`${id}-${o.value}`} value={o.value} />
            <span className="flex-1 text-sm">{o.label}</span>
            <span className="text-xs text-muted-foreground tabular-nums">{o.count}</span>
          </label>
        ))}
      </RadioGroup>
    </fieldset>
  );
}
