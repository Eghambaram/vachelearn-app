'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  Download,
  Eye,
  MoreHorizontal,
  Pencil,
  SlidersHorizontal,
  Upload,
  UserPlus,
  Search,
  X,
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
import { ControlledConfirm } from './master-data-manager';
import { descendantsOf, orgOptions } from './organization-manager';
import { ROLES, RecordStatusPill, downloadCsv, fullName, nameOf } from './shared';
import type { LmsRole, PeopleReference, Person } from './types';

/*
 * People directory (PSD §6.2, §12): search, combined filters, sort, pagination, selection with bulk activate /
 * suspend / change organization / export, and per-row actions. Exports hold only list fields (no phone or address)
 * and are guarded against spreadsheet formulas. Demo: changes stay on this screen only (D-156 Needs decision).
 */

type Filters = {
  branch: string;
  org: string;
  includeChildren: boolean;
  dept: string;
  jobRole: string;
  jobTitle: string;
  userType: string;
  lmsRole: string;
  status: string;
  hiredFrom: string;
  hiredTo: string;
};

const NO_FILTERS: Filters = {
  branch: '',
  org: '',
  includeChildren: true,
  dept: '',
  jobRole: '',
  jobTitle: '',
  userType: '',
  lmsRole: '',
  status: '',
  hiredFrom: '',
  hiredTo: '',
};

type SortKey = 'lastName' | 'username' | 'status' | 'createdOn' | 'lastLogin' | 'org';
const PAGE = 10;

