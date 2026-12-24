'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  KeyRound,
  Pencil,
  Plus,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { useDemoNotice } from '@/features/demo-screens/demo-table';
import { Field, NativeSelect } from './form-bits';
import { AttributeInput, orgOptions, orgPath } from './organization-manager';
import { ROLES, SCOPES, STEPS, fullName, nameOf } from './shared';
import type { LmsRole, PeopleReference, Person, RoleAssignment } from './types';

/*
 * Create user: the PSD's six-step wizard (§7) plus a review. Step 1 creates a Draft record (here: a notice only);
 * activation is a separate, checked action. Admins never type a password: people set their own through a
 * single-use invitation link, or sign in with SSO (Security guidelines §4.3, §7.2; D-083). Demo: nothing is saved
 * (D-156 Needs decision).
 */

type StepId = (typeof STEPS)[number]['id'] | 'review';

export type UserDraft = {
  firstName: string;
  lastName: string;
  username: string;
  signIn: 'invitation' | 'sso';
  email: string;
  phoneCode: string;
  phone: string;
  hireDate: string;
  managerId: string;
  branchId: string;
  organizationId: string;
  departmentId: string;
  jobRoleId: string;
  jobTitleId: string;
  userTypeId: string;
  costCenterOverride: boolean;
  costCenter: string;
  employeeId: string;
  employeeNumber: string;
  employmentType: string;
  employmentStatus: string;
  employmentStart: string;
  employmentEnd: string;
  location: string;
  workLocation: string;
  timeZone: string;
  language: string;
  country: string;
  line1: string;
  line2: string;
  city: string;
  state: string;
  addressCountry: string;
  postalCode: string;
  alternateEmail: string;
  alternatePhone: string;
  workPhone: string;
  primaryContact: 'email' | 'phone';
  roles: RoleAssignment[];
  custom: Record<string, string>;
};

const EMPTY: UserDraft = {
  firstName: '',
  lastName: '',
  username: '',
  signIn: 'invitation',
  email: '',
  phoneCode: '+91',
  phone: '',
  hireDate: '',
  managerId: '',
  branchId: '',
  organizationId: '',
  departmentId: '',
  jobRoleId: '',
  jobTitleId: '',
  userTypeId: '',
  costCenterOverride: false,
  costCenter: '',
  employeeId: '',
  employeeNumber: '',
  employmentType: '',
  employmentStatus: 'Working',
  employmentStart: '',
  employmentEnd: '',
  location: '',
  workLocation: '',
  timeZone: 'Asia/Kolkata',
  language: 'English',
  country: 'India',
  line1: '',
  line2: '',
  city: '',
  state: '',
  addressCountry: 'India',
  postalCode: '',
  alternateEmail: '',
  alternatePhone: '',
  workPhone: '',
  primaryContact: 'email',
  roles: [
    {
      role: 'learner',
      scope: 'Whole organisation',
      assignedOn: '2026-12-24',
      assignedBy: 'You (Demo)',
      expiresOn: null,
    },
  ],
  custom: {},
};

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE = /^[0-9 ]{6,15}$/;
export const TIME_ZONES = [
  'Asia/Kolkata',
  'Asia/Dubai',
  'Europe/London',
  'America/New_York',
  'UTC',
];
export const LANGUAGES = ['English', 'Hindi', 'Tamil', 'Marathi'];
export const COUNTRIES = ['India', 'United Arab Emirates', 'United Kingdom', 'United States'];

type Errors = Partial<Record<keyof UserDraft | string, string>>;

export function validateStep(
  step: StepId,
  d: UserDraft,
  ref: PeopleReference,
  people: readonly Person[],
): Errors {
  const e: Errors = {};
  if (step === 'basic') {
    if (!d.firstName.trim()) e.firstName = 'Enter the first name.';
    if (!d.lastName.trim()) e.lastName = 'Enter the last name.';
    if (!d.username.trim()) e.username = 'Enter a username.';
    else if (!/^[a-z0-9._-]{3,40}$/.test(d.username))
      e.username = 'Use 3–40 lower-case letters, digits, dots, hyphens or underscores.';
    else if (people.some((p) => p.username === d.username))
      e.username = `${d.username} is taken. Usernames must be unique.`;
    if (!d.email.trim()) e.email = 'Enter the contact email. The invitation is sent there.';
    else if (!EMAIL.test(d.email)) e.email = 'Enter an email like name@company.com.';
    if (d.phone && !PHONE.test(d.phone))
      e.phone = 'Use 6–15 digits; the country code is chosen separately.';
    if (!d.branchId) e.branchId = 'Choose a business branch.';
  }
  if (step === 'profile') {
    if (!d.organizationId) e.organizationId = 'Choose an organization.';
    else {
      const org = ref.organizations.find((o) => o.id === d.organizationId);
      if (org && org.branchId !== d.branchId)
        e.organizationId = `${org.name} belongs to another business branch. Choose one in ${nameOf(ref.branches, d.branchId)}.`;
    }
  }
  if (step === 'additional') {
    if (d.employeeId && people.some((p) => p.employeeId === d.employeeId))
      e.employeeId = `Employee ID ${d.employeeId} already belongs to someone else.`;
    if (d.employmentStart && d.employmentEnd && d.employmentEnd < d.employmentStart)
      e.employmentEnd = 'The end date cannot be before the start date.';
  }
  if (step === 'communication') {
    if (d.alternateEmail && !EMAIL.test(d.alternateEmail))
      e.alternateEmail = 'Enter a valid email.';
    if (d.alternatePhone && !PHONE.test(d.alternatePhone)) e.alternatePhone = 'Use 6–15 digits.';
    if (d.workPhone && !PHONE.test(d.workPhone)) e.workPhone = 'Use 6–15 digits.';
    if (d.addressCountry === 'India' && d.postalCode && !/^\d{6}$/.test(d.postalCode))
      e.postalCode = 'Indian PIN codes have 6 digits.';
  }
  if (step === 'roles') {
    if (d.roles.length === 0) e.roles = 'Give at least one role, usually Learner.';
    d.roles.forEach((r, i) => {
      if (ROLES[r.role].scope === 'branch' && r.scope === 'Whole organisation')
        e[`role-${i}`] = `${ROLES[r.role].label} works on a site. Choose a site.`;
      if (ROLES[r.role].scope === 'tenant' && r.scope !== 'Whole organisation')
        e[`role-${i}`] = `${ROLES[r.role].label} always covers the whole organisation.`;
    });
  }
  if (step === 'custom') {
    ref.userFields
      .filter((f) => f.visible && f.mandatory)
      .forEach((f) => {
        if (!(d.custom[f.key] ?? '').trim())
          e[`custom-${f.key}`] = `Enter ${f.label.toLowerCase()}.`;
      });
  }
  return e;
}

