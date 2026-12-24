'use client';

import * as React from 'react';
import { History, MoreHorizontal, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { EmptyState } from '@/components/empty-state';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { useDemoNotice } from '@/features/demo-screens/demo-table';
import {
  Field,
  NativeSelect,
  Pager,
  SortHeader,
  ariaSort,
  compare,
  type SortState,
} from './form-bits';
import { MASTER_META, RecordStatusPill, LockedHint } from './shared';
import type { MasterKind, MasterRecord, RecordStatus } from './types';

/*
 * One list screen for every People master-data type (PSD §3, §5): search, status filter, sort, pagination, create,
 * edit, activate/suspend, delete only without dependants, and per-record history. Demo: changes stay on this screen
 * until the page reloads; nothing is saved (D-156 Needs decision).
 */

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
type SortKey = 'name' | 'code' | 'status' | 'usage' | 'modifiedOn';
const PAGE = 5;

export function MasterDataManager({
  kind,
  initial,
}: {
  kind: MasterKind;
  initial: readonly MasterRecord[];
}) {
  const meta = MASTER_META[kind];
  const [rows, setRows] = React.useState<MasterRecord[]>(() => [...initial]);
  const [query, setQuery] = React.useState('');
  const [status, setStatus] = React.useState<'all' | RecordStatus>('all');
  const [sort, setSort] = React.useState<SortState<SortKey>>({ key: 'name', dir: 'asc' });
  const [page, setPage] = React.useState(0);
  const [editing, setEditing] = React.useState<MasterRecord | 'new' | null>(null);
  const [history, setHistory] = React.useState<MasterRecord | null>(null);
  const [blocked, setBlocked] = React.useState<MasterRecord | null>(null);
  const { notice, show } = useDemoNotice();

  const q = query.trim().toLowerCase();
  const filtered = rows
    .filter((r) => status === 'all' || r.status === status)
    .filter((r) => !q || r.name.toLowerCase().includes(q) || r.code.toLowerCase().includes(q))
    .sort((a, b) => compare(a[sort.key], b[sort.key], sort.dir));
  const visible = filtered.slice(page * PAGE, page * PAGE + PAGE);

  function update(id: string, patch: Partial<MasterRecord>, message: string) {
    setRows((all) =>
      all.map((r) => (r.id === id ? { ...r, ...patch, modifiedOn: '2026-12-24' } : r)),
    );
    show(`${message} Demo: shown on this screen only, nothing is saved.`);
  }

  return (
    <section aria-labelledby="master-title" className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 id="master-title" className="text-lg font-semibold">
          {cap(meta.plural)}
        </h2>
        <p className="max-w-3xl text-sm text-muted-foreground">{meta.intro}</p>
      </div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="relative flex-1">
          <label htmlFor="master-search" className="sr-only">
            Search {meta.plural} by name or code
          </label>
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            id="master-search"
            type="search"
            placeholder={`Search ${meta.plural} by name or code`}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(0);
            }}
            className="pl-9"
          />
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex flex-col gap-1">
            <label htmlFor="master-status" className="text-xs font-medium text-muted-foreground">
              Status
            </label>
            <NativeSelect
              id="master-status"
              value={status}
              onChange={(e) => {
                setStatus(e.target.value as typeof status);
                setPage(0);
              }}
              className="w-36"
            >
              <option value="all">All statuses</option>
              <option value="active">Active</option>
              <option value="draft">Draft</option>
              <option value="suspended">Suspended</option>
            </NativeSelect>
          </div>
          <Button onClick={() => setEditing('new')}>
            <Plus aria-hidden="true" />
            Create {meta.singular}
          </Button>
        </div>
      </div>
      {notice}

      {filtered.length === 0 ? (
        <EmptyState
          title={`No ${meta.plural} match`}
          description="Change the search or the status filter."
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border bg-card">
          <Table>
            <TableCaption className="sr-only">
              {cap(meta.plural)}, sorted by {sort.key}. Demo data.
            </TableCaption>
            <TableHeader>
              <TableRow>
                <TableHead aria-sort={ariaSort(sort, 'name')}>
                  <SortHeader label="Name" column="name" sort={sort} onSort={setSort} />
                </TableHead>
                <TableHead aria-sort={ariaSort(sort, 'code')}>
                  <SortHeader label="Code" column="code" sort={sort} onSort={setSort} />
                </TableHead>
                <TableHead className="hidden lg:table-cell">Description</TableHead>
                <TableHead aria-sort={ariaSort(sort, 'status')}>
                  <SortHeader label="Status" column="status" sort={sort} onSort={setSort} />
                </TableHead>
                <TableHead aria-sort={ariaSort(sort, 'usage')} className="text-right">
                  <SortHeader label={`Used by`} column="usage" sort={sort} onSort={setSort} />
                </TableHead>
                <TableHead className="hidden xl:table-cell">Created by</TableHead>
                <TableHead
                  aria-sort={ariaSort(sort, 'modifiedOn')}
                  className="hidden md:table-cell"
                >
                  <SortHeader
                    label="Last modified"
                    column="modifiedOn"
                    sort={sort}
                    onSort={setSort}
                  />
                </TableHead>
                <TableHead>
                  <span className="sr-only">Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {visible.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="font-medium">{r.name}</TableCell>
                  <TableCell className="font-mono text-xs">{r.code}</TableCell>
                  <TableCell className="hidden max-w-xs truncate text-muted-foreground lg:table-cell">
                    {r.description || '—'}
                  </TableCell>
                  <TableCell>
                    <RecordStatusPill status={r.status} />
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {r.usage} <span className="text-xs text-muted-foreground">{meta.usedBy}</span>
                  </TableCell>
                  <TableCell className="hidden text-muted-foreground xl:table-cell">
                    {r.createdBy}
                    <span className="block text-xs">{r.createdOn}</span>
                  </TableCell>
                  <TableCell className="hidden text-muted-foreground md:table-cell">
                    {r.modifiedOn}
                  </TableCell>
                  <TableCell className="text-right">
                    <RowActions
                      record={r}
                      noun={meta.singular}
                      onEdit={() => setEditing(r)}
                      onHistory={() => setHistory(r)}
                      onStatus={(next) =>
                        update(
                          r.id,
                          { status: next },
                          next === 'active'
                            ? `${r.name} is active and can be selected for new people.`
                            : `${r.name} is suspended. People who already have it keep it; it is no longer offered for new assignments.`,
                        )
                      }
                      onDelete={() => {
                        if (r.usage > 0) {
                          setBlocked(r);
                          return;
                        }
                        setRows((all) => all.filter((x) => x.id !== r.id));
                        show(
                          `${r.name} deleted. Demo: shown on this screen only, nothing is saved.`,
                        );
                      }}
                    />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      <Pager
        page={page}
        pageSize={PAGE}
        total={filtered.length}
        onPage={setPage}
        noun={meta.plural}
      />

      {editing ? (
        <RecordDialog
          kind={kind}
          record={editing === 'new' ? null : editing}
          existing={rows}
          onClose={() => setEditing(null)}
          onSave={(saved) => {
            if (editing === 'new') {
              setRows((all) => [
                ...all,
                {
                  ...saved,
                  id: `new-${all.length + 1}`,
                  usage: 0,
                  createdBy: 'You (Demo)',
                  createdOn: '2026-12-24',
                  modifiedOn: '2026-12-24',
                },
              ]);
              show(
                `${cap(meta.singular)} created successfully as ${saved.status === 'draft' ? 'Draft' : 'Active'}. Demo: shown on this screen only, nothing is saved.`,
              );
            } else {
              update(editing.id, saved, `${cap(meta.singular)} details updated successfully.`);
            }
            setEditing(null);
          }}
        />
      ) : null}

      <Dialog open={blocked !== null} onOpenChange={(o) => !o && setBlocked(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{blocked?.name} cannot be deleted</DialogTitle>
            <DialogDescription>
              This record cannot be deleted because it is associated with existing {meta.usedBy} or
              historical records. Please suspend or archive the record instead.
            </DialogDescription>
          </DialogHeader>
          <ul className="list-disc pl-5 text-sm">
            <li>
              {blocked?.usage} {meta.usedBy} use it today
            </li>
            <li>Past learning records and reports keep showing the original value</li>
          </ul>
          <DialogFooter>
            <Button variant="outline" onClick={() => setBlocked(null)}>
              Keep it
            </Button>
            {blocked && blocked.status !== 'suspended' ? (
              <Button
                variant="destructive"
                onClick={() => {
                  update(
                    blocked.id,
                    { status: 'suspended' },
                    `${blocked.name} is suspended instead of deleted.`,
                  );
                  setBlocked(null);
                }}
              >
                Suspend instead
              </Button>
            ) : null}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Sheet open={history !== null} onOpenChange={(o) => !o && setHistory(null)}>
        <SheetContent className="w-full sm:max-w-md">
          <SheetHeader>
            <SheetTitle>History: {history?.name}</SheetTitle>
            <SheetDescription>
              Every change is kept and cannot be edited. Sample entries.
            </SheetDescription>
          </SheetHeader>
          {history ? (
            <ol className="flex flex-col gap-3 overflow-y-auto px-4 pb-6">
              {[
                {
                  what: `Status changed to ${history.status === 'draft' ? 'Draft' : history.status === 'active' ? 'Active' : 'Suspended'}`,
                  who: 'Priya Raman (Demo)',
                  when: `${history.modifiedOn} 10:14`,
                  from: 'Admin portal · 10.20.x.x',
                },
                {
                  what: 'Description updated',
                  who: 'Priya Raman (Demo)',
                  when: `${history.createdOn} 16:02`,
                  from: 'Admin portal · 10.20.x.x',
                },
                {
                  what: `Created with code ${history.code}`,
                  who: history.createdBy,
                  when: `${history.createdOn} 09:30`,
                  from: history.createdBy.startsWith('HRIS') ? 'HRIS' : 'Admin portal',
                },
              ].map((e) => (
                <li key={e.what} className="flex flex-col gap-0.5 rounded-lg border p-3 text-sm">
                  <span className="font-medium">{e.what}</span>
                  <span className="text-muted-foreground">
                    {e.who} · {e.when}
                  </span>
                  <span className="text-xs text-muted-foreground">Source: {e.from}</span>
                </li>
              ))}
            </ol>
          ) : null}
        </SheetContent>
      </Sheet>
    </section>
  );
}

function RowActions({
  record,
  noun,
  onEdit,
  onHistory,
  onStatus,
  onDelete,
}: {
  record: MasterRecord;
  noun: string;
  onEdit: () => void;
  onHistory: () => void;
  onStatus: (next: RecordStatus) => void;
  onDelete: () => void;
}) {
  const [confirm, setConfirm] = React.useState<'suspend' | 'delete' | null>(null);
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" aria-label={`Actions for ${record.name}`}>
            <MoreHorizontal aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={onEdit}>
            <Pencil aria-hidden="true" />
            Edit
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={onHistory}>
            <History aria-hidden="true" />
            View history
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          {record.status === 'active' ? (
            <DropdownMenuItem onSelect={() => setConfirm('suspend')}>Suspend</DropdownMenuItem>
          ) : (
            <DropdownMenuItem onSelect={() => onStatus('active')}>Activate</DropdownMenuItem>
          )}
          <DropdownMenuItem
            onSelect={() => (record.usage > 0 ? onDelete() : setConfirm('delete'))}
            className="text-danger focus:text-danger"
          >
            <Trash2 aria-hidden="true" />
            Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {confirm ? (
        <ControlledConfirm
          title={
            confirm === 'suspend' ? `Suspend ${record.name}?` : `Delete ${record.name} permanently?`
          }
          impact={
            confirm === 'suspend'
              ? `People and records that already use this ${noun} keep it. It will no longer be offered for new assignments. You can activate it again later.`
              : `Nothing uses this ${noun}, so it can be deleted. Its history entry is kept.`
          }
          confirmLabel={confirm === 'suspend' ? 'Suspend' : 'Delete'}
          onCancel={() => setConfirm(null)}
          onConfirm={() => {
            if (confirm === 'suspend') onStatus('suspended');
            else onDelete();
            setConfirm(null);
          }}
        />
      ) : null}
    </>
  );
}

/** ConfirmDialog opened from a menu item: mounts open, so focus moves into it and returns to the page. */
export function ControlledConfirm({
  title,
  impact,
  confirmLabel,
  onCancel,
  onConfirm,
  destructive = true,
}: {
  title: string;
  impact: React.ReactNode;
  confirmLabel: string;
  onCancel: () => void;
  onConfirm: () => void;
  destructive?: boolean;
}) {
  return (
    <Dialog open onOpenChange={(o) => !o && onCancel()}>
      <DialogContent role="alertdialog">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription asChild>
            <div>{impact}</div>
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={onCancel}>
            Cancel
          </Button>
          <Button variant={destructive ? 'destructive' : 'default'} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function RecordDialog({
  kind,
  record,
  existing,
  onClose,
  onSave,
}: {
  kind: MasterKind;
  record: MasterRecord | null;
  existing: readonly MasterRecord[];
  onClose: () => void;
  onSave: (r: Pick<MasterRecord, 'name' | 'code' | 'description' | 'status'>) => void;
}) {
  const meta = MASTER_META[kind];
  const [name, setName] = React.useState(record?.name ?? '');
  const [code, setCode] = React.useState(record?.code ?? '');
  const [description, setDescription] = React.useState(record?.description ?? '');
  const [status, setStatus] = React.useState<RecordStatus>(record?.status ?? 'draft');
  const [errors, setErrors] = React.useState<{ name?: string; code?: string }>({});
  const codeLocked = record !== null && record.status !== 'draft';
  const nameRef = React.useRef<HTMLInputElement>(null);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const next: typeof errors = {};
    if (!name.trim()) next.name = `Enter the ${meta.singular} name.`;
    if (!code.trim()) next.code = 'Enter a code.';
    else if (!/^[A-Z0-9][A-Z0-9-]{0,19}$/.test(code))
      next.code = 'Use 1–20 capital letters, digits or hyphens, starting with a letter or digit.';
    else if (existing.some((r) => r.code === code && r.id !== record?.id))
      next.code = `${code} is already used by another ${meta.singular}. Codes must be unique.`;
    setErrors(next);
    if (next.name) nameRef.current?.focus();
    else if (next.code) document.getElementById('record-code')?.focus();
    if (Object.keys(next).length === 0)
      onSave({ name: name.trim(), code, description: description.trim(), status });
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{record ? `Edit ${record.name}` : `Create ${meta.singular}`}</DialogTitle>
          <DialogDescription>
            Fields marked * are required. New records start as Draft until you activate them.
          </DialogDescription>
        </DialogHeader>
        <form id="record-form" onSubmit={submit} noValidate className="flex flex-col gap-4">
          <Field id="record-name" label="Name" required error={errors.name}>
            {(a11y) => (
              <Input
                ref={nameRef}
                {...a11y}
                value={name}
                maxLength={100}
                onChange={(e) => setName(e.target.value)}
              />
            )}
          </Field>
          <Field
            id="record-code"
            label="Code"
            required
            error={errors.code}
            hint={
              codeLocked ? (
                <LockedHint>Locked after activation. Ask support for a correction.</LockedHint>
              ) : (
                `Unique in your organisation, for example ${meta.codeExample}.`
              )
            }
          >
            {(a11y) => (
              <Input
                {...a11y}
                value={code}
                readOnly={codeLocked}
                maxLength={20}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                className="font-mono"
              />
            )}
          </Field>
          <Field id="record-description" label="Description">
            {(a11y) => (
              <Textarea
                {...a11y}
                value={description}
                maxLength={500}
                rows={3}
                onChange={(e) => setDescription(e.target.value)}
              />
            )}
          </Field>
          <Field id="record-status" label="Status" required>
            {(a11y) => (
              <NativeSelect
                {...a11y}
                value={status}
                onChange={(e) => setStatus(e.target.value as RecordStatus)}
              >
                <option value="draft">Draft</option>
                <option value="active">Active</option>
                {record ? <option value="suspended">Suspended</option> : null}
              </NativeSelect>
            )}
          </Field>
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="record-form">
            {record ? 'Save changes' : `Create ${meta.singular}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
