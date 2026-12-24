'use client';

import * as React from 'react';
import Link from 'next/link';
import { Award, BookOpen, CheckCircle2, Download, Eye, EyeOff, Pencil, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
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
import { useDemoNotice } from '@/features/demo-screens/demo-table';
import { Field, NativeSelect } from './form-bits';
import { ControlledConfirm } from './master-data-manager';
import { AttributeInput, orgOptions, orgPath } from './organization-manager';
import {
  LockedHint,
  ROLES,
  RecordStatusPill,
  STEPS,
  fullName,
  SourceTag,
  downloadCsv,
  maskEmail,
  maskPhone,
  nameOf,
} from './shared';
import type { AuditEntry, PeopleReference, Person, RoleAssignment } from './types';
import { COUNTRIES, LANGUAGES, RoleEditor, TIME_ZONES } from './user-wizard';

/*
 * User details (PSD §8): the wizard's six sections as tabs plus audit history, each editable on its own (no need to
 * walk the wizard to change one field). HRIS-owned fields are locked with their source (PSD §11.4); contact details
 * are masked until shown (Security guidelines §13.4). Demo: edits stay on this screen only (D-156 Needs decision).
 */

type Row = {
  key: string;
  label: string;
  /** Owned by the HR system for this person: read-only here. */
  hris?: boolean;
  /** Never editable after activation (username). */
  fixed?: string;
  type?: 'text' | 'date' | 'email' | 'tel';
  options?: readonly { value: string; label: string }[];
  display?: (v: string) => string;
};

function flatten(p: Person): Record<string, string> {
  return {
    firstName: p.firstName,
    lastName: p.lastName,
    username: p.username,
    email: p.email,
    phone: p.phone,
    hireDate: p.hireDate,
    managerId: p.managerId ?? '',
    branchId: p.branchId,
    organizationId: p.organizationId,
    departmentId: p.departmentId ?? '',
    jobRoleId: p.jobRoleId ?? '',
    jobTitleId: p.jobTitleId ?? '',
    userTypeId: p.userTypeId ?? '',
    costCenter: p.costCenter,
    employeeId: p.employeeId,
    employmentType: p.employmentType,
    employmentStatus: p.employmentStatus,
    employmentStart: p.employmentStart,
    employmentEnd: p.employmentEnd,
    location: p.location,
    workLocation: p.workLocation,
    timeZone: p.timeZone,
    language: p.language,
    country: p.country,
    line1: p.address.line1,
    line2: p.address.line2,
    city: p.address.city,
    state: p.address.state,
    postalCode: p.address.postalCode,
    addressCountry: p.address.country,
    alternateEmail: p.alternateEmail,
    alternatePhone: p.alternatePhone,
    workPhone: p.workPhone,
    ...Object.fromEntries(Object.entries(p.custom).map(([k, v]) => [`custom.${k}`, v])),
  };
}

const opts = (list: readonly { id: string; name: string; status?: string }[]) =>
  list
    .filter((x) => !x.status || x.status === 'active')
    .map((x) => ({ value: x.id, label: x.name }));
const strOpts = (list: readonly string[]) => list.map((x) => ({ value: x, label: x }));

export function UserDetail({
  person,
  reference: ref,
  people,
  audit,
  initialTab,
  startEditing = false,
}: {
  person: Person;
  reference: PeopleReference;
  people: readonly Person[];
  audit: readonly AuditEntry[];
  initialTab: string;
  startEditing?: boolean;
}) {
  const [values, setValues] = React.useState(() => flatten(person));
  const [status, setStatus] = React.useState(person.status);
  const [roles, setRoles] = React.useState<RoleAssignment[]>(person.roles);
  const [confirm, setConfirm] = React.useState<'active' | 'suspended' | null>(null);
  const [modified, setModified] = React.useState({
    on: '2026-11-20 14:31',
    by: 'Priya Raman (Demo)',
  });
  const { notice, show } = useDemoNotice();
  const hris = person.source === 'hris';
  const reports = people.filter((p) => p.managerId === person.id);
  const name = `${values.firstName} ${values.lastName}`;
  const org = ref.organizations.find((o) => o.id === values.organizationId);
  const manager = people.find((p) => p.id === values.managerId);

  function saved(section: string, next: Record<string, string>) {
    setValues(next);
    setModified({ on: '2026-12-24 (now)', by: 'You (Demo)' });
    show(`${section} updated successfully. Demo: shown on this screen only, nothing is saved.`);
  }

  const sections: Record<string, Row[]> = {
    basic: [
      { key: 'firstName', label: 'First name', hris },
      { key: 'lastName', label: 'Last name', hris },
      { key: 'username', label: 'Username', fixed: 'Cannot change after activation' },
      { key: 'email', label: 'Contact email', type: 'email', display: maskEmail },
      { key: 'phone', label: 'Contact number', type: 'tel', display: maskPhone },
      { key: 'hireDate', label: 'Hire date', type: 'date', hris },
      {
        key: 'managerId',
        label: 'Manager',
        hris,
        options: people
          .filter((p) => p.status === 'active' && p.id !== person.id)
          .map((p) => ({ value: p.id, label: fullName(p) })),
      },
      { key: 'branchId', label: 'Business branch', options: opts(ref.branches) },
    ],
    profile: [
      {
        key: 'organizationId',
        label: 'Organization',
        hris,
        options: orgOptions(ref.organizations)
          .filter(({ org: o }) => o.branchId === values.branchId && o.status === 'active')
          .map(({ org: o, depth }) => ({ value: o.id, label: `${'  '.repeat(depth)}${o.name}` })),
        display: (v) => (v ? orgPath(ref.organizations, v) : '—'),
      },
      { key: 'departmentId', label: 'Department', hris, options: opts(ref.departments) },
      { key: 'jobRoleId', label: 'Job role', hris, options: opts(ref.jobRoles) },
      { key: 'jobTitleId', label: 'Job title', hris, options: opts(ref.jobTitles) },
      { key: 'userTypeId', label: 'User type', hris, options: opts(ref.userTypes) },
      { key: 'costCenter', label: 'Cost center' },
    ],
    additional: [
      { key: 'employeeId', label: 'Employee ID', hris },
      {
        key: 'employmentType',
        label: 'Employment type',
        hris,
        options: strOpts(['Permanent', 'Fixed-term', 'Temporary', 'Apprentice']),
      },
      {
        key: 'employmentStatus',
        label: 'Employment status',
        hris,
        options: strOpts(['Working', 'On leave', 'Notice period']),
      },
      { key: 'employmentStart', label: 'Employment start date', type: 'date', hris },
      { key: 'employmentEnd', label: 'Employment end date', type: 'date', hris },
      { key: 'location', label: 'Location' },
      { key: 'workLocation', label: 'Work location' },
      { key: 'timeZone', label: 'Time zone', options: strOpts(TIME_ZONES) },
      { key: 'language', label: 'Preferred language', options: strOpts(LANGUAGES) },
      { key: 'country', label: 'Country of employment', options: strOpts(COUNTRIES) },
    ],
    communication: [
      { key: 'line1', label: 'Address line 1', display: () => '•••• (hidden)' },
      { key: 'line2', label: 'Address line 2', display: () => '•••• (hidden)' },
      { key: 'city', label: 'City' },
      { key: 'state', label: 'State / province' },
      {
        key: 'postalCode',
        label: 'PIN / postal code',
        display: (v) => (v ? `${v.slice(0, 2)}••••` : ''),
      },
      { key: 'addressCountry', label: 'Country', options: strOpts(COUNTRIES) },
      { key: 'email', label: 'Contact email', type: 'email', display: maskEmail },
      {
        key: 'alternateEmail',
        label: 'Alternate email',
        type: 'email',
        display: (v) => (v ? maskEmail(v) : ''),
      },
      { key: 'phone', label: 'Contact number', type: 'tel', display: maskPhone },
      { key: 'alternatePhone', label: 'Alternate contact number', type: 'tel', display: maskPhone },
      { key: 'workPhone', label: 'Work phone', type: 'tel', display: maskPhone },
    ],
  };

  return (
    <div className="flex flex-col gap-6">
      <section
        aria-labelledby="person-name"
        className="flex flex-col gap-4 rounded-2xl border bg-card p-5 sm:flex-row sm:items-start"
      >
        <span
          aria-hidden="true"
          className="flex size-14 shrink-0 items-center justify-center rounded-full bg-primary/10 text-lg font-semibold text-primary"
        >
          {(values.firstName ?? '').charAt(0)}
          {(values.lastName ?? '').charAt(0)}
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <h2 id="person-name" className="text-xl font-semibold">
              {name}
            </h2>
            <RecordStatusPill status={status} />
            <SourceTag source={person.source} sync={person.lastSync} />
          </div>
          <p className="text-sm text-muted-foreground">
            {values.username} · {nameOf(ref.jobTitles, values.jobTitleId)} · {org?.name ?? '—'} ·{' '}
            {nameOf(ref.branches, values.branchId)}
          </p>
          <p className="text-xs text-muted-foreground">
            Last modified {modified.on} by {modified.by} · Last login {person.lastLogin ?? 'never'}{' '}
            · Signs in with {person.signIn === 'sso' ? 'single sign-on' : 'an invitation password'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {status === 'active' ? (
            <Button variant="outline" onClick={() => setConfirm('suspended')}>
              Suspend
            </Button>
          ) : (
            <Button onClick={() => setConfirm('active')}>
              <CheckCircle2 aria-hidden="true" />
              Activate
            </Button>
          )}
        </div>
      </section>

      <ul
        aria-label="Learning and reporting links"
        className="grid grid-cols-2 gap-3 lg:grid-cols-4"
      >
        {[
          { icon: BookOpen, label: 'Courses enrolled', value: person.learning.enrolled },
          { icon: CheckCircle2, label: 'Completed', value: person.learning.completed },
          { icon: Award, label: 'Certificates', value: person.learning.certificates },
          { icon: Users, label: 'Direct reports', value: reports.length },
        ].map(({ icon: Icon, label, value }) => (
          <li key={label} className="flex items-center gap-3 rounded-xl border bg-card p-3">
            <Icon aria-hidden="true" className="size-5 text-muted-foreground" />
            <span className="flex flex-col">
              <span className="text-lg font-semibold tabular-nums">{value}</span>
              <span className="text-xs text-muted-foreground">{label}</span>
            </span>
          </li>
        ))}
      </ul>
      {status === 'suspended' ? (
        <p className="rounded-lg bg-muted px-3 py-2 text-sm text-muted-foreground">
          Suspended: cannot sign in and has no admin access. Learning history, assignments and
          certificates are kept and still appear in reports.
        </p>
      ) : status === 'draft' ? (
        <p className="rounded-lg bg-muted px-3 py-2 text-sm text-muted-foreground">
          Draft: the record exists but cannot sign in, and roles have no effect until activation.
        </p>
      ) : null}
      {notice}

      <Tabs defaultValue={initialTab}>
        <TabsList className="h-auto flex-wrap justify-start">
          {STEPS.map((s) => (
            <TabsTrigger key={s.id} value={s.id}>
              {s.label}
            </TabsTrigger>
          ))}
          <TabsTrigger value="audit">Audit history</TabsTrigger>
        </TabsList>
        {(['basic', 'profile', 'additional', 'communication'] as const).map((id) => (
          <TabsContent key={id} value={id} className="pt-4">
            <SectionCard
              title={STEPS.find((s) => s.id === id)!.label}
              rows={sections[id]!}
              values={values}
              hrisSync={hris ? person.lastSync : null}
              sensitive={id === 'communication'}
              startEditing={startEditing && initialTab === id}
              reference={ref}
              onSave={(next) => saved(STEPS.find((s) => s.id === id)!.label, next)}
              extra={
                id === 'basic' && manager ? (
                  <p className="text-xs text-muted-foreground">
                    Manager:{' '}
                    <Link
                      href={`/admin/people/${manager.id}`}
                      className="text-primary underline-offset-4 hover:underline"
                    >
                      {fullName(manager)}
                    </Link>
                    {reports.length
                      ? ` · Manages ${reports.map((r) => r.firstName).join(', ')}`
                      : ''}
                  </p>
                ) : null
              }
            />
          </TabsContent>
        ))}
        <TabsContent value="roles" className="pt-4">
          <RolesSection
            roles={roles}
            status={status}
            onSave={(r) => {
              setRoles(r);
              setModified({ on: '2026-12-24 (now)', by: 'You (Demo)' });
              show('Roles updated. Removed roles stop working at once. Demo: nothing is saved.');
            }}
          />
        </TabsContent>
        <TabsContent value="custom" className="pt-4">
          <CustomSection
            values={values}
            reference={ref}
            onSave={(next) => saved('Custom fields', next)}
          />
        </TabsContent>
        <TabsContent value="audit" className="pt-4">
          <AuditTable entries={audit} name={name} />
        </TabsContent>
      </Tabs>

      {confirm ? (
        <ControlledConfirm
          title={confirm === 'suspended' ? `Suspend ${name}?` : `Activate ${name}?`}
          impact={
            confirm === 'suspended'
              ? 'They are signed out everywhere and can no longer sign in. Admin access stops at once. Learning history, assignments and certificates are kept. You can activate them again later.'
              : status === 'draft'
                ? 'We check the profile is complete, the organization matches the branch and the roles are valid, then send the invitation.'
                : 'They can sign in again with their existing roles.'
          }
          destructive={confirm === 'suspended'}
          confirmLabel={confirm === 'suspended' ? 'Suspend' : 'Activate'}
          onCancel={() => setConfirm(null)}
          onConfirm={() => {
            setStatus(confirm);
            setModified({ on: '2026-12-24 (now)', by: 'You (Demo)' });
            show(
              confirm === 'suspended'
                ? 'User account has been suspended successfully. The user’s access to the LMS is now disabled. (Demo: not saved.)'
                : `${name} is active. (Demo: not saved, no email sent.)`,
            );
            setConfirm(null);
          }}
        />
      ) : null}
    </div>
  );
}

function SectionCard({
  title,
  rows,
  values,
  hrisSync,
  sensitive,
  startEditing,
  reference: ref,
  onSave,
  extra,
}: {
  title: string;
  rows: Row[];
  values: Record<string, string>;
  hrisSync: string | null;
  sensitive?: boolean;
  startEditing?: boolean;
  reference: PeopleReference;
  onSave: (next: Record<string, string>) => void;
  extra?: React.ReactNode;
}) {
  const [editing, setEditing] = React.useState(Boolean(startEditing));
  const [draft, setDraft] = React.useState(values);
  const [revealed, setRevealed] = React.useState(!sensitive);
  const [error, setError] = React.useState<Record<string, string>>({});
  const headingId = `sec-${title.replace(/\W+/g, '-').toLowerCase()}`;

  const shown = (r: Row) => {
    const v = values[r.key] ?? '';
    const label = r.options?.find((o) => o.value === v)?.label?.trim();
    if (!revealed && r.display) return r.display(v) || '—';
    if (r.display && r.key === 'organizationId') return r.display(v);
    return (label ?? v) || '—';
  };
  const orgBranchError = (next: Record<string, string>) => {
    const o = ref.organizations.find((x) => x.id === next.organizationId);
    return o && o.branchId !== next.branchId
      ? 'This organization belongs to another business branch.'
      : null;
  };

  return (
    <section aria-labelledby={headingId} className="rounded-2xl border bg-card p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-col gap-1">
          <h3 id={headingId} className="font-semibold">
            {title}
          </h3>
          {hrisSync && rows.some((r) => r.hris) ? (
            <LockedHint>
              Fields marked HRIS come from your HR system (last sync {hrisSync}).
            </LockedHint>
          ) : null}
        </div>
        <div className="flex gap-2">
          {sensitive ? (
            <Button
              variant="outline"
              size="sm"
              aria-pressed={revealed}
              onClick={() => setRevealed((r) => !r)}
            >
              {revealed ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
              {revealed ? 'Hide contact details' : 'Show contact details'}
            </Button>
          ) : null}
          {!editing ? (
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setDraft(values);
                setError({});
                setEditing(true);
                setRevealed(true);
              }}
            >
              <Pencil aria-hidden="true" />
              Edit <span className="sr-only">{title}</span>
            </Button>
          ) : null}
        </div>
      </div>
      {sensitive && revealed && !editing ? (
        <p className="mb-3 text-xs text-muted-foreground">
          Showing personal contact details. Viewing is recorded in the audit log.
        </p>
      ) : null}
      {editing ? (
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            const err: Record<string, string> = {};
            const be = orgBranchError(draft);
            if (be) err.organizationId = be;
            if (
              draft.employmentEnd &&
              draft.employmentStart &&
              draft.employmentEnd < draft.employmentStart
            )
              err.employmentEnd = 'The end date cannot be before the start date.';
            ['email', 'alternateEmail'].forEach((k) => {
              if (draft[k] && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft[k]!))
                err[k] = 'Enter a valid email.';
            });
            ['firstName', 'lastName', 'email'].forEach((k) => {
              if (k in draft && rows.some((r) => r.key === k) && !draft[k]?.trim())
                err[k] = 'Required.';
            });
            setError(err);
            const first = Object.keys(err)[0];
            if (first) {
              document.getElementById(`edit-${first}`)?.focus();
              return;
            }
            onSave(draft);
            setEditing(false);
          }}
          className="flex flex-col gap-4"
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {rows.map((r) => {
              const locked = r.hris ? 'HRIS-managed: change it in the HR system' : r.fixed;
              return (
                <Field
                  key={r.key}
                  id={`edit-${r.key}`}
                  label={r.label}
                  error={error[r.key]}
                  hint={locked ? <LockedHint>{locked}</LockedHint> : undefined}
                >
                  {(a) =>
                    r.options ? (
                      <NativeSelect
                        {...a}
                        value={draft[r.key] ?? ''}
                        disabled={Boolean(locked)}
                        onChange={(e) => setDraft((d) => ({ ...d, [r.key]: e.target.value }))}
                      >
                        <option value="">Not set</option>
                        {r.options.map((o) => (
                          <option key={o.value} value={o.value}>
                            {o.label}
                          </option>
                        ))}
                      </NativeSelect>
                    ) : (
                      <Input
                        {...a}
                        type={r.type ?? 'text'}
                        readOnly={Boolean(locked)}
                        value={draft[r.key] ?? ''}
                        maxLength={120}
                        onChange={(e) => setDraft((d) => ({ ...d, [r.key]: e.target.value }))}
                      />
                    )
                  }
                </Field>
              );
            })}
          </div>
          <div className="flex gap-2">
            <Button type="submit">Save {title.toLowerCase()}</Button>
            <Button type="button" variant="outline" onClick={() => setEditing(false)}>
              Cancel
            </Button>
          </div>
        </form>
      ) : (
        <dl className="grid grid-cols-1 gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
          {rows.map((r) => (
            <div key={r.key} className="flex flex-col gap-0.5">
              <dt className="flex items-center gap-1.5 text-muted-foreground">
                {r.label}
                {r.hris ? (
                  <span className="rounded bg-info-subtle px-1 text-[0.65rem] font-semibold text-info">
                    HRIS
                  </span>
                ) : null}
              </dt>
              <dd className="font-medium break-words">{shown(r)}</dd>
            </div>
          ))}
        </dl>
      )}
      {extra ? <div className="mt-4">{extra}</div> : null}
    </section>
  );
}