export function UserWizard({
  reference: ref,
  people,
}: {
  reference: PeopleReference;
  people: readonly Person[];
}) {
  const [d, setD] = React.useState<UserDraft>(EMPTY);
  const [step, setStep] = React.useState<StepId>('basic');
  const [done, setDone] = React.useState<Set<StepId>>(new Set());
  const [errors, setErrors] = React.useState<Errors>({});
  const [draftSaved, setDraftSaved] = React.useState(false);
  const [activated, setActivated] = React.useState(false);
  const headingRef = React.useRef<HTMLHeadingElement>(null);
  const firstRender = React.useRef(true);
  const { notice, show } = useDemoNotice();
  const set = (p: Partial<UserDraft>) => setD((x) => ({ ...x, ...p }));

  React.useEffect(() => {
    // Move focus to the new step's heading (WCAG 2.4.3); not on the first render.
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    headingRef.current?.focus();
  }, [step, activated]);

  const index = step === 'review' ? STEPS.length : STEPS.findIndex((s) => s.id === step);

  function go(to: StepId) {
    setErrors({});
    setStep(to);
  }

  function continueFrom(current: StepId) {
    const e = validateStep(current, d, ref, people);
    setErrors(e);
    const first = Object.keys(e)[0];
    if (first) {
      document.getElementById(`u-${first}`)?.focus();
      show(null);
      return;
    }
    setDone((s) => new Set(s).add(current));
    if (current === 'basic' && !draftSaved) {
      setDraftSaved(true);
      show(
        `Draft user created for ${d.firstName} ${d.lastName}. They cannot sign in until you activate them. Demo: nothing is saved.`,
      );
    } else show(null);
    const next = index + 1 < STEPS.length ? STEPS[index + 1]!.id : 'review';
    go(next);
  }

  const duplicates = people.filter(
    (p) =>
      (d.email && p.email.toLowerCase() === d.email.trim().toLowerCase()) ||
      (d.employeeId && p.employeeId === d.employeeId) ||
      (d.firstName &&
        d.lastName &&
        p.firstName.toLowerCase() === d.firstName.trim().toLowerCase() &&
        p.lastName.toLowerCase().startsWith(d.lastName.trim().toLowerCase())),
  );

  if (activated) {
    return (
      <section
        aria-labelledby="done-title"
        className="mx-auto flex max-w-xl flex-col items-center gap-4 rounded-2xl border bg-card p-8 text-center"
      >
        <CheckCircle2 aria-hidden="true" className="size-12 text-success" />
        <h2
          id="done-title"
          ref={headingRef}
          tabIndex={-1}
          className="text-xl font-semibold outline-none"
        >
          {d.firstName} {d.lastName} is active
        </h2>
        <p className="text-sm text-muted-foreground">
          {d.signIn === 'invitation'
            ? `An invitation goes to ${d.email} with a single-use link to set their own password. It expires in 7 days.`
            : 'They sign in with your company single sign-on.'}{' '}
          Their roles apply from now on and the activation is recorded in the audit log.
        </p>
        <p className="rounded-lg bg-info-subtle px-3 py-2 text-sm text-info">
          Demo: no account was created and no email was sent.
        </p>
        <div className="flex flex-wrap justify-center gap-2">
          <Button asChild variant="outline">
            <Link href="/admin/people">Back to the directory</Link>
          </Button>
          <Button
            onClick={() => {
              setD(EMPTY);
              setDone(new Set());
              setDraftSaved(false);
              setActivated(false);
              setStep('basic');
            }}
          >
            <Plus aria-hidden="true" />
            Create another user
          </Button>
        </div>
      </section>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[15rem_minmax(0,1fr)]">
      <nav aria-label="Create user steps" className="lg:sticky lg:top-24 lg:self-start">
        <p className="mb-2 text-sm text-muted-foreground" aria-live="polite">
          {step === 'review' ? 'Review' : `Step ${index + 1} of ${STEPS.length}`}
        </p>
        <div
          className="mb-3 h-1.5 rounded-full bg-muted"
          role="progressbar"
          aria-label="Steps completed"
          aria-valuemin={0}
          aria-valuemax={STEPS.length}
          aria-valuenow={done.size}
        >
          <div
            className="h-1.5 rounded-full bg-primary transition-[width]"
            style={{ width: `${(done.size / STEPS.length) * 100}%` }}
          />
        </div>
        <ol className="flex gap-1 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible">
          {[...STEPS, { id: 'review' as const, label: 'Review and activate' }].map((s, i) => {
            const current = s.id === step;
            const complete = done.has(s.id);
            const reachable =
              complete ||
              current ||
              i <= Math.max(...[...done].map((x) => STEPS.findIndex((y) => y.id === x)), -1) + 1;
            return (
              <li key={s.id} className="shrink-0">
                <button
                  type="button"
                  disabled={!reachable}
                  aria-current={current ? 'step' : undefined}
                  onClick={() => go(s.id)}
                  className={cn(
                    'flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50',
                    current ? 'bg-primary/10 font-semibold text-primary' : 'hover:bg-muted',
                  )}
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      'flex size-6 shrink-0 items-center justify-center rounded-full border text-xs',
                      complete && 'border-success bg-success text-[var(--vl-color-on-primary)]',
                      current && !complete && 'border-primary text-primary',
                    )}
                  >
                    {complete ? <Check className="size-3.5" /> : i + 1}
                  </span>
                  <span className="whitespace-nowrap">{s.label}</span>
                  {complete ? <span className="sr-only">(completed)</span> : null}
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (step !== 'review') continueFrom(step);
        }}
        className="flex min-w-0 flex-col gap-5 rounded-2xl border bg-card p-5 sm:p-6"
      >
        <div className="flex flex-col gap-1">
          <h2 ref={headingRef} tabIndex={-1} className="text-lg font-semibold outline-none">
            {step === 'review' ? 'Review and activate' : STEPS[index]!.label}
          </h2>
          <p className="text-sm text-muted-foreground">
            {step === 'review'
              ? 'Check everything once. Activation is a separate step: the user stays Draft until you activate.'
              : 'Fields marked * are required.'}
          </p>
        </div>
        {notice}
        {Object.keys(errors).length > 0 ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-danger/40 bg-danger-subtle px-3 py-2 text-sm text-danger"
          >
            <AlertTriangle aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            {Object.keys(errors).length === 1
              ? 'One field needs attention.'
              : `${Object.keys(errors).length} fields need attention.`}
          </div>
        ) : null}

        {step === 'basic' ? (
          <BasicStep
            d={d}
            set={set}
            errors={errors}
            ref_={ref}
            people={people}
            duplicates={duplicates}
          />
        ) : step === 'profile' ? (
          <ProfileStep d={d} set={set} errors={errors} ref_={ref} />
        ) : step === 'additional' ? (
          <AdditionalStep d={d} set={set} errors={errors} />
        ) : step === 'communication' ? (
          <CommunicationStep d={d} set={set} errors={errors} />
        ) : step === 'roles' ? (
          <RolesStep d={d} set={set} errors={errors} />
        ) : step === 'custom' ? (
          <CustomStep d={d} set={set} errors={errors} ref_={ref} />
        ) : (
          <Review d={d} ref_={ref} people={people} onEdit={go} />
        )}

        <div className="flex flex-col-reverse gap-2 border-t pt-4 sm:flex-row sm:items-center">
          <Button asChild variant="ghost" className="sm:mr-auto">
            <Link href="/admin/people">Cancel</Link>
          </Button>
          {index > 0 ? (
            <Button
              type="button"
              variant="outline"
              onClick={() => go(step === 'review' ? 'custom' : STEPS[index - 1]!.id)}
            >
              <ArrowLeft aria-hidden="true" />
              Back
            </Button>
          ) : null}
          {draftSaved || step === 'basic' ? (
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                const e = validateStep('basic', d, ref, people);
                if (Object.keys(e).length) {
                  setStep('basic');
                  setErrors(e);
                  return;
                }
                setDraftSaved(true);
                show(
                  `Saved as Draft. You can finish ${d.firstName}’s profile later from the directory. Demo: nothing is saved.`,
                );
              }}
            >
              Save as draft
            </Button>
          ) : null}
          {step === 'review' ? (
            <ActivateButton
              d={d}
              ref_={ref}
              people={people}
              onActivated={() => setActivated(true)}
            />
          ) : (
            <Button type="submit">
              {step === 'custom' ? 'Save and review' : 'Save and continue'}
              <ArrowRight aria-hidden="true" />
            </Button>
          )}
        </div>
      </form>
    </div>
  );
}

