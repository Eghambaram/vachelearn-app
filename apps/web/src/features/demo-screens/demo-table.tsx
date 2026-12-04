'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowDown, ArrowUp, ArrowUpDown, Info } from 'lucide-react';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { EmptyState } from '@/components/empty-state';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { getMessages } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { cellSortValue, DemoCell } from './demo-cell';
import { DemoFormDialog } from './demo-form-dialog';
import type { DemoAction, DemoRow, DemoTableSpec } from './types';

// English only for now (D-028); becomes per-request when a second language is added.
const t = getMessages();
const d = t.demoScreens;

/**
 * A list on a demo screen (D-150). Search, filters, sort and paging run in the page over the sample rows; the real
 * slice moves them to the API (which also applies tenant and branch scope), keeping this layout.
 */
export function DemoTable({ spec }: { spec: DemoTableSpec }) {
  const [query, setQuery] = React.useState('');
  const [filters, setFilters] = React.useState<Record<string, string>>({});
  const [sort, setSort] = React.useState<{ id: string; dir: 'asc' | 'desc' } | null>(null);
  const [page, setPage] = React.useState(0);
  const { notice, show } = useDemoNotice();
  const pageSize = spec.pageSize ?? 10;
  const searchId = React.useId();

  const q = query.trim().toLowerCase();
  const filtered = spec.rows.filter((row) => {
    if (q && !(row.search ?? row.label).toLowerCase().includes(q)) return false;
    return (spec.filters ?? []).every((f) => {
      const want = filters[f.id];
      return !want || want === f.options[0]?.value || row.filterValues?.[f.id] === want;
    });
  });
  const sorted = sort
    ? [...filtered].sort((a, b) => {
        const x = cellSortValue(a.cells[sort.id] ?? null);
        const y = cellSortValue(b.cells[sort.id] ?? null);
        const c =
          typeof x === 'number' && typeof y === 'number'
            ? x - y
            : String(x).localeCompare(String(y));
        return sort.dir === 'asc' ? c : -c;
      })
    : filtered;
  const pages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const current = Math.min(page, pages - 1);
  const shown = sorted.slice(current * pageSize, current * pageSize + pageSize);
  const activeFilters = Object.entries(filters).filter(
    ([id, v]) => v && v !== spec.filters?.find((f) => f.id === id)?.options[0]?.value,
  ).length;
  const hasActions = spec.rows.some((r) => r.actions?.length);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-3 md:flex-row md:flex-wrap md:items-end">
        <div className="flex flex-col gap-1.5 md:w-72">
          <label htmlFor={searchId} className="text-sm font-medium">
            {spec.searchLabel ?? d.search}
          </label>
          <Input
            id={searchId}
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(0);
            }}
          />
        </div>
        {(spec.filters ?? []).map((f) => (
          <FilterSelect
            key={f.id}
            label={f.label}
            options={f.options}
            value={filters[f.id] ?? f.options[0]?.value ?? ''}
            onChange={(v) => {
              setFilters((s) => ({ ...s, [f.id]: v }));
              setPage(0);
            }}
          />
        ))}
        {activeFilters > 0 || q ? (
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              setQuery('');
              setFilters({});
              setPage(0);
            }}
          >
            {d.clearFilters}
          </Button>
        ) : null}
      </div>
      <p className="text-sm text-muted-foreground" aria-live="polite">
        {d.resultCount(filtered.length, spec.rows.length)}
      </p>
      {notice}
      {shown.length === 0 ? (
        <EmptyState
          headingLevel="h3"
          title={spec.empty.title}
          description={spec.empty.description}
        />
      ) : (
        <Table containerLabel={spec.caption}>
          <TableCaption className="sr-only">{spec.caption}</TableCaption>
          <TableHeader>
            <TableRow>
              {spec.columns.map((col) => {
                const dir = sort?.id === col.id ? sort.dir : null;
                return (
                  <TableHead
                    key={col.id}
                    aria-sort={
                      col.sortable
                        ? dir === 'asc'
                          ? 'ascending'
                          : dir === 'desc'
                            ? 'descending'
                            : 'none'
                        : undefined
                    }
                    className={col.align === 'end' ? 'text-right' : undefined}
                  >
                    {col.sortable ? (
                      <button
                        type="button"
                        onClick={() =>
                          setSort(
                            dir === 'asc'
                              ? { id: col.id, dir: 'desc' }
                              : dir === 'desc'
                                ? null
                                : { id: col.id, dir: 'asc' },
                          )
                        }
                        className="inline-flex min-h-6 items-center gap-1 rounded-sm font-medium hover:text-foreground"
                      >
                        {col.header}
                        {dir === 'asc' ? (
                          <ArrowUp aria-hidden="true" className="size-3.5" />
                        ) : dir === 'desc' ? (
                          <ArrowDown aria-hidden="true" className="size-3.5" />
                        ) : (
                          <ArrowUpDown aria-hidden="true" className="size-3.5 opacity-60" />
                        )}
                        <span className="sr-only">{` ${d.sortBy(col.header)}`}</span>
                      </button>
                    ) : (
                      col.header
                    )}
                  </TableHead>
                );
              })}
              {hasActions ? <TableHead>{d.actionsHeader}</TableHead> : null}
            </TableRow>
          </TableHeader>
          <TableBody>
            {shown.map((row) => (
              <TableRow key={row.id}>
                {spec.columns.map((col, i) => (
                  <TableCell
                    key={col.id}
                    className={cn(
                      col.align === 'end' && 'text-right',
                      i === 0 && 'font-medium',
                      'align-top',
                    )}
                  >
                    <DemoCell value={row.cells[col.id] ?? null} />
                  </TableCell>
                ))}
                {hasActions ? (
                  <TableCell className="align-top">
                    <RowActions row={row} onDone={show} />
                  </TableCell>
                ) : null}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      {pages > 1 ? (
        <nav aria-label={spec.caption} className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={current === 0}
            onClick={() => setPage(current - 1)}
          >
            {d.previous}
          </Button>
          <span className="text-sm text-muted-foreground">{d.pageOf(current + 1, pages)}</span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={current >= pages - 1}
            onClick={() => setPage(current + 1)}
          >
            {d.next}
          </Button>
        </nav>
      ) : null}
    </div>
  );
}

function FilterSelect({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { value: string; label: string }[];
  value: string;
  onChange: (value: string) => void;
}) {
  const id = React.useId();
  return (
    <div className="flex flex-col gap-1.5 md:w-52">
      <label id={`${id}-label`} className="text-sm font-medium">
        {label}
      </label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger aria-labelledby={`${id}-label`} className="w-full">
          {/* Label given directly so the trigger is never blank before the items mount (3.7b L4). */}
          <SelectValue>{options.find((o) => o.value === value)?.label}</SelectValue>
        </SelectTrigger>
        <SelectContent>
          {options.map((o) => (
            <SelectItem key={o.value} value={o.value}>
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

/** A row's actions, written out (no hidden menu): each names its row for assistive technology. */
function RowActions({ row, onDone }: { row: DemoRow; onDone: (message: string) => void }) {
  return (
    <div className="flex gap-1.5 whitespace-nowrap">
      {(row.actions ?? []).map((action) => (
        <ActionButton key={action.label} action={action} rowLabel={row.label} onDone={onDone} />
      ))}
    </div>
  );
}

export function ActionButton({
  action,
  rowLabel,
  onDone,
  size = 'sm',
}: {
  action: DemoAction;
  rowLabel?: string;
  onDone: (message: string) => void;
  size?: 'sm' | 'default';
}) {
  const named = (
    <>
      {action.label}
      {rowLabel ? (
        <>
          {' '}
          <span className="sr-only">{rowLabel}</span>
        </>
      ) : null}
    </>
  );
  if (action.kind === 'link') {
    return (
      <Button asChild variant="outline" size={size}>
        <Link href={action.href}>{named}</Link>
      </Button>
    );
  }
  if (action.kind === 'form') {
    return (
      <DemoFormDialog
        form={action.form}
        onDone={onDone}
        trigger={
          <Button type="button" variant="outline" size={size}>
            {named}
          </Button>
        }
      />
    );
  }
  return (
    <ConfirmDialog
      trigger={
        <Button type="button" variant={action.destructive ? 'destructive' : 'outline'} size={size}>
          {named}
        </Button>
      }
      title={action.title}
      impact={`${action.impact} ${d.note}`}
      confirmLabel={action.confirm}
      destructive={action.destructive}
      onConfirm={() => onDone(d.notSaved(action.label))}
    />
  );
}

/** The "not saved" message after a demo action: in a status region, so it is announced. */
export function useDemoNotice() {
  const [message, setMessage] = React.useState<string | null>(null);
  const notice = (
    <div role="status" className="empty:hidden">
      {message ? (
        <p className="flex items-start gap-2 rounded-lg border border-info/40 bg-info-subtle px-3 py-2 text-sm text-info">
          <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          {message}
        </p>
      ) : null}
    </div>
  );
  return { notice, show: setMessage };
}