function RolesSection({
  roles,
  status,
  onSave,
}: {
  roles: RoleAssignment[];
  status: Person['status'];
  onSave: (r: RoleAssignment[]) => void;
}) {
  const [editing, setEditing] = React.useState(false);
  const [draft, setDraft] = React.useState(roles);
  const [error, setError] = React.useState<Record<string, string>>({});
  return (
    <section aria-labelledby="roles-title" className="rounded-2xl border bg-card p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 id="roles-title" className="font-semibold">
            LMS roles
          </h3>
          {status !== 'active' ? (
            <p className="text-xs text-muted-foreground">
              Roles have no effect while the account is {status === 'draft' ? 'Draft' : 'Suspended'}
              .
            </p>
          ) : null}
        </div>
        {!editing ? (
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setDraft(roles);
              setEditing(true);
            }}
          >
            <Pencil aria-hidden="true" />
            Change roles
          </Button>
        ) : null}
      </div>
      {editing ? (
        <div className="flex flex-col gap-4">
          <RoleEditor roles={draft} onChange={setDraft} errors={error} />
          <div className="flex gap-2">
            <Button
              onClick={() => {
                const e: Record<string, string> = {};
                if (draft.length === 0) e.roles = 'Give at least one role, usually Learner.';
                setError(e);
                if (Object.keys(e).length) return;
                onSave(draft);
                setEditing(false);
              }}
            >
              Save roles
            </Button>
            <Button variant="outline" onClick={() => setEditing(false)}>
              Cancel
            </Button>
          </div>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <Table>
            <TableCaption className="sr-only">Assigned LMS roles. Demo data.</TableCaption>
            <TableHeader>
              <TableRow>
                <TableHead>Role</TableHead>
                <TableHead>Scope</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Assigned</TableHead>
                <TableHead>Assigned by</TableHead>
                <TableHead>Valid until</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {roles.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-muted-foreground">
                    No roles yet.
                  </TableCell>
                </TableRow>
              ) : (
                roles.map((r) => (
                  <TableRow key={r.role}>
                    <TableCell>
                      <span className="font-medium">{ROLES[r.role].label}</span>
                      <span className="block text-xs text-muted-foreground">
                        {ROLES[r.role].description}
                      </span>
                    </TableCell>
                    <TableCell>{r.scope}</TableCell>
                    <TableCell>
                      <RecordStatusPill status={status === 'active' ? 'active' : 'suspended'} />
                    </TableCell>
                    <TableCell>{r.assignedOn}</TableCell>
                    <TableCell>{r.assignedBy}</TableCell>
                    <TableCell>{r.expiresOn ?? 'No end date'}</TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      )}
    </section>
  );
}

function CustomSection({
  values,
  reference: ref,
  onSave,
}: {
  values: Record<string, string>;
  reference: PeopleReference;
  onSave: (next: Record<string, string>) => void;
}) {
  const [editing, setEditing] = React.useState(false);
  const [draft, setDraft] = React.useState(values);
  const fields = ref.userFields.filter((f) => f.visible);
  return (
    <section aria-labelledby="custom-title" className="rounded-2xl border bg-card p-5">
      <div className="mb-4 flex items-center justify-between gap-2">
        <h3 id="custom-title" className="font-semibold">
          Custom fields
        </h3>
        {!editing ? (
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setDraft(values);
              setEditing(true);
            }}
          >
            <Pencil aria-hidden="true" />
            Edit <span className="sr-only">custom fields</span>
          </Button>
        ) : null}
      </div>
      {editing ? (
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            onSave(draft);
            setEditing(false);
          }}
          className="flex flex-col gap-4"
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {fields.map((f) => (
              <AttributeInput
                key={f.key}
                field={f}
                idPrefix="edit-custom-"
                value={draft[`custom.${f.key}`] ?? ''}
                readOnly={!f.editable}
                onChange={(v) => setDraft((d) => ({ ...d, [`custom.${f.key}`]: v }))}
              />
            ))}
          </div>
          <div className="flex gap-2">
            <Button type="submit">Save custom fields</Button>
            <Button type="button" variant="outline" onClick={() => setEditing(false)}>
              Cancel
            </Button>
          </div>
        </form>
      ) : (
        <dl className="grid grid-cols-1 gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
          {fields.map((f) => (
            <div key={f.key} className="flex flex-col gap-0.5">
              <dt className="text-muted-foreground">
                {f.label} <span className="text-xs">({f.defaultLabel})</span>
              </dt>
              <dd className="font-medium">{values[`custom.${f.key}`] || '—'}</dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}

function AuditTable({ entries, name }: { entries: readonly AuditEntry[]; name: string }) {
  const [action, setAction] = React.useState('');
  const [by, setBy] = React.useState('');
  const [from, setFrom] = React.useState('');
  const actions = [...new Set(entries.map((e) => e.action))];
  const admins = [...new Set(entries.map((e) => e.changedBy))];
  const rows = entries
    .filter((e) => !action || e.action === action)
    .filter((e) => !by || e.changedBy === by)
    .filter((e) => !from || e.changedOn >= from);
  return (
    <section
      aria-labelledby="audit-title"
      className="flex flex-col gap-4 rounded-2xl border bg-card p-5"
    >
      <div className="flex flex-col gap-1">
        <h3 id="audit-title" className="font-semibold">
          Audit history
        </h3>
        <p className="text-sm text-muted-foreground">
          Every change to {name}, newest first. Entries cannot be edited or deleted, and never
          contain passwords or tokens.
        </p>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <Field id="audit-action" label="Action" className="w-40">
          {(a) => (
            <NativeSelect {...a} value={action} onChange={(e) => setAction(e.target.value)}>
              <option value="">All actions</option>
              {actions.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </NativeSelect>
          )}
        </Field>
        <Field id="audit-by" label="Changed by" className="w-52">
          {(a) => (
            <NativeSelect {...a} value={by} onChange={(e) => setBy(e.target.value)}>
              <option value="">Anyone</option>
              {admins.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </NativeSelect>
          )}
        </Field>
        <Field id="audit-from" label="From date" className="w-40">
          {(a) => (
            <Input {...a} type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          )}
        </Field>
        <Button
          variant="outline"
          onClick={() =>
            downloadCsv('audit-history-demo.csv', [
              [
                'When',
                'Action',
                'Field',
                'Old value',
                'New value',
                'Changed by',
                'Source',
                'IP',
                'Remarks',
              ],
              ...rows.map((e) => [
                e.changedOn,
                e.action,
                e.field ?? '',
                e.oldValue ?? '',
                e.newValue ?? '',
                e.changedBy,
                e.source,
                e.ip ?? '',
                e.remarks ?? '',
              ]),
            ])
          }
        >
          <Download aria-hidden="true" />
          Export
        </Button>
      </div>
      <div className="overflow-x-auto">
        <Table>
          <TableCaption className="sr-only">Audit history. Demo data.</TableCaption>
          <TableHeader>
            <TableRow>
              <TableHead>When</TableHead>
              <TableHead>Action</TableHead>
              <TableHead>Field</TableHead>
              <TableHead>Old value</TableHead>
              <TableHead>New value</TableHead>
              <TableHead>Changed by</TableHead>
              <TableHead>Source</TableHead>
              <TableHead className="hidden lg:table-cell">Remarks</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((e) => (
              <TableRow key={e.id}>
                <TableCell className="whitespace-nowrap">{e.changedOn}</TableCell>
                <TableCell>{e.action}</TableCell>
                <TableCell>{e.field ?? '—'}</TableCell>
                <TableCell className="text-muted-foreground">{e.oldValue ?? '—'}</TableCell>
                <TableCell>{e.newValue ?? '—'}</TableCell>
                <TableCell>{e.changedBy}</TableCell>
                <TableCell>
                  {e.source}
                  {e.ip ? (
                    <span className="block text-xs text-muted-foreground">{e.ip}</span>
                  ) : null}
                </TableCell>
                <TableCell className="hidden text-muted-foreground lg:table-cell">
                  {e.remarks ?? '—'}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </section>
  );
}
