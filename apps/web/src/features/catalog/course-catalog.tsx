'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Clock, GraduationCap, MonitorSmartphone, SlidersHorizontal } from 'lucide-react';
import {
  CatalogDuration,
  CourseLanguage,
  CourseLevel,
  DeliveryMode,
  type CatalogCourseCard,
  type CatalogCoursePage,
  type CatalogFilterOptions,
} from '@vachelearn/contracts';
import { EmptyState } from '@/components/empty-state';
import { ErrorState } from '@/components/error-state';
import { FilterBar } from '@/components/filter-bar';
import { FormField } from '@/components/form-field';
import { InlineAlert, useFocusOnChange } from '@/components/inline-alert';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { catalogCoverUrl, listCatalogCourses } from '@/lib/api/catalog-courses';
import type { ApiResult } from '@/lib/api/client';
import { formatDuration } from '@/lib/format';
import { getMessages } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import {
  ANY,
  NO_CATALOG_FILTERS,
  catalogAddress,
  catalogQueryFrom,
  type CatalogFilters,
} from './catalog-query';
import { CourseVisual } from './course-card';

// English only for now (D-028); becomes per-request when a second language is added.
const t = getMessages();
const c = t.courseCatalog;

/**
 * The tenant catalog (Slice 3.7b; D-143): search and filters live in the address bar, so a filtered list can be
 * shared, reloaded and reached with Back; changing them re-reads the first page on the server. "Show more" adds the
 * next page here. The count is announced politely; added courses move focus to the first new one.
 */
