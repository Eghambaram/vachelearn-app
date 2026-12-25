'use client';

import * as React from 'react';
import Link from 'next/link';
import { FileText, Video } from 'lucide-react';
import type {
  CatalogItemStatus,
  ContentItemKind,
  ContentItemListPage,
  ContentItemSummary,
} from '@vachelearn/contracts';
import { DataTable, type DataTableColumn } from '@/components/data-table';
import { FilterBar } from '@/components/filter-bar';
import { FormField } from '@/components/form-field';
import { Pagination } from '@/components/pagination';
import { StatusBadge } from '@/components/status-badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type { ApiResult } from '@/lib/api/client';
import { listContentItems } from '@/lib/api/content-library';
import { formatDate, formatFileSize } from '@/lib/format';
import { getMessages } from '@/lib/i18n';
import { DEFAULT_PAGE_LIMIT, useCursorPagination, type PageLimit } from '@/lib/table';

// English only for now (D-028); becomes per-request when a second language is added.
const t = getMessages();
const l = t.contentLibrary;
const ALL = 'all';

export function KindLabel({ kind }: { kind: ContentItemKind }) {
  const Icon = kind === 'video' ? Video : FileText;
  return (
    <span className="inline-flex items-center gap-1.5">
      <Icon aria-hidden="true" className="size-4 text-muted-foreground" />
      {l.types[kind]}
    </span>
  );
}

const COLUMNS: DataTableColumn<ContentItemSummary>[] = [
  {
    id: 'title',
    header: l.columns.title,
    className: 'whitespace-normal min-w-56',
    cell: (row) => (
      <Link
        href={`/admin/library/${row.id}`}
        className="font-medium text-primary underline-offset-4 hover:underline"
      >
        {row.title}
      </Link>
    ),
  },
  { id: 'type', header: l.columns.type, cell: (row) => <KindLabel kind={row.kind} /> },
  {
    id: 'file',
    header: l.columns.file,
    className: 'whitespace-normal min-w-48',
    cell: (row) => (
      <span className="flex flex-col">
        <span className="break-all">{row.file.fileName}</span>
        <span className="text-xs text-muted-foreground">
          {formatFileSize(row.file.sizeBytes)}
          {row.file.status !== 'ready' ? ` · ${l.fileState[row.file.status]}` : ''}
        </span>
      </span>
    ),
  },
  { id: 'used', header: l.columns.usedIn, cell: (row) => l.usedInLessons(row.usedInLessons) },
  {
    id: 'status',
    header: l.columns.status,
    cell: (row) => <StatusBadge entity="catalogItem" status={row.status} />,
  },
  { id: 'added', header: l.columns.added, cell: (row) => formatDate(row.createdAt) },
];

type Filters = {
  search: string;
  kind: ContentItemKind | typeof ALL;
  status: CatalogItemStatus;
  sort: 'newest' | 'title';
};
const NO_FILTERS: Filters = { search: '', kind: ALL, status: 'active', sort: 'newest' };

/**
 * The Content library (Slice 3.9b, D-158) through the real API: active items by default, archived on request; the
 * filters narrow the list and every page comes from the API (cursors are bound to the query).
 */