export function PeopleDirectory({
  people: initial,
  reference: ref,
}: {
  people: readonly Person[];
  reference: PeopleReference;
}) {
  const [people, setPeople] = React.useState<Person[]>(() => [...initial]);
  const [query, setQuery] = React.useState('');
  const [filters, setFilters] = React.useState<Filters>(NO_FILTERS);
  const [panel, setPanel] = React.useState(false);
  const [sort, setSort] = React.useState<SortState<SortKey>>({ key: 'lastName', dir: 'asc' });
  const [page, setPage] = React.useState(0);
  const [selected, setSelected] = React.useState<Set<string>>(new Set());
  const [bulk, setBulk] = React.useState<'activate' | 'suspend' | 'org' | null>(null);
  const [single, setSingle] = React.useState<{ person: Person; to: 'active' | 'suspended' } | null>(
    null,
  );
  const { notice, show } = useDemoNotice();

  const orgName = (id: string) => ref.organizations.find((o) => o.id === id)?.name ?? '—';
  const orgScope = filters.org
    ? new Set([
        filters.org,
        ...(filters.includeChildren ? descendantsOf(ref.organizations, filters.org) : []),
      ])
    : null;
  const q = query.trim().toLowerCase();
  const filtered = people
    .filter(
      (p) =>
        !q ||
        [fullName(p), p.username, p.email, p.employeeId].some((v) => v.toLowerCase().includes(q)),
    )
    .filter((p) => !filters.branch || p.branchId === filters.branch)
    .filter((p) => !orgScope || orgScope.has(p.organizationId))
    .filter((p) => !filters.dept || p.departmentId === filters.dept)
    .filter((p) => !filters.jobRole || p.jobRoleId === filters.jobRole)
    .filter((p) => !filters.jobTitle || p.jobTitleId === filters.jobTitle)
    .filter((p) => !filters.userType || p.userTypeId === filters.userType)
    .filter((p) => !filters.lmsRole || p.roles.some((r) => r.role === filters.lmsRole))
    .filter((p) => !filters.status || p.status === filters.status)
    .filter((p) => !filters.hiredFrom || p.hireDate >= filters.hiredFrom)
    .filter((p) => !filters.hiredTo || p.hireDate <= filters.hiredTo)
    .sort((a, b) =>
      sort.key === 'org'
        ? compare(orgName(a.organizationId), orgName(b.organizationId), sort.dir)
        : compare(a[sort.key], b[sort.key], sort.dir),
    );
  const visible = filtered.slice(page * PAGE, page * PAGE + PAGE);
  const pageIds = visible.map((p) => p.id);
  const allOnPage = pageIds.length > 0 && pageIds.every((id) => selected.has(id));

  const chips: { key: keyof Filters; label: string }[] = [];
  const add = (key: keyof Filters, label: string) => chips.push({ key, label });
  if (filters.branch) add('branch', `Branch: ${nameOf(ref.branches, filters.branch)}`);
  if (filters.org)
    add(
      'org',
      `Organization: ${orgName(filters.org)}${filters.includeChildren ? ' and below' : ''}`,
    );
  if (filters.dept) add('dept', `Department: ${nameOf(ref.departments, filters.dept)}`);
  if (filters.jobRole) add('jobRole', `Job role: ${nameOf(ref.jobRoles, filters.jobRole)}`);
  if (filters.jobTitle) add('jobTitle', `Job title: ${nameOf(ref.jobTitles, filters.jobTitle)}`);
  if (filters.userType) add('userType', `User type: ${nameOf(ref.userTypes, filters.userType)}`);
  if (filters.lmsRole) add('lmsRole', `LMS role: ${ROLES[filters.lmsRole as LmsRole].label}`);
  if (filters.status) add('status', `Status: ${filters.status}`);
  if (filters.hiredFrom) add('hiredFrom', `Hired from ${filters.hiredFrom}`);
  if (filters.hiredTo) add('hiredTo', `Hired until ${filters.hiredTo}`);

  function setStatus(ids: readonly string[], to: 'active' | 'suspended') {
    setPeople((all) => all.map((p) => (ids.includes(p.id) ? { ...p, status: to } : p)));
  }

  function exportRows(rows: readonly Person[], what: string) {
    downloadCsv('people-demo.csv', [
      [
        'First name',
        'Last name',
        'Username',
        'Email',
        'Business branch',
        'Organization',
        'Department',
        'Job title',
        'User type',
        'Status',
        'Created',
        'Last login',
      ],
      ...rows.map((p) => [
        p.firstName,
        p.lastName,
        p.username,
        p.email,
        nameOf(ref.branches, p.branchId),
        orgName(p.organizationId),
        nameOf(ref.departments, p.departmentId),
        nameOf(ref.jobTitles, p.jobTitleId),
        nameOf(ref.userTypes, p.userTypeId),
        p.status,
        p.createdOn,
        p.lastLogin ?? '',
      ]),
    ]);
    show(
      `Exported ${rows.length} ${what} (sample data, list fields only: no phone numbers or addresses). The real export follows your access scope and is recorded in the audit log.`,
    );
  }

  return (
    <section aria-labelledby="dir-title" className="flex flex-col gap-4">
      <h2 id="dir-title" className="sr-only">
        People
      </h2>
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="relative flex-1">
          <label htmlFor="dir-search" className="sr-only">
            Search by name, username, email or employee ID
          </label>
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            id="dir-search"
            type="search"
            placeholder="Search by name, username, email or employee ID"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(0);
            }}
            className="pl-9"
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setPanel(true)}>
            <SlidersHorizontal aria-hidden="true" />
            Filters
            {chips.length ? (
              <span className="rounded-full bg-primary px-1.5 text-xs text-[var(--vl-color-on-primary)] tabular-nums">
                {chips.length}
                <span className="sr-only"> active</span>
              </span>
            ) : null}
          </Button>
          <Button
            variant="outline"
            onClick={() => exportRows(filtered, 'people with the current filters')}
          >
            <Download aria-hidden="true" />
            Export
          </Button>
          <Button
            variant="outline"
            onClick={() =>
              show(
                'Bulk import (CSV or Excel with template, preview, duplicate check and error report) is in the PSD’s second release. Demo: not available yet.',
              )
            }
          >
            <Upload aria-hidden="true" />
            Import
          </Button>
          <Button asChild>
            <Link href="/admin/people/new">
              <UserPlus aria-hidden="true" />
              Create user
            </Link>
          </Button>
        </div>
      </div>

      {chips.length ? (
        <ul aria-label="Active filters" className="flex flex-wrap items-center gap-2">
          {chips.map((c) => (
            <li key={c.key}>
              <button
                type="button"
                onClick={() => {
                  setFilters((f) => ({ ...f, [c.key]: NO_FILTERS[c.key] }));
                  setPage(0);
                }}
                className="inline-flex items-center gap-1 rounded-full border bg-card px-3 py-1 text-xs font-medium hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                {c.label}
                <X aria-hidden="true" className="size-3.5" />
                <span className="sr-only">(remove filter)</span>
              </button>
            </li>
          ))}
          <li>
            <Button variant="link" size="sm" onClick={() => setFilters(NO_FILTERS)}>
              Clear all
            </Button>
          </li>
        </ul>
      ) : null}
      {notice}

      {selected.size > 0 ? (
        <div
          role="region"
          aria-label="Bulk actions"
          className="flex flex-wrap items-center gap-2 rounded-xl border border-primary/40 bg-primary/5 px-4 py-2"
        >
          <p className="mr-auto text-sm font-medium">{selected.size} selected</p>
          <Button size="sm" variant="outline" onClick={() => setBulk('activate')}>
            Activate
          </Button>
          <Button size="sm" variant="outline" onClick={() => setBulk('suspend')}>
            Suspend
          </Button>
          <Button size="sm" variant="outline" onClick={() => setBulk('org')}>
            Change organization
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              exportRows(
                people.filter((p) => selected.has(p.id)),
                'selected people',
              )
            }
          >
            Export selected
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>
            Clear selection
          </Button>
        </div>
      ) : null}

      {filtered.length === 0 ? (
        <EmptyState title="No people match" description="Change the search or remove a filter." />
      ) : (
        <div className="overflow-x-auto rounded-xl border bg-card">
          <Table>
            <TableCaption className="sr-only">People. Demo data.</TableCaption>
            <TableHeader>
              <TableRow>
                <TableHead className="w-10">
                  <input
                    type="checkbox"
                    checked={allOnPage}
                    aria-label="Select everyone on this page"
                    onChange={(e) =>
                      setSelected((s) => {
                        const n = new Set(s);
                        pageIds.forEach((id) => (e.target.checked ? n.add(id) : n.delete(id)));
                        return n;
                      })
                    }
                    className="size-4 accent-[var(--vl-color-primary)]"
                  />
                </TableHead>
                <TableHead aria-sort={ariaSort(sort, 'lastName')}>
                  <SortHeader label="Name" column="lastName" sort={sort} onSort={setSort} />
                </TableHead>
                <TableHead className="hidden md:table-cell">Email</TableHead>
                <TableHead className="hidden lg:table-cell">Branch</TableHead>
                <TableHead aria-sort={ariaSort(sort, 'org')}>
                  <SortHeader label="Organization" column="org" sort={sort} onSort={setSort} />
                </TableHead>
                <TableHead className="hidden xl:table-cell">Department</TableHead>
                <TableHead className="hidden xl:table-cell">Job title</TableHead>
                <TableHead className="hidden 2xl:table-cell">User type</TableHead>
                <TableHead aria-sort={ariaSort(sort, 'status')}>
                  <SortHeader label="Status" column="status" sort={sort} onSort={setSort} />
                </TableHead>
                <TableHead
                  aria-sort={ariaSort(sort, 'createdOn')}
                  className="hidden 2xl:table-cell"
                >
                  <SortHeader label="Created" column="createdOn" sort={sort} onSort={setSort} />
                </TableHead>
                <TableHead aria-sort={ariaSort(sort, 'lastLogin')} className="hidden lg:table-cell">
                  <SortHeader label="Last login" column="lastLogin" sort={sort} onSort={setSort} />
                </TableHead>
                <TableHead>
                  <span className="sr-only">Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {visible.map((p) => (
                <TableRow key={p.id} data-state={selected.has(p.id) ? 'selected' : undefined}>
                  <TableCell>
                    <input
                      type="checkbox"
                      checked={selected.has(p.id)}
                      aria-label={`Select ${fullName(p)}`}
                      onChange={(e) =>
                        setSelected((s) => {
                          const n = new Set(s);
                          if (e.target.checked) n.add(p.id);
                          else n.delete(p.id);
                          return n;
                        })
                      }
                      className="size-4 accent-[var(--vl-color-primary)]"
                    />
                  </TableCell>
                  <TableCell>
                    <Link
                      href={`/admin/people/${p.id}`}
                      className="font-medium text-primary underline-offset-4 hover:underline"
                    >
                      {fullName(p)}
                    </Link>
                    <span className="block text-xs text-muted-foreground">{p.username}</span>
                  </TableCell>
                  <TableCell className="hidden md:table-cell">{p.email}</TableCell>
                  <TableCell className="hidden lg:table-cell">
                    {nameOf(ref.branches, p.branchId)}
                  </TableCell>
                  <TableCell>{orgName(p.organizationId)}</TableCell>
                  <TableCell className="hidden xl:table-cell">
                    {nameOf(ref.departments, p.departmentId)}
                  </TableCell>
                  <TableCell className="hidden xl:table-cell">
                    {nameOf(ref.jobTitles, p.jobTitleId)}
                  </TableCell>
                  <TableCell className="hidden 2xl:table-cell">
                    {nameOf(ref.userTypes, p.userTypeId)}
                  </TableCell>
                  <TableCell>
                    <RecordStatusPill status={p.status} />
                  </TableCell>
                  <TableCell className="hidden text-muted-foreground 2xl:table-cell">
                    {p.createdOn}
                  </TableCell>
                  <TableCell className="hidden text-muted-foreground lg:table-cell">
                    {p.lastLogin ?? 'Never'}
                  </TableCell>
                  <TableCell className="text-right">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Actions for ${fullName(p)}`}
                        >
                          <MoreHorizontal aria-hidden="true" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem asChild>
                          <Link href={`/admin/people/${p.id}`}>
                            <Eye aria-hidden="true" />
                            View details
                          </Link>
                        </DropdownMenuItem>
                        <DropdownMenuItem asChild>
                          <Link href={`/admin/people/${p.id}?edit=basic`}>
                            <Pencil aria-hidden="true" />
                            Edit
                          </Link>
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        {p.status === 'active' ? (
                          <DropdownMenuItem
                            onSelect={() => setSingle({ person: p, to: 'suspended' })}
                          >
                            Suspend
                          </DropdownMenuItem>
                        ) : (
                          <DropdownMenuItem onSelect={() => setSingle({ person: p, to: 'active' })}>
                            Activate
                          </DropdownMenuItem>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      <Pager page={page} pageSize={PAGE} total={filtered.length} onPage={setPage} noun="people" />
      <p className="text-xs text-muted-foreground">
        Deleting people in bulk is not offered: learning, certificate and audit history must be
        kept. Suspend people instead.
      </p>

      <FilterSheet
        open={panel}
        onOpenChange={setPanel}
        value={filters}
        reference={ref}
        onApply={(f) => {
          setFilters(f);
          setPage(0);
          setPanel(false);
        }}
      />

      {single ? (
        <ControlledConfirm
          title={
            single.to === 'suspended'
              ? `Suspend ${fullName(single.person)}?`
              : `Activate ${fullName(single.person)}?`
          }
          impact={
            single.to === 'suspended'
              ? 'They can no longer sign in and any admin access stops at once. Their learning history, assignments and certificates are kept. You can activate them again later.'
              : 'They can sign in again with their existing roles and receive assignments.'
          }
          destructive={single.to === 'suspended'}
          confirmLabel={single.to === 'suspended' ? 'Suspend' : 'Activate'}
          onCancel={() => setSingle(null)}
          onConfirm={() => {
            setStatus([single.person.id], single.to);
            show(
              single.to === 'suspended'
                ? `User account has been suspended successfully. ${fullName(single.person)}’s access to the LMS is now disabled. (Demo: not saved.)`
                : `${fullName(single.person)} is active again. (Demo: not saved.)`,
            );
            setSingle(null);
          }}
        />
      ) : null}

      {bulk === 'activate' || bulk === 'suspend' ? (
        <ControlledConfirm
          title={`${bulk === 'suspend' ? 'Suspend' : 'Activate'} ${selected.size} people?`}
          impact={
            bulk === 'suspend'
              ? 'They can no longer sign in; admin access stops at once. History is kept. Each person is checked against your access scope; anyone outside it is skipped and listed.'
              : 'Draft people are activated only when their profile is complete. Each person is checked against your access scope.'
          }
          destructive={bulk === 'suspend'}
          confirmLabel={bulk === 'suspend' ? 'Suspend' : 'Activate'}
          onCancel={() => setBulk(null)}
          onConfirm={() => {
            setStatus([...selected], bulk === 'suspend' ? 'suspended' : 'active');
            show(
              `${selected.size} people ${bulk === 'suspend' ? 'suspended' : 'activated'}. Demo: shown on this screen only, nothing is saved.`,
            );
            setSelected(new Set());
            setBulk(null);
          }}
        />
      ) : null}

      {bulk === 'org' ? (
        <BulkOrgDialog
          count={selected.size}
          reference={ref}
          onClose={() => setBulk(null)}
          onApply={(orgId) => {
            const org = ref.organizations.find((o) => o.id === orgId)!;
            setPeople((all) =>
              all.map((p) =>
                selected.has(p.id)
                  ? {
                      ...p,
                      organizationId: orgId,
                      branchId: org.branchId,
                      costCenter: org.costCenter,
                    }
                  : p,
              ),
            );
            show(
              `${selected.size} people moved to ${org.name}. Past learning records keep the organization they had at the time. Demo: not saved.`,
            );
            setSelected(new Set());
            setBulk(null);
          }}
        />
      ) : null}
    </section>
  );
}

function FilterSheet({
  open,
  onOpenChange,
  value,
  reference: ref,
  onApply,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  value: Filters;
  reference: PeopleReference;
  onApply: (f: Filters) => void;
}) {
  const [draft, setDraft] = React.useState(value);
  const [seen, setSeen] = React.useState(value);
  if (seen !== value) {
    // Reset the draft whenever the applied filters change (render-time sync, no effect).
    setSeen(value);
    setDraft(value);
  }
  const set = (p: Partial<Filters>) => setDraft((d) => ({ ...d, ...p }));
  const select = (
    id: keyof Filters,
    label: string,
    options: readonly { id: string; name: string }[],
  ) => (
    <Field id={`f-${id}`} label={label}>
      {(a) => (
        <NativeSelect
          {...a}
          value={String(draft[id])}
          onChange={(e) => set({ [id]: e.target.value })}
        >
          <option value="">Any</option>
          {options.map((o) => (
            <option key={o.id} value={o.id}>
              {o.name}
            </option>
          ))}
        </NativeSelect>
      )}
    </Field>
  );
  return (
    <Sheet
      open={open}
      onOpenChange={(o) => {
        if (!o) setDraft(value);
        onOpenChange(o);
      }}
    >
      <SheetContent className="w-full overflow-y-auto sm:max-w-md">
        <SheetHeader>
          <SheetTitle>Filter people</SheetTitle>
          <SheetDescription>Filters combine: people must match all of them.</SheetDescription>
        </SheetHeader>
        <div className="flex flex-col gap-4 px-4">
          {select('branch', 'Business branch', ref.branches)}
          <Field id="f-org" label="Organization">
            {(a) => (
              <NativeSelect {...a} value={draft.org} onChange={(e) => set({ org: e.target.value })}>
                <option value="">Any</option>
                {orgOptions(ref.organizations).map(({ org, depth }) => (
                  <option key={org.id} value={org.id}>
                    {'  '.repeat(depth)}
                    {depth ? '└ ' : ''}
                    {org.name}
                  </option>
                ))}
              </NativeSelect>
            )}
          </Field>
          <label className="-mt-2 flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={draft.includeChildren}
              onChange={(e) => set({ includeChildren: e.target.checked })}
              className="size-4 accent-[var(--vl-color-primary)]"
            />
            Include organizations below it
          </label>
          {select('dept', 'Department', ref.departments)}
          {select('jobRole', 'Job role', ref.jobRoles)}
          {select('jobTitle', 'Job title', ref.jobTitles)}
          {select('userType', 'User type', ref.userTypes)}
          {select(
            'lmsRole',
            'LMS role',
            Object.entries(ROLES).map(([id, r]) => ({ id, name: r.label })),
          )}
          {select('status', 'Status', [
            { id: 'active', name: 'Active' },
            { id: 'draft', name: 'Draft' },
            { id: 'suspended', name: 'Suspended' },
          ])}
          <fieldset className="grid grid-cols-2 gap-3">
            <legend className="mb-1.5 text-sm font-medium">Hire date</legend>
            <Field id="f-from" label="From">
              {(a) => (
                <Input
                  {...a}
                  type="date"
                  value={draft.hiredFrom}
                  onChange={(e) => set({ hiredFrom: e.target.value })}
                />
              )}
            </Field>
            <Field id="f-to" label="To">
              {(a) => (
                <Input
                  {...a}
                  type="date"
                  value={draft.hiredTo}
                  onChange={(e) => set({ hiredTo: e.target.value })}
                />
              )}
            </Field>
          </fieldset>
        </div>
        <SheetFooter className="flex-row justify-between gap-2">
          <Button variant="ghost" onClick={() => setDraft(NO_FILTERS)}>
            Clear all
          </Button>
          <Button onClick={() => onApply(draft)}>Apply filters</Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}

function BulkOrgDialog({
  count,
  reference: ref,
  onClose,
  onApply,
}: {
  count: number;
  reference: PeopleReference;
  onClose: () => void;
  onApply: (orgId: string) => void;
}) {
  const [org, setOrg] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Move {count} people to another organization</DialogTitle>
          <DialogDescription>
            Their business branch and cost center follow the organization. Only active organizations
            can be chosen.
          </DialogDescription>
        </DialogHeader>
        <Field id="bulk-org" label="New organization" required error={error}>
          {(a) => (
            <NativeSelect {...a} value={org} onChange={(e) => setOrg(e.target.value)}>
              <option value="">Choose…</option>
              {orgOptions(ref.organizations)
                .filter(({ org: o }) => o.status === 'active')
                .map(({ org: o, depth }) => (
                  <option key={o.id} value={o.id}>
                    {'  '.repeat(depth)}
                    {depth ? '└ ' : ''}
                    {o.name}
                  </option>
                ))}
            </NativeSelect>
          )}
        </Field>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            onClick={() => {
              if (!org) {
                setError('Choose an organization.');
                document.getElementById('bulk-org')?.focus();
              } else onApply(org);
            }}
          >
            Move people
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