type StepProps = {
  d: UserDraft;
  set: (p: Partial<UserDraft>) => void;
  errors: Errors;
};

const grid = 'grid grid-cols-1 gap-4 sm:grid-cols-2';

function TextField({
  name,
  label,
  d,
  set,
  errors,
  required,
  hint,
  type = 'text',
  autoComplete,
  className,
  maxLength = 100,
}: StepProps & {
  name: keyof UserDraft;
  label: string;
  required?: boolean;
  hint?: React.ReactNode;
  type?: string;
  autoComplete?: string;
  className?: string;
  maxLength?: number;
}) {
  return (
    <Field
      id={`u-${name}`}
      label={label}
      required={required}
      hint={hint}
      error={errors[name]}
      className={className}
    >
      {(a) => (
        <Input
          {...a}
          type={type}
          autoComplete={autoComplete}
          maxLength={maxLength}
          value={String(d[name] ?? '')}
          onChange={(e) => set({ [name]: e.target.value } as Partial<UserDraft>)}
        />
      )}
    </Field>
  );
}

function BasicStep({
  d,
  set,
  errors,
  ref_: ref,
  people,
  duplicates,
}: StepProps & {
  ref_: PeopleReference;
  people: readonly Person[];
  duplicates: readonly Person[];
}) {
  const [managerQuery, setManagerQuery] = React.useState('');
  const manager = people.find((p) => p.id === d.managerId);
  const matches = managerQuery.trim()
    ? people
        .filter((p) => p.status === 'active')
        .filter((p) =>
          `${fullName(p)} ${p.username}`.toLowerCase().includes(managerQuery.trim().toLowerCase()),
        )
        .slice(0, 5)
    : [];
  const p = { d, set, errors };
  return (
    <div className="flex flex-col gap-5">
      <div className={grid}>
        <TextField {...p} name="firstName" label="First name" required autoComplete="off" />
        <TextField {...p} name="lastName" label="Last name" required autoComplete="off" />
        <Field
          id="u-username"
          label="Username"
          required
          error={errors.username}
          hint="Used to sign in. Cannot be changed after activation."
        >
          {(a) => (
            <div className="flex gap-2">
              <Input
                {...a}
                value={d.username}
                maxLength={40}
                autoComplete="off"
                onChange={(e) => set({ username: e.target.value.toLowerCase() })}
              />
              <Button
                type="button"
                variant="outline"
                disabled={!d.firstName || !d.lastName}
                onClick={() =>
                  set({
                    username: `${d.firstName}.${d.lastName}`
                      .toLowerCase()
                      .normalize('NFKD')
                      .replace(/[^a-z0-9.]/g, ''),
                  })
                }
              >
                Suggest
              </Button>
            </div>
          )}
        </Field>
        <TextField
          {...p}
          name="email"
          label="Contact email"
          type="email"
          required
          autoComplete="off"
        />
        <Field
          id="u-phone"
          label="Contact number"
          error={errors.phone}
          hint="Country code, then the number."
        >
          {(a) => (
            <div className="flex gap-2">
              <label htmlFor="u-phoneCode" className="sr-only">
                Country code
              </label>
              <NativeSelect
                id="u-phoneCode"
                value={d.phoneCode}
                onChange={(e) => set({ phoneCode: e.target.value })}
                className="w-24"
              >
                {['+91', '+971', '+44', '+1'].map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </NativeSelect>
              <Input
                {...a}
                type="tel"
                inputMode="tel"
                value={d.phone}
                maxLength={15}
                onChange={(e) => set({ phone: e.target.value })}
              />
            </div>
          )}
        </Field>
        <TextField
          {...p}
          name="hireDate"
          label="Hire date"
          type="date"
          hint="Shown in Asia/Kolkata time."
        />
        <Field
          id="u-branchId"
          label="Business branch"
          required
          error={errors.branchId}
          hint="Internal, partner, customer… Only active branches are offered."
        >
          {(a) => (
            <NativeSelect
              {...a}
              value={d.branchId}
              onChange={(e) => set({ branchId: e.target.value, organizationId: '' })}
            >
              <option value="">Choose…</option>
              {ref.branches
                .filter((b) => b.status === 'active')
                .map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
            </NativeSelect>
          )}
        </Field>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="u-manager" className="text-sm font-medium">
            Manager
          </label>
          {manager ? (
            <div className="flex items-center justify-between gap-2 rounded-md border px-3 py-1.5 text-sm">
              <span>
                {fullName(manager)}{' '}
                <span className="text-muted-foreground">({manager.username})</span>
              </span>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => set({ managerId: '' })}
                aria-label={`Remove manager ${fullName(manager)}`}
              >
                Change
              </Button>
            </div>
          ) : (
            <>
              <Input
                id="u-manager"
                type="search"
                placeholder="Search active people"
                value={managerQuery}
                aria-describedby="u-manager-hint"
                onChange={(e) => setManagerQuery(e.target.value)}
              />
              <span id="u-manager-hint" className="text-xs text-muted-foreground">
                Type a name, then choose from the list.
              </span>
              {matches.length ? (
                <ul aria-label="Matching people" className="flex flex-col rounded-md border">
                  {matches.map((m) => (
                    <li key={m.id}>
                      <button
                        type="button"
                        className="w-full px-3 py-1.5 text-left text-sm hover:bg-muted focus-visible:bg-muted focus-visible:outline-none"
                        onClick={() => {
                          set({ managerId: m.id });
                          setManagerQuery('');
                        }}
                      >
                        {fullName(m)}{' '}
                        <span className="text-muted-foreground">
                          · {nameOf(ref.jobTitles, m.jobTitleId)}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </>
          )}
        </div>
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-medium">How they sign in</legend>
        {(
          [
            [
              'invitation',
              'Invitation email',
              'They get a single-use link and set their own password. Recommended.',
            ],
            [
              'sso',
              'Company single sign-on (SSO)',
              'No VacheLearn password; your identity provider signs them in.',
            ],
          ] as const
        ).map(([v, label, help]) => (
          <label
            key={v}
            className={cn(
              'flex cursor-pointer items-start gap-3 rounded-lg border p-3 text-sm',
              d.signIn === v && 'border-primary bg-primary/5',
            )}
          >
            <input
              type="radio"
              name="signIn"
              value={v}
              checked={d.signIn === v}
              onChange={() => set({ signIn: v })}
              className="mt-0.5 size-4 accent-[var(--vl-color-primary)]"
            />
            <span>
              <span className="font-medium">{label}</span>
              <span className="block text-muted-foreground">{help}</span>
            </span>
          </label>
        ))}
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <KeyRound aria-hidden="true" className="size-3.5" />
          Admins never type or see a user&apos;s password, and passwords are never written to the
          audit log.
        </p>
      </fieldset>

      {duplicates.length ? (
        <div
          role="status"
          className="rounded-lg border border-warning/50 bg-warning-subtle p-3 text-sm"
        >
          <p className="flex items-center gap-2 font-medium text-warning">
            <AlertTriangle aria-hidden="true" className="size-4" />
            This may be someone who already has an account
          </p>
          <ul className="mt-2 flex flex-col gap-1">
            {duplicates.slice(0, 3).map((p) => (
              <li key={p.id}>
                <Link
                  href={`/admin/people/${p.id}`}
                  className="font-medium text-primary underline-offset-4 hover:underline"
                >
                  {fullName(p)}
                </Link>{' '}
                <span className="text-muted-foreground">
                  · {p.email} · {p.employeeId} · {p.status}
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-muted-foreground">
            Matched on email, employee ID or name. Open the existing record instead of creating a
            duplicate.
          </p>
        </div>
      ) : null}
    </div>
  );
}

function ProfileStep({ d, set, errors, ref_: ref }: StepProps & { ref_: PeopleReference }) {
  const orgs = orgOptions(ref.organizations).filter(
    ({ org }) => org.branchId === d.branchId && org.status === 'active',
  );
  const org = ref.organizations.find((o) => o.id === d.organizationId);
  const pick = (
    name: 'departmentId' | 'jobRoleId' | 'jobTitleId' | 'userTypeId',
    label: string,
    list: PeopleReference['departments'],
  ) => (
    <Field
      id={`u-${name}`}
      label={label}
      hint="Only active values are offered."
      error={errors[name]}
    >
      {(a) => (
        <NativeSelect {...a} value={d[name]} onChange={(e) => set({ [name]: e.target.value })}>
          <option value="">Not set</option>
          {list
            .filter((x) => x.status === 'active')
            .map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
        </NativeSelect>
      )}
    </Field>
  );
  return (
    <div className="flex flex-col gap-4">
      <p className="rounded-lg bg-muted px-3 py-2 text-sm text-muted-foreground">
        Usually filled by your HR system. Fields your HR system owns are locked on existing people.
      </p>
      <Field
        id="u-organizationId"
        label="Organization"
        required
        error={errors.organizationId}
        hint={
          d.branchId
            ? `Organizations in ${nameOf(ref.branches, d.branchId)}, shown as a hierarchy.`
            : 'Choose a business branch in step 1 first.'
        }
      >
        {(a) => (
          <NativeSelect
            {...a}
            value={d.organizationId}
            onChange={(e) => {
              const o = ref.organizations.find((x) => x.id === e.target.value);
              set({
                organizationId: e.target.value,
                costCenter: d.costCenterOverride ? d.costCenter : (o?.costCenter ?? ''),
              });
            }}
          >
            <option value="">Choose…</option>
            {orgs.map(({ org: o, depth }) => (
              <option key={o.id} value={o.id}>
                {'  '.repeat(depth)}
                {depth ? '└ ' : ''}
                {o.name} ({o.code})
              </option>
            ))}
          </NativeSelect>
        )}
      </Field>
      {org ? (
        <p className="-mt-2 text-xs text-muted-foreground">{orgPath(ref.organizations, org.id)}</p>
      ) : null}
      <div className={grid}>
        {pick('departmentId', 'Department', ref.departments)}
        {pick('jobRoleId', 'Job role', ref.jobRoles)}
        {pick('jobTitleId', 'Job title', ref.jobTitles)}
        {pick('userTypeId', 'User type', ref.userTypes)}
      </div>
      <Field
        id="u-costCenter"
        label="Cost center"
        hint={d.costCenterOverride ? 'Overridden for this person.' : 'Taken from the organization.'}
      >
        {(a) => (
          <Input
            {...a}
            value={d.costCenterOverride ? d.costCenter : (org?.costCenter ?? '')}
            readOnly={!d.costCenterOverride}
            className="font-mono"
            onChange={(e) => set({ costCenter: e.target.value })}
          />
        )}
      </Field>
      <label className="-mt-2 flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={d.costCenterOverride}
          onChange={(e) =>
            set({ costCenterOverride: e.target.checked, costCenter: org?.costCenter ?? '' })
          }
          className="size-4 accent-[var(--vl-color-primary)]"
        />
        Use a different cost center for this person
      </label>
    </div>
  );
}

function AdditionalStep(p: StepProps) {
  const { d, set, errors } = p;
  const sel = (name: keyof UserDraft, label: string, options: readonly string[]) => (
    <Field id={`u-${name}`} label={label} error={errors[name]}>
      {(a) => (
        <NativeSelect
          {...a}
          value={String(d[name])}
          onChange={(e) => set({ [name]: e.target.value } as Partial<UserDraft>)}
        >
          <option value="">Not set</option>
          {options.map((o) => (
            <option key={o}>{o}</option>
          ))}
        </NativeSelect>
      )}
    </Field>
  );
  return (
    <div className="flex flex-col gap-4">
      <div className={grid}>
        <TextField
          {...p}
          name="employeeId"
          label="Employee ID"
          hint="Unique in your organisation."
          maxLength={30}
        />
        <TextField {...p} name="employeeNumber" label="Employee number" maxLength={30} />
        {sel('employmentType', 'Employment type', [
          'Permanent',
          'Fixed-term',
          'Temporary',
          'Apprentice',
        ])}
        {sel('employmentStatus', 'Employment status', ['Working', 'On leave', 'Notice period'])}
        <TextField {...p} name="employmentStart" label="Employment start date" type="date" />
        <TextField {...p} name="employmentEnd" label="Employment end date" type="date" />
        <TextField {...p} name="location" label="Location" />
        <TextField {...p} name="workLocation" label="Work location" hint="Building, line or bay." />
        {sel('timeZone', 'Time zone', TIME_ZONES)}
        {sel('language', 'Preferred language', LANGUAGES)}
        {sel('country', 'Country of employment', COUNTRIES)}
      </div>
      <p className="text-xs text-muted-foreground">
        Employment status is HR information. It is not the account status (Draft, Active,
        Suspended).
      </p>
    </div>
  );
}

function CommunicationStep(p: StepProps) {
  const { d, set } = p;
  return (
    <div className="flex flex-col gap-6">
      <p className="flex items-start gap-2 rounded-lg bg-muted px-3 py-2 text-sm text-muted-foreground">
        <ShieldAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
        Personal information. Only admins with access to contact details see it, masked until they
        choose to show it, and every change is audited.
      </p>
      <fieldset className="flex flex-col gap-4">
        <legend className="mb-2 text-sm font-semibold">Address</legend>
        <div className={grid}>
          <TextField
            {...p}
            name="line1"
            label="Address line 1"
            autoComplete="off"
            className="sm:col-span-2"
          />
          <TextField
            {...p}
            name="line2"
            label="Address line 2"
            autoComplete="off"
            className="sm:col-span-2"
          />
          <TextField {...p} name="city" label="City" />
          <TextField {...p} name="state" label="State / province" />
          <Field id="u-addressCountry" label="Country">
            {(a) => (
              <NativeSelect
                {...a}
                value={d.addressCountry}
                onChange={(e) => set({ addressCountry: e.target.value })}
              >
                {COUNTRIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </NativeSelect>
            )}
          </Field>
          <TextField
            {...p}
            name="postalCode"
            label={
              d.addressCountry === 'India'
                ? 'PIN code'
                : d.addressCountry === 'United States'
                  ? 'ZIP code'
                  : 'Postal code'
            }
            maxLength={10}
          />
        </div>
      </fieldset>
      <fieldset className="flex flex-col gap-4">
        <legend className="mb-2 text-sm font-semibold">Contact</legend>
        <div className={grid}>
          <Field id="u-emailRO" label="Contact email" hint="From step 1.">
            {(a) => <Input {...a} value={d.email} readOnly />}
          </Field>
          <TextField {...p} name="alternateEmail" label="Alternate email" type="email" />
          <Field id="u-phoneRO" label="Contact number" hint="From step 1.">
            {(a) => <Input {...a} value={d.phone ? `${d.phoneCode} ${d.phone}` : ''} readOnly />}
          </Field>
          <TextField
            {...p}
            name="alternatePhone"
            label="Alternate contact number"
            type="tel"
            maxLength={15}
          />
          <TextField {...p} name="workPhone" label="Work phone" type="tel" maxLength={15} />
        </div>
        <fieldset>
          <legend className="mb-1.5 text-sm font-medium">Primary contact</legend>
          <div className="flex gap-4">
            {(
              [
                ['email', 'Email'],
                ['phone', 'Phone'],
              ] as const
            ).map(([v, label]) => (
              <label key={v} className="flex items-center gap-2 text-sm">
                <input
                  type="radio"
                  name="primaryContact"
                  checked={d.primaryContact === v}
                  onChange={() => set({ primaryContact: v })}
                  className="size-4 accent-[var(--vl-color-primary)]"
                />
                {label}
              </label>
            ))}
          </div>
        </fieldset>
      </fieldset>
    </div>
  );
}

export function RoleEditor({
  roles,
  onChange,
  errors,
  self = false,
}: {
  roles: RoleAssignment[];
  onChange: (r: RoleAssignment[]) => void;
  errors: Errors;
  self?: boolean;
}) {
  const [announce, setAnnounce] = React.useState('');
  const available = (Object.keys(ROLES) as LmsRole[]).filter(
    (r) => !roles.some((x) => x.role === r),
  );
  return (
    <div className="flex flex-col gap-5">
      <p className="rounded-lg bg-muted px-3 py-2 text-sm text-muted-foreground">
        LMS roles decide what someone can do in VacheLearn. They are separate from the job role in
        their profile: a Machine Operator job role grants nothing.
      </p>
      {errors.roles ? (
        <p id="u-roles" tabIndex={-1} className="text-sm font-medium text-danger">
          {errors.roles}
        </p>
      ) : null}
      <section aria-labelledby="assigned-roles" className="flex flex-col gap-2">
        <h3 id="assigned-roles" className="text-sm font-semibold">
          Assigned roles ({roles.length})
        </h3>
        <ul className="flex flex-col gap-2">
          {roles.map((r, i) => {
            const meta = ROLES[r.role];
            const err = errors[`role-${i}`];
            return (
              <li
                key={r.role}
                className="flex flex-col gap-3 rounded-lg border p-3 sm:flex-row sm:items-start"
              >
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <p className="flex flex-wrap items-center gap-2 font-medium">
                    {meta.label}
                    {meta.privileged ? (
                      <span className="rounded-full bg-warning-subtle px-2 py-0.5 text-xs font-medium text-warning">
                        Admin access
                      </span>
                    ) : null}
                  </p>
                  <p className="text-xs text-muted-foreground">{meta.description}</p>
                  <p className="text-xs text-muted-foreground">
                    Assigned {r.assignedOn} by {r.assignedBy}
                  </p>
                  {r.role === 'tenant_admin' ? (
                    <p className="text-xs font-medium text-warning">
                      A second Tenant Admin must approve this before it takes effect.
                    </p>
                  ) : null}
                </div>
                <div className="flex flex-wrap items-end gap-2">
                  <Field id={`u-role-${i}`} label="Scope" error={err} className="w-44">
                    {(a) => (
                      <NativeSelect
                        {...a}
                        value={r.scope}
                        disabled={meta.scope === 'tenant'}
                        onChange={(e) =>
                          onChange(
                            roles.map((x, j) => (j === i ? { ...x, scope: e.target.value } : x)),
                          )
                        }
                      >
                        {SCOPES.filter(
                          (s) => meta.scope !== 'branch' || s !== 'Whole organisation',
                        ).map((s) => (
                          <option key={s}>{s}</option>
                        ))}
                        {meta.scope === 'branch' && r.scope === 'Whole organisation' ? (
                          <option>Whole organisation</option>
                        ) : null}
                      </NativeSelect>
                    )}
                  </Field>
                  <Field id={`u-role-exp-${i}`} label="Valid until" className="w-40">
                    {(a) => (
                      <Input
                        {...a}
                        type="date"
                        value={r.expiresOn ?? ''}
                        onChange={(e) =>
                          onChange(
                            roles.map((x, j) =>
                              j === i ? { ...x, expiresOn: e.target.value || null } : x,
                            ),
                          )
                        }
                      />
                    )}
                  </Field>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Remove ${meta.label}`}
                    onClick={() => {
                      onChange(roles.filter((_, j) => j !== i));
                      setAnnounce(`${meta.label} removed. Its access stops at once.`);
                    }}
                  >
                    <Trash2 aria-hidden="true" />
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      </section>
      <section aria-labelledby="available-roles" className="flex flex-col gap-2">
        <h3 id="available-roles" className="text-sm font-semibold">
          Available roles
        </h3>
        {self ? (
          <p className="text-sm text-muted-foreground">You cannot change your own admin roles.</p>
        ) : (
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {available.map((role) => (
              <li
                key={role}
                className="flex items-start justify-between gap-3 rounded-lg border p-3"
              >
                <div className="flex flex-col gap-0.5">
                  <span className="text-sm font-medium">{ROLES[role].label}</span>
                  <span className="text-xs text-muted-foreground">{ROLES[role].description}</span>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  aria-label={`Add ${ROLES[role].label}`}
                  onClick={() => {
                    onChange([
                      ...roles,
                      {
                        role,
                        scope: ROLES[role].scope === 'branch' ? 'Pune site' : 'Whole organisation',
                        assignedOn: '2026-12-24',
                        assignedBy: 'You (Demo)',
                        expiresOn: null,
                      },
                    ]);
                    setAnnounce(`${ROLES[role].label} added.`);
                  }}
                >
                  <Plus aria-hidden="true" />
                  Add
                </Button>
              </li>
            ))}
          </ul>
        )}
        <p className="text-xs text-muted-foreground">
          Platform roles are not offered here: only VacheLearn platform staff grant them. Each role
          works only inside your organisation.
        </p>
      </section>
      <p className="sr-only" role="status">
        {announce}
      </p>
    </div>
  );
}

function RolesStep({ d, set, errors }: StepProps) {
  return <RoleEditor roles={d.roles} onChange={(roles) => set({ roles })} errors={errors} />;
}

function CustomStep({ d, set, errors, ref_: ref }: StepProps & { ref_: PeopleReference }) {
  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">
        Your organisation&apos;s own fields. Labels are set in{' '}
        <Link
          href="/admin/people-setup/custom-fields"
          className="text-primary underline-offset-4 hover:underline"
        >
          People setup › Custom fields
        </Link>
        .
      </p>
      <div className={grid}>
        {ref.userFields
          .filter((f) => f.visible)
          .map((f) => (
            <AttributeInput
              key={f.key}
              field={f}
              idPrefix="u-custom-"
              value={d.custom[f.key] ?? ''}
              error={errors[`custom-${f.key}`]}
              onChange={(v) => set({ custom: { ...d.custom, [f.key]: v } })}
            />
          ))}
      </div>
    </div>
  );
}

function Review({
  d,
  ref_: ref,
  people,
  onEdit,
}: {
  d: UserDraft;
  ref_: PeopleReference;
  people: readonly Person[];
  onEdit: (s: StepId) => void;
}) {
  const org = ref.organizations.find((o) => o.id === d.organizationId);
  const sections: { id: StepId; label: string; rows: [string, string][] }[] = [
    {
      id: 'basic',
      label: 'Basic information',
      rows: [
        ['Name', `${d.firstName} ${d.lastName}`],
        ['Username', d.username],
        ['Sign-in', d.signIn === 'sso' ? 'Single sign-on' : 'Invitation email'],
        ['Contact email', d.email],
        ['Contact number', d.phone ? `${d.phoneCode} ${d.phone}` : '—'],
        ['Hire date', d.hireDate || '—'],
        ['Manager', d.managerId ? fullName(people.find((p) => p.id === d.managerId)!) : '—'],
        ['Business branch', nameOf(ref.branches, d.branchId)],
      ],
    },
    {
      id: 'profile',
      label: 'Profile information',
      rows: [
        ['Organization', org ? orgPath(ref.organizations, org.id) : '—'],
        ['Department', nameOf(ref.departments, d.departmentId)],
        ['Job role', nameOf(ref.jobRoles, d.jobRoleId)],
        ['Job title', nameOf(ref.jobTitles, d.jobTitleId)],
        ['User type', nameOf(ref.userTypes, d.userTypeId)],
        ['Cost center', (d.costCenterOverride ? d.costCenter : org?.costCenter) || '—'],
      ],
    },
    {
      id: 'additional',
      label: 'Additional information',
      rows: [
        ['Employee ID', d.employeeId || '—'],
        ['Employment', [d.employmentType, d.employmentStatus].filter(Boolean).join(' · ') || '—'],
        ['Dates', [d.employmentStart, d.employmentEnd].filter(Boolean).join(' to ') || '—'],
        ['Location', [d.location, d.workLocation].filter(Boolean).join(' · ') || '—'],
        ['Time zone · language', `${d.timeZone} · ${d.language}`],
      ],
    },
    {
      id: 'communication',
      label: 'Communication',
      rows: [
        [
          'Address',
          [d.line1, d.city, d.state, d.postalCode, d.addressCountry].filter(Boolean).join(', ') ||
            '—',
        ],
        ['Alternate email', d.alternateEmail || '—'],
        ['Work phone', d.workPhone || '—'],
        ['Primary contact', d.primaryContact === 'email' ? 'Email' : 'Phone'],
      ],
    },
    {
      id: 'roles',
      label: 'Roles',
      rows: d.roles.map((r) => [
        ROLES[r.role].label,
        `${r.scope}${r.expiresOn ? ` · until ${r.expiresOn}` : ''}`,
      ]),
    },
    {
      id: 'custom',
      label: 'Custom fields',
      rows: ref.userFields
        .filter((f) => f.visible && d.custom[f.key])
        .map((f) => [f.label, d.custom[f.key]!]),
    },
  ];
  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
      {sections.map((s) => (
        <section key={s.id} aria-labelledby={`rev-${s.id}`} className="rounded-xl border p-4">
          <div className="mb-2 flex items-center justify-between gap-2">
            <h3 id={`rev-${s.id}`} className="text-sm font-semibold">
              {s.label}
            </h3>
            <Button type="button" variant="ghost" size="sm" onClick={() => onEdit(s.id)}>
              <Pencil aria-hidden="true" />
              Edit <span className="sr-only">{s.label}</span>
            </Button>
          </div>
          {s.rows.length ? (
            <dl className="grid grid-cols-[minmax(0,9rem)_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-sm">
              {s.rows.map(([k, v]) => (
                <React.Fragment key={k}>
                  <dt className="text-muted-foreground">{k}</dt>
                  <dd className="break-words">{v}</dd>
                </React.Fragment>
              ))}
            </dl>
          ) : (
            <p className="text-sm text-muted-foreground">Nothing entered.</p>
          )}
        </section>
      ))}
    </div>
  );
}

function ActivateButton({
  d,
  ref_: ref,
  people,
  onActivated,
}: {
  d: UserDraft;
  ref_: PeopleReference;
  people: readonly Person[];
  onActivated: () => void;
}) {
  const [checks, setChecks] = React.useState<{ label: string; ok: boolean }[] | null>(null);
  function run() {
    const stepOk = (s: StepId) => Object.keys(validateStep(s, d, ref, people)).length === 0;
    const list = [
      { label: 'Required information is complete', ok: stepOk('basic') && stepOk('custom') },
      { label: 'Organization belongs to the business branch', ok: stepOk('profile') },
      { label: 'Roles have a valid scope', ok: stepOk('roles') },
      {
        label:
          d.signIn === 'sso'
            ? 'Single sign-on is set up for your organisation'
            : 'Invitation can be sent to the contact email',
        ok: stepOk('basic'),
      },
      {
        label: 'No duplicate username or employee ID',
        ok: stepOk('basic') && stepOk('additional'),
      },
    ];
    setChecks(list);
    if (list.every((c) => c.ok)) onActivated();
  }
  return (
    <>
      <Button type="button" onClick={run}>
        <Check aria-hidden="true" />
        Activate user
      </Button>
      {checks && !checks.every((c) => c.ok) ? (
        <div
          role="alert"
          className="w-full rounded-lg border border-danger/40 bg-danger-subtle p-3 text-sm sm:order-first"
        >
          <p className="font-medium text-danger">The user cannot be activated yet:</p>
          <ul className="mt-1 flex flex-col gap-0.5">
            {checks.map((c) => (
              <li
                key={c.label}
                className={c.ok ? 'text-muted-foreground' : 'font-medium text-danger'}
              >
                {c.ok ? '✓' : '✕'} {c.label}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </>
  );
}