export function LibraryList({
  initial,
  canAdd,
}: {
  initial: ApiResult<ContentItemListPage>;
  canAdd: boolean;
}) {
  const [filters, setFilters] = React.useState<Filters>(NO_FILTERS);
  const [limit, setLimit] = React.useState<PageLimit>(DEFAULT_PAGE_LIMIT);
  const [result, setResult] = React.useState(initial);
  const [pending, startTransition] = React.useTransition();
  const pager = useCursorPagination();
  const searchTimer = React.useRef<ReturnType<typeof setTimeout>>(undefined);

  function load(next: { filters?: Filters; limit?: PageLimit; cursor?: string | null }) {
    const f = next.filters ?? filters;
    startTransition(async () =>
      setResult(
        await listContentItems({
          search: f.search.trim() || undefined,
          kind: f.kind === ALL ? undefined : f.kind,
          status: f.status,
          sort: f.sort,
          limit: next.limit ?? limit,
          cursor: next.cursor ?? undefined,
        }),
      ),
    );
  }

  function changeFilters(next: Filters, { debounce = false } = {}) {
    setFilters(next);
    pager.reset();
    clearTimeout(searchTimer.current);
    if (debounce)
      searchTimer.current = setTimeout(() => load({ filters: next, cursor: null }), 300);
    else load({ filters: next, cursor: null });
  }

  const rows = result.ok ? result.data.data : [];
  const nextCursor = result.ok ? result.data.page.nextCursor : null;
  const filtered = filters.search.trim() !== '' || filters.kind !== ALL;
  const activeCount = [filters.kind !== ALL, filters.status !== 'active'].filter(Boolean).length;

  return (
    <DataTable<ContentItemSummary>
      caption={l.caption}
      columns={COLUMNS}
      rows={rows}
      getRowId={(row) => row.id}
      getRowLabel={(row) => row.title}
      status={pending ? 'loading' : result.ok ? 'ready' : 'error'}
      error={
        !result.ok
          ? { requestId: result.error.requestId, onRetry: () => load({ cursor: pager.cursor }) }
          : undefined
      }
      empty={
        filtered
          ? { title: l.noMatchTitle, description: l.noMatchDescription }
          : filters.status === 'archived'
            ? { title: l.emptyArchivedTitle, description: l.emptyArchivedDescription }
            : {
                title: l.emptyTitle,
                description: l.emptyDescription,
                action: canAdd ? (
                  <Link
                    href="/admin/library/new"
                    className="font-medium text-primary underline-offset-4 hover:underline"
                  >
                    {l.add}
                  </Link>
                ) : undefined,
              }
      }
      toolbar={
        <FilterBar
          search={{
            value: filters.search,
            onChange: (search) => changeFilters({ ...filters, search }, { debounce: true }),
            label: l.searchLabel,
            placeholder: l.searchPlaceholder,
          }}
          activeCount={activeCount}
          onClear={() => changeFilters(NO_FILTERS)}
        >
          <FormField label={l.type} className="md:w-40">
            {(field) => (
              <Select
                value={filters.kind}
                onValueChange={(kind) =>
                  changeFilters({ ...filters, kind: kind as Filters['kind'] })
                }
              >
                <SelectTrigger {...field} className="h-9 w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>{l.allTypes}</SelectItem>
                  <SelectItem value="video">{l.types.video}</SelectItem>
                  <SelectItem value="document">{l.types.document}</SelectItem>
                </SelectContent>
              </Select>
            )}
          </FormField>
          <FormField label={l.status} className="md:w-40">
            {(field) => (
              <Select
                value={filters.status}
                onValueChange={(status) =>
                  changeFilters({ ...filters, status: status as CatalogItemStatus })
                }
              >
                <SelectTrigger {...field} className="h-9 w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="active">{l.statuses.active}</SelectItem>
                  <SelectItem value="archived">{l.statuses.archived}</SelectItem>
                </SelectContent>
              </Select>
            )}
          </FormField>
          <FormField label={l.sortBy} className="md:w-40">
            {(field) => (
              <Select
                value={filters.sort}
                onValueChange={(sort) =>
                  changeFilters({ ...filters, sort: sort as Filters['sort'] })
                }
              >
                <SelectTrigger {...field} className="h-9 w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="newest">{l.sortNewest}</SelectItem>
                  <SelectItem value="title">{l.sortTitle}</SelectItem>
                </SelectContent>
              </Select>
            )}
          </FormField>
        </FilterBar>
      }
      footer={
        <Pagination
          pageIndex={pager.pageIndex}
          hasPrevious={pager.hasPrevious}
          hasNext={nextCursor !== null}
          onPrevious={() => {
            const previous = pager.previousCursor;
            pager.goPrevious();
            load({ cursor: previous });
          }}
          onNext={() => {
            if (!nextCursor) return;
            pager.goNext(nextCursor);
            load({ cursor: nextCursor });
          }}
          limit={limit}
          onLimitChange={(next) => {
            setLimit(next);
            pager.reset();
            load({ limit: next, cursor: null });
          }}
          disabled={pending}
        />
      }
    />
  );
}