export function CourseCatalog({
  initial,
  filters,
  options,
}: {
  initial: ApiResult<CatalogCoursePage>;
  filters: CatalogFilters;
  options: CatalogFilterOptions;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = React.useTransition();
  const [draftQuery, setDraftQuery] = React.useState(filters.q);
  // The search last sent to the address: a slower answer for an older one never overwrites newer typing (UX M6).
  const [requestedQ, setRequestedQ] = React.useState(filters.q);
  const [showFilters, setShowFilters] = React.useState(false);
  const filtersId = React.useId();
  const searchTimer = React.useRef<ReturnType<typeof setTimeout>>(undefined);

  const [rows, setRows] = React.useState<CatalogCourseCard[]>(initial.ok ? initial.data.data : []);
  const [cursor, setCursor] = React.useState(initial.ok ? initial.data.page.nextCursor : null);
  const [loadingMore, setLoadingMore] = React.useState(false);
  const [moreError, setMoreError] = React.useState<string | null>(null);
  const [firstAdded, setFirstAdded] = React.useState<string | null>(null);
  const moreErrorRef = useFocusOnChange<HTMLDivElement>(moreError);
  const addedRef = useFocusOnChange<HTMLAnchorElement>(firstAdded);

  // A new first page from the server (filters changed) replaces the list.
  const [shown, setShown] = React.useState(initial);
  if (initial !== shown) {
    setShown(initial);
    setRows(initial.ok ? initial.data.data : []);
    setCursor(initial.ok ? initial.data.page.nextCursor : null);
    setFirstAdded(null);
    setMoreError(null);
  }
  // Back/Forward changes the address: the search box follows it — but not for a search this page asked for.
  const [shownQ, setShownQ] = React.useState(filters.q);
  if (filters.q !== shownQ) {
    setShownQ(filters.q);
    if (filters.q !== requestedQ) {
      setRequestedQ(filters.q);
      setDraftQuery(filters.q);
    }
  }

  function apply(next: CatalogFilters) {
    clearTimeout(searchTimer.current);
    setRequestedQ(next.q.trim());
    startTransition(() => router.replace(catalogAddress(pathname, next), { scroll: false }));
  }

  async function more() {
    if (!cursor || loadingMore) return;
    setLoadingMore(true);
    setMoreError(null);
    const result = await listCatalogCourses({ ...catalogQueryFrom(filters), cursor });
    setLoadingMore(false);
    if (!result.ok) {
      setMoreError(c.loadError);
      return;
    }
    setRows((r) => [...r, ...result.data.data]);
    setCursor(result.data.page.nextCursor);
    setFirstAdded(result.data.data[0]?.id ?? null);
  }

  const filtered =
    JSON.stringify({ ...filters, sort: 'title' }) !== JSON.stringify(NO_CATALOG_FILTERS);
  const activeCount = (
    ['categoryId', 'tagId', 'level', 'deliveryMode', 'language', 'duration'] as const
  ).filter((k) => filters[k] !== ANY).length;

  const select = (
    key: keyof Omit<CatalogFilters, 'q'>,
    label: string,
    values: readonly { value: string; label: string }[],
    { withAny = true, className = 'md:w-44' } = {},
  ) => (
    <FormField label={label} className={className}>
      {(field) => (
        <Select
          value={filters[key]}
          onValueChange={(value) => apply({ ...filters, q: draftQuery, [key]: value })}
        >
          <SelectTrigger {...field} className="h-9 w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {withAny ? <SelectItem value={ANY}>{c.any}</SelectItem> : null}
            {values.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
    </FormField>
  );

  return (
    <div className="flex flex-col gap-6">
      <FilterBar
        search={{
          value: draftQuery,
          onChange: (q) => {
            setDraftQuery(q);
            clearTimeout(searchTimer.current);
            searchTimer.current = setTimeout(() => apply({ ...filters, q }), 300);
          },
          label: c.searchLabel,
          placeholder: c.searchPlaceholder,
        }}
        activeCount={activeCount}
        onClear={() => {
          setDraftQuery('');
          apply({ ...NO_CATALOG_FILTERS, sort: filters.sort });
        }}
      >
        <Button
          type="button"
          variant="outline"
          className="md:hidden"
          aria-expanded={showFilters}
          aria-controls={filtersId}
          onClick={() => setShowFilters((v) => !v)}
        >
          <SlidersHorizontal aria-hidden="true" />
          {c.filtersToggle(activeCount)}
        </Button>
        {/* Below md the menus are behind the toggle (UX M4); from md they are always shown. */}
        <div id={filtersId} className={cn('contents', !showFilters && 'max-md:hidden')}>
          {options.categories.length > 0
            ? select(
                'categoryId',
                c.category,
                options.categories.map((o) => ({ value: o.id, label: o.name })),
              )
            : null}
          {options.tags.length > 0
            ? select(
                'tagId',
                c.tag,
                options.tags.map((o) => ({ value: o.id, label: o.name })),
              )
            : null}
          {select(
            'level',
            c.level,
            CourseLevel.options.map((v) => ({ value: v, label: t.courses.levels[v] })),
            { className: 'md:w-36' },
          )}
          {select(
            'deliveryMode',
            c.format,
            DeliveryMode.options.map((v) => ({ value: v, label: t.courses.deliveryModes[v] })),
            { className: 'md:w-36' },
          )}
          {select(
            'language',
            c.language,
            CourseLanguage.options.map((v) => ({ value: v, label: t.courseAdmin.languages[v] })),
            { className: 'md:w-36' },
          )}
          {select(
            'duration',
            c.duration,
            CatalogDuration.options.map((v) => ({ value: v, label: c.durations[v] })),
          )}
          {select(
            'sort',
            c.sort,
            (['title', 'newest'] as const).map((v) => ({ value: v, label: c.sorts[v] })),
            { withAny: false },
          )}
        </div>
      </FilterBar>

      <p role="status" className="text-sm text-muted-foreground">
        {pending ? c.loading : initial.ok ? c.results(rows.length, cursor !== null) : null}
      </p>

      {!initial.ok ? (
        <ErrorState
          description={c.loadError}
          requestId={initial.error.requestId !== 'none' ? initial.error.requestId : undefined}
          action={
            <Button
              type="button"
              variant="outline"
              onClick={() => startTransition(() => router.refresh())}
            >
              {c.tryAgain}
            </Button>
          }
        />
      ) : rows.length === 0 ? (
        <EmptyState
          headingLevel="h2"
          title={filtered ? c.noMatchTitle : c.emptyTitle}
          description={filtered ? c.noMatchBody : c.emptyBody}
          action={
            // No match: the filter bar's own "Clear filters" is the way back (one control, not two).
            filtered ? undefined : (
              <Link
                href="/learn/my-learning"
                className="font-medium text-primary underline-offset-4 hover:underline"
              >
                {t.nav.myLearning}
              </Link>
            )
          }
        />
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" aria-busy={pending || undefined}>
          {rows.map((course) => (
            <CatalogCard
              key={course.id}
              course={course}
              href={catalogAddress(`/learn/catalog/${encodeURIComponent(course.id)}`, filters)}
              linkRef={course.id === firstAdded ? addedRef : undefined}
            />
          ))}
        </ul>
      )}

      {moreError ? (
        <InlineAlert ref={moreErrorRef} tone="danger">
          {moreError}
        </InlineAlert>
      ) : null}
      {initial.ok && cursor ? (
        <span className="self-center">
          <Button
            type="button"
            variant="outline"
            aria-disabled={loadingMore || undefined}
            onClick={more}
          >
            {loadingMore ? c.loadingMore : c.showMore}
          </Button>
        </span>
      ) : null}
    </div>
  );
}

/** One catalog card: the whole card is one link, named by the course title. The cover is decorative (alt ""). */
export function CatalogCard({
  course,
  href,
  linkRef,
}: {
  course: CatalogCourseCard;
  /** The course page, carrying the list's filters so "Back to the catalog" returns to the same list (UX M5). */
  href: string;
  linkRef?: React.Ref<HTMLAnchorElement>;
}) {
  return (
    <li className="group relative flex flex-col overflow-hidden rounded-2xl border bg-card shadow-sm transition-shadow duration-200 focus-within:ring-2 focus-within:ring-ring hover:shadow-md">
      {course.hasCover ? (
        // A signed redirect, so not next/image (no caching); decorative — the title names the course.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={catalogCoverUrl(course.id)}
          alt=""
          loading="lazy"
          className="h-28 w-full object-cover"
        />
      ) : (
        <CourseVisual category={course.category?.name ?? null} />
      )}
      <div className="flex flex-1 flex-col gap-3 p-5">
        {course.category ? (
          <p className="text-xs font-semibold tracking-wide text-primary uppercase">
            {course.category.name}
          </p>
        ) : null}
        <h2 className="text-lg leading-snug font-semibold">
          <Link
            ref={linkRef}
            href={href}
            // A transparent outline, not none: it turns visible in forced colours, where the ring is dropped (UX M3).
            className="outline-hidden after:absolute after:inset-0"
          >
            {course.title}
          </Link>
        </h2>
        {course.summary ? (
          <p className="line-clamp-2 text-sm text-muted-foreground">{course.summary}</p>
        ) : null}
        <ul className="mt-auto flex flex-wrap gap-x-4 gap-y-1 pt-2 text-sm text-muted-foreground">
          {course.level ? (
            <li className="flex items-center gap-1.5">
              <GraduationCap aria-hidden="true" className="size-4" />
              {t.courses.levels[course.level]}
            </li>
          ) : null}
          <li className="flex items-center gap-1.5">
            <Clock aria-hidden="true" className="size-4" />
            {course.durationMinutes !== null
              ? formatDuration(course.durationMinutes)
              : c.durationNotSet}
          </li>
          {course.deliveryMode ? (
            <li className="flex items-center gap-1.5">
              <MonitorSmartphone aria-hidden="true" className="size-4" />
              {t.courses.deliveryModes[course.deliveryMode]}
            </li>
          ) : null}
        </ul>
      </div>
    </li>
  );
}
