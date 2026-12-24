'use client';

import * as React from 'react';
import {
  ChevronDown,
  ChevronRight,
  Download,
  ListTree,
  Network,
  Pencil,
  Plus,
  Search,
  Table2,
  Trash2,
  Users,
} from 'lucide-react';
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
import { Input } from '@/components/ui/input';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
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
import { cn } from '@/lib/utils';
import { useDemoNotice } from '@/features/demo-screens/demo-table';
import { Field, NativeSelect } from './form-bits';
import { ControlledConfirm } from './master-data-manager';
import { LockedHint, RecordStatusPill, downloadCsv, nameOf } from './shared';
import type { CustomFieldDef, MasterRecord, Organization, RecordStatus } from './types';

/*
 * Organizations (PSD §4): a parent-child hierarchy under one business branch, shown as a tree or a table, with five
 * configurable attributes. The parent picker refuses the organization itself, its descendants and other branches
 * (no cycles, PSD §4.8). Demo: changes stay on this screen only (D-156 Needs decision).
 */

export function descendantsOf(orgs: readonly Organization[], id: string): Set<string> {
  const out = new Set<string>();
  const walk = (parent: string) =>
    orgs
      .filter((o) => o.parentId === parent)
      .forEach((o) => {
        out.add(o.id);
        walk(o.id);
      });
  walk(id);
  return out;
}

/** "Sample Industries › Pune Plant › Assembly" */
export function orgPath(orgs: readonly Organization[], id: string): string {
  const parts: string[] = [];
  let cur = orgs.find((o) => o.id === id);
  while (cur) {
    parts.unshift(cur.name);
    cur = cur.parentId ? orgs.find((o) => o.id === cur!.parentId) : undefined;
  }
  return parts.join(' › ');
}

/** Options in tree order with depth, for indented pickers. */
export function orgOptions(orgs: readonly Organization[]) {
  const out: { org: Organization; depth: number }[] = [];
  const walk = (parent: string | null, depth: number) =>
    orgs
      .filter((o) => o.parentId === parent)
      .sort((a, b) => a.name.localeCompare(b.name))
      .forEach((o) => {
        out.push({ org: o, depth });
        walk(o.id, depth + 1);
      });
  walk(null, 0);
  return out;
}

export function OrganizationManager({
  initial,
  branches,
  fields,
}: {
  initial: readonly Organization[];
  branches: readonly MasterRecord[];
  fields: readonly CustomFieldDef[];
}) {
  const [orgs, setOrgs] = React.useState<Organization[]>(() => [...initial]);
  const [view, setView] = React.useState<'tree' | 'table'>('tree');
  const [query, setQuery] = React.useState('');
  const [branch, setBranch] = React.useState('all');
  const [status, setStatus] = React.useState<'all' | RecordStatus>('all');
  const [editing, setEditing] = React.useState<Organization | 'new' | null>(null);
  const [deleting, setDeleting] = React.useState<Organization | null>(null);
  const { notice, show } = useDemoNotice();

  const q = query.trim().toLowerCase();
  const matches = (o: Organization) =>
    (branch === 'all' || o.branchId === branch) &&
    (status === 'all' || o.status === status) &&
    (!q ||
      o.name.toLowerCase().includes(q) ||
      o.code.toLowerCase().includes(q) ||
      o.costCenter.toLowerCase().includes(q));
  const filtered = orgs.filter(matches);
  const filtering = q !== '' || branch !== 'all' || status !== 'all';

  function exportCsv() {
    downloadCsv('organizations-demo.csv', [
      ['Name', 'Code', 'Branch', 'Parent', 'Cost center', 'Status', 'People'],
      ...filtered.map((o) => [
        o.name,
        o.code,
        nameOf(branches, o.branchId),
        o.parentId ? (orgs.find((p) => p.id === o.parentId)?.name ?? '') : '',
        o.costCenter,
        o.status,
        String(o.people),
      ]),
    ]);
    show(
      `Exported ${filtered.length} organizations with the current filters (sample data). The real export is recorded in the audit log.`,
    );
  }

  return (
    <section aria-labelledby="org-title" className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 id="org-title" className="text-lg font-semibold">
          Organizations
        </h2>
        <p className="max-w-3xl text-sm text-muted-foreground">
          Your company structure: plants, divisions, partner companies. Each belongs to one business
          branch and can sit under a parent organization.
        </p>
      </div>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-end">
        <div className="relative flex-1">
          <label htmlFor="org-search" className="sr-only">
            Search organizations by name, code or cost center
          </label>
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            id="org-search"
            type="search"
            placeholder="Search by name, code or cost center"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="pl-9"
          />
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex flex-col gap-1">
            <label htmlFor="org-branch" className="text-xs font-medium text-muted-foreground">
              Business branch
            </label>
            <NativeSelect
              id="org-branch"
              value={branch}
              onChange={(e) => setBranch(e.target.value)}
              className="w-40"
            >
              <option value="all">All branches</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </NativeSelect>
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="org-status" className="text-xs font-medium text-muted-foreground">
              Status
            </label>
            <NativeSelect
              id="org-status"
              value={status}
              onChange={(e) => setStatus(e.target.value as typeof status)}
              className="w-36"
            >
              <option value="all">All statuses</option>
              <option value="active">Active</option>
              <option value="draft">Draft</option>
              <option value="suspended">Suspended</option>
            </NativeSelect>
          </div>
          <div role="group" aria-label="View" className="flex rounded-md border p-0.5">
            {(
              [
                ['tree', 'Tree', ListTree],
                ['table', 'Table', Table2],
              ] as const
            ).map(([v, label, Icon]) => (
              <Button
                key={v}
                size="sm"
                variant={view === v ? 'secondary' : 'ghost'}
                aria-pressed={view === v}
                onClick={() => setView(v)}
              >
                <Icon aria-hidden="true" />
                {label}
              </Button>
            ))}
          </div>
          <Button variant="outline" onClick={exportCsv}>
            <Download aria-hidden="true" />
            Export
          </Button>
          <Button onClick={() => setEditing('new')}>
            <Plus aria-hidden="true" />
            Create organization
          </Button>
        </div>
      </div>
      {notice}

      {filtered.length === 0 ? (
        <EmptyState
          title="No organizations match"
          description="Change the search or the filters."
        />
      ) : view === 'tree' && !filtering ? (
        <OrgTree orgs={orgs} branches={branches} onEdit={setEditing} onDelete={setDeleting} />
      ) : (
        <div className="flex flex-col gap-2">
          {view === 'tree' && filtering ? (
            <p className="text-sm text-muted-foreground">
              Filters show matching organizations as a list. Clear them to see the tree.
            </p>
          ) : null}
          <div className="overflow-x-auto rounded-xl border bg-card">
            <Table>
              <TableCaption className="sr-only">Organizations. Demo data.</TableCaption>
              <TableHeader>
                <TableRow>
                  <TableHead>Organization</TableHead>
                  <TableHead>Code</TableHead>
                  <TableHead>Branch</TableHead>
                  <TableHead className="hidden md:table-cell">Parent</TableHead>
                  <TableHead className="hidden lg:table-cell">Cost center</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="hidden xl:table-cell">Last modified</TableHead>
                  <TableHead>
                    <span className="sr-only">Actions</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((o) => (
                  <TableRow key={o.id}>
                    <TableCell className="font-medium">{o.name}</TableCell>
                    <TableCell className="font-mono text-xs">{o.code}</TableCell>
                    <TableCell>{nameOf(branches, o.branchId)}</TableCell>
                    <TableCell className="hidden text-muted-foreground md:table-cell">
                      {o.parentId ? orgs.find((p) => p.id === o.parentId)?.name : '—'}
                    </TableCell>
                    <TableCell className="hidden font-mono text-xs lg:table-cell">
                      {o.costCenter || '—'}
                    </TableCell>
                    <TableCell>
                      <RecordStatusPill status={o.status} />
                    </TableCell>
                    <TableCell className="hidden text-muted-foreground xl:table-cell">
                      {o.modifiedOn}
                    </TableCell>
                    <TableCell className="text-right whitespace-nowrap">
                      <OrgButtons org={o} onEdit={setEditing} onDelete={setDeleting} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </div>
      )}

      {editing ? (
        <OrgSheet
          org={editing === 'new' ? null : editing}
          orgs={orgs}
          branches={branches}
          fields={fields}
          onClose={() => setEditing(null)}
          onSave={(saved) => {
            if (editing === 'new') {
              setOrgs((all) => [
                ...all,
                {
                  ...saved,
                  id: `org-new-${all.length + 1}`,
                  people: 0,
                  createdOn: '2026-12-24',
                  modifiedOn: '2026-12-24',
                },
              ]);
              show(
                `Organization created successfully as ${saved.status === 'active' ? 'Active' : 'Draft'}. Demo: shown on this screen only, nothing is saved.`,
              );
            } else {
              setOrgs((all) =>
                all.map((o) =>
                  o.id === editing.id ? { ...o, ...saved, modifiedOn: '2026-12-24' } : o,
                ),
              );
              show('Organization details updated successfully. Demo: shown on this screen only.');
            }
            setEditing(null);
          }}
        />
      ) : null}

      {deleting ? (
        <DeleteOrg
          org={deleting}
          childCount={orgs.filter((o) => o.parentId === deleting.id).length}
          onClose={() => setDeleting(null)}
          onSuspend={() => {
            setOrgs((all) =>
              all.map((o) => (o.id === deleting.id ? { ...o, status: 'suspended' } : o)),
            );
            show(
              `${deleting.name} is suspended. It is no longer offered for new people; existing people and history stay.`,
            );
            setDeleting(null);
          }}
          onDelete={() => {
            setOrgs((all) => all.filter((o) => o.id !== deleting.id));
            show(`${deleting.name} deleted. Demo: shown on this screen only, nothing is saved.`);
            setDeleting(null);
          }}
        />
      ) : null}
    </section>
  );
}

function OrgButtons({
  org,
  onEdit,
  onDelete,
}: {
  org: Organization;
  onEdit: (o: Organization) => void;
  onDelete: (o: Organization) => void;
}) {
  return (
    <>
      <Button
        variant="ghost"
        size="icon"
        onClick={() => onEdit(org)}
        aria-label={`Edit ${org.name}`}
      >
        <Pencil aria-hidden="true" />
      </Button>
      <Button
        variant="ghost"
        size="icon"
        onClick={() => onDelete(org)}
        aria-label={`Delete ${org.name}`}
      >
        <Trash2 aria-hidden="true" />
      </Button>
    </>
  );
}

function OrgTree({
  orgs,
  branches,
  onEdit,
  onDelete,
}: {
  orgs: readonly Organization[];
  branches: readonly MasterRecord[];
  onEdit: (o: Organization) => void;
  onDelete: (o: Organization) => void;
}) {
  const [closed, setClosed] = React.useState<Set<string>>(new Set());
  const total = (id: string): number =>
    (orgs.find((o) => o.id === id)?.people ?? 0) +
    [...descendantsOf(orgs, id)].reduce(
      (s, d) => s + (orgs.find((o) => o.id === d)?.people ?? 0),
      0,
    );

  const renderLevel = (parent: string | null, depth: number): React.ReactNode => {
    const level = orgs
      .filter((o) => o.parentId === parent)
      .sort((a, b) => a.name.localeCompare(b.name));
    if (level.length === 0) return null;
    return (
      <ul aria-label={depth === 0 ? 'Organization hierarchy' : undefined} className="flex flex-col">
        {level.map((o) => {
          const kids = orgs.some((c) => c.parentId === o.id);
          const open = !closed.has(o.id);
          return (
            <li key={o.id} className="flex flex-col">
              <div
                className="flex items-center gap-2 border-b py-2 pr-2 hover:bg-muted/40"
                style={{ paddingLeft: `${depth * 1.5 + 0.5}rem` }}
              >
                {kids ? (
                  <button
                    type="button"
                    onClick={() =>
                      setClosed((s) => {
                        const n = new Set(s);
                        if (n.has(o.id)) n.delete(o.id);
                        else n.add(o.id);
                        return n;
                      })
                    }
                    className="flex size-6 items-center justify-center rounded hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                    aria-expanded={open}
                    aria-label={`Show organizations under ${o.name}`}
                  >
                    {open ? (
                      <ChevronDown aria-hidden="true" className="size-4" />
                    ) : (
                      <ChevronRight aria-hidden="true" className="size-4" />
                    )}
                  </button>
                ) : (
                  <span className="size-6" aria-hidden="true" />
                )}
                <Network aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
                <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="font-medium">{o.name}</span>
                  <span className="font-mono text-xs text-muted-foreground">{o.code}</span>
                  {depth === 0 ? (
                    <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">
                      {nameOf(branches, o.branchId)}
                    </span>
                  ) : null}
                  <RecordStatusPill status={o.status} />
                </div>
                <span className="hidden items-center gap-1 text-xs text-muted-foreground sm:flex">
                  <Users aria-hidden="true" className="size-3.5" />
                  {total(o.id)}
                  <span className="sr-only">people</span>
                </span>
                <span className="hidden font-mono text-xs text-muted-foreground md:inline">
                  {o.costCenter}
                </span>
                <OrgButtons org={o} onEdit={onEdit} onDelete={onDelete} />
              </div>
              {kids && open ? renderLevel(o.id, depth + 1) : null}
            </li>
          );
        })}
      </ul>
    );
  };

  return <div className="overflow-x-auto rounded-xl border bg-card">{renderLevel(null, 0)}</div>;
}

function DeleteOrg({
  org,
  childCount,
  onClose,
  onSuspend,
  onDelete,
}: {
  org: Organization;
  childCount: number;
  onClose: () => void;
  onSuspend: () => void;
  onDelete: () => void;
}) {
  if (org.people === 0 && childCount === 0) {
    return (
      <ControlledConfirm
        title={`Delete ${org.name} permanently?`}
        impact="No people or child organizations use it. Its history entry is kept."
        confirmLabel="Delete"
        onCancel={onClose}
        onConfirm={onDelete}
      />
    );
  }
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{org.name} cannot be deleted</DialogTitle>
          <DialogDescription>
            This record cannot be deleted because it is associated with existing users or historical
            records. Please suspend or archive the record instead.
          </DialogDescription>
        </DialogHeader>
        <dl className="grid grid-cols-2 gap-2 rounded-lg bg-muted p-3 text-sm">
          <dt className="text-muted-foreground">People in it</dt>
          <dd className="font-semibold tabular-nums">{org.people}</dd>
          <dt className="text-muted-foreground">Child organizations</dt>
          <dd className="font-semibold tabular-nums">{childCount}</dd>
        </dl>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Keep it
          </Button>
          {org.status !== 'suspended' ? (
            <Button variant="destructive" onClick={onSuspend}>
              Suspend instead
            </Button>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

type OrgDraft = Omit<Organization, 'id' | 'people' | 'createdOn' | 'modifiedOn'>;

function OrgSheet({
  org,
  orgs,
  branches,
  fields,
  onClose,
  onSave,
}: {
  org: Organization | null;
  orgs: readonly Organization[];
  branches: readonly MasterRecord[];
  fields: readonly CustomFieldDef[];
  onClose: () => void;
  onSave: (o: OrgDraft) => void;
}) {
  const [d, setD] = React.useState<OrgDraft>(() =>
    org
      ? { ...org }
      : {
          name: '',
          code: '',
          branchId: branches.find((b) => b.status === 'active')?.id ?? '',
          parentId: null,
          costCenter: '',
          description: '',
          status: 'draft',
          attributes: {},
        },
  );
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const codeLocked = org !== null && org.status !== 'draft';
  const blocked = org ? descendantsOf(orgs, org.id) : new Set<string>();
  const parents = orgOptions(orgs).filter(
    ({ org: o }) =>
      o.id !== org?.id &&
      !blocked.has(o.id) &&
      o.branchId === d.branchId &&
      o.status !== 'suspended',
  );
  const set = (patch: Partial<OrgDraft>) => setD((x) => ({ ...x, ...patch }));

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const next: Record<string, string> = {};
    if (!d.name.trim()) next.name = 'Enter the organization name.';
    if (!d.code.trim()) next.code = 'Enter a code.';
    else if (orgs.some((o) => o.code === d.code && o.id !== org?.id))
      next.code = `${d.code} is already used by another organization. Codes must be unique.`;
    if (!d.branchId) next.branch = 'Choose a business branch.';
    fields.forEach((f) => {
      const v = d.attributes[f.key] ?? '';
      if (f.mandatory && !v.trim()) next[f.key] = `Enter ${f.label.toLowerCase()}.`;
      if (f.type === 'number' && v && !/^-?\d+(\.\d+)?$/.test(v)) next[f.key] = 'Enter a number.';
    });
    setErrors(next);
    const first = Object.keys(next)[0];
    if (first) document.getElementById(`org-${first}`)?.focus();
    else onSave({ ...d, name: d.name.trim() });
  }

  return (
    <Sheet open onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
        <SheetHeader>
          <SheetTitle>{org ? `Edit ${org.name}` : 'Create organization'}</SheetTitle>
          <SheetDescription>Fields marked * are required.</SheetDescription>
        </SheetHeader>
        <form id="org-form" onSubmit={submit} noValidate className="flex flex-col gap-6 px-4">
          <fieldset className="flex flex-col gap-4">
            <legend className="mb-2 text-sm font-semibold">General information</legend>
            <Field id="org-name" label="Organization name" required error={errors.name}>
              {(a) => (
                <Input
                  {...a}
                  value={d.name}
                  maxLength={120}
                  onChange={(e) => set({ name: e.target.value })}
                />
              )}
            </Field>
            <Field
              id="org-code"
              label="Organization code"
              required
              error={errors.code}
              hint={
                codeLocked ? (
                  <LockedHint>Locked after activation. Ask support for a correction.</LockedHint>
                ) : (
                  'Unique in your organisation, for example SI-PUN-ASM.'
                )
              }
            >
              {(a) => (
                <Input
                  {...a}
                  value={d.code}
                  readOnly={codeLocked}
                  maxLength={30}
                  className="font-mono"
                  onChange={(e) => set({ code: e.target.value.toUpperCase() })}
                />
              )}
            </Field>
            <Field
              id="org-branch"
              label="Business branch"
              required
              error={errors.branch}
              hint="Suspended branches cannot be chosen."
            >
              {(a) => (
                <NativeSelect
                  {...a}
                  value={d.branchId}
                  disabled={org !== null && org.people > 0}
                  onChange={(e) => set({ branchId: e.target.value, parentId: null })}
                >
                  {branches
                    .filter((b) => b.status === 'active' || b.id === d.branchId)
                    .map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                </NativeSelect>
              )}
            </Field>
            <Field
              id="org-parent"
              label="Parent organization"
              hint="Only organizations in the same business branch. An organization cannot sit under itself or its own children."
            >
              {(a) => (
                <NativeSelect
                  {...a}
                  value={d.parentId ?? ''}
                  onChange={(e) => set({ parentId: e.target.value || null })}
                >
                  <option value="">None (top level)</option>
                  {parents.map(({ org: o, depth }) => (
                    <option key={o.id} value={o.id}>
                      {'  '.repeat(depth)}
                      {depth ? '└ ' : ''}
                      {o.name} ({o.code})
                    </option>
                  ))}
                </NativeSelect>
              )}
            </Field>
            <Field id="org-cost" label="Cost center">
              {(a) => (
                <Input
                  {...a}
                  value={d.costCenter}
                  maxLength={30}
                  className="font-mono"
                  onChange={(e) => set({ costCenter: e.target.value })}
                />
              )}
            </Field>
            <Field id="org-description" label="Description">
              {(a) => (
                <Textarea
                  {...a}
                  rows={2}
                  maxLength={500}
                  value={d.description}
                  onChange={(e) => set({ description: e.target.value })}
                />
              )}
            </Field>
            <Field id="org-status" label="Status" required>
              {(a) => (
                <NativeSelect
                  {...a}
                  value={d.status}
                  onChange={(e) => set({ status: e.target.value as RecordStatus })}
                >
                  <option value="draft">Draft</option>
                  <option value="active">Active</option>
                  {org ? <option value="suspended">Suspended</option> : null}
                </NativeSelect>
              )}
            </Field>
          </fieldset>
          <fieldset className="flex flex-col gap-4">
            <legend className="mb-2 text-sm font-semibold">Custom attributes</legend>
            <p className="-mt-2 text-xs text-muted-foreground">
              Labels and types are set in People setup › Custom fields.
            </p>
            {fields.map((f) => (
              <AttributeInput
                key={f.key}
                field={f}
                idPrefix="org-"
                value={d.attributes[f.key] ?? ''}
                error={errors[f.key]}
                onChange={(v) => set({ attributes: { ...d.attributes, [f.key]: v } })}
              />
            ))}
          </fieldset>
        </form>
        <SheetFooter className="flex-row justify-end gap-2">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="org-form">
            {org ? 'Save changes' : 'Create organization'}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}

/** One configured attribute as the right input for its type (PSD §4.4 B, §7.7). */
export function AttributeInput({
  field: f,
  idPrefix,
  value,
  error,
  onChange,
  readOnly,
}: {
  field: CustomFieldDef;
  idPrefix: string;
  value: string;
  error?: string | null;
  onChange: (v: string) => void;
  readOnly?: boolean;
}) {
  const id = `${idPrefix}${f.key}`;
  if (f.type === 'boolean') {
    return (
      <div className="flex flex-col gap-1">
        <label htmlFor={id} className={cn('flex items-center gap-2 text-sm font-medium')}>
          <input
            id={id}
            type="checkbox"
            checked={value === 'Yes'}
            disabled={readOnly}
            onChange={(e) => onChange(e.target.checked ? 'Yes' : 'No')}
            className="size-4 accent-[var(--vl-color-primary)]"
          />
          {f.label}
        </label>
        <span className="text-xs text-muted-foreground">{f.defaultLabel}</span>
      </div>
    );
  }
  return (
    <Field
      id={id}
      label={f.label}
      required={f.mandatory}
      error={error}
      hint={`${f.defaultLabel}${f.description ? ` · ${f.description}` : ''}`}
    >
      {(a) =>
        f.type === 'dropdown' ? (
          <NativeSelect
            {...a}
            value={value}
            disabled={readOnly}
            onChange={(e) => onChange(e.target.value)}
          >
            <option value="">Choose…</option>
            {f.options?.map((o) => (
              <option key={o}>{o}</option>
            ))}
          </NativeSelect>
        ) : (
          <Input
            {...a}
            type={f.type === 'date' ? 'date' : 'text'}
            inputMode={f.type === 'number' ? 'decimal' : undefined}
            value={value}
            readOnly={readOnly}
            maxLength={200}
            onChange={(e) => onChange(e.target.value)}
          />
        )
      }
    </Field>
  );
}
