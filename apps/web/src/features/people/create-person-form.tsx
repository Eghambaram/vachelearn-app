'use client';

import * as React from 'react';
import Link from 'next/link';
import type { TenantRoleKey } from '@vachelearn/contracts';
import { FormField } from '@/components/form-field';
import { InlineAlert } from '@/components/inline-alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { invitationErrorMessage } from '@/features/invitations/messages';
import { createPerson } from '@/lib/api/invitations';
import { getMessages } from '@/lib/i18n';
import { useApiAction } from '@/lib/use-api-action';

// English only for now (D-028); becomes per-request when a second language is added.
const t = getMessages();
const i = t.invitations;
const c = t.createPerson;
const WHOLE = 'whole';
// The API validates again (and lower-cases the address); this only catches typing slips early.
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type FieldName = 'name' | 'email' | 'role' | 'scope';

/**
 * Add a person (D-157). The same granting rules as inviting: a Tenant Admin any role (Tenant Admin only for the whole
 * organisation, Branch Admin only on a branch), a Branch Admin Learner or Instructor on its own branches. No password
 * field: the person sets their own from the emailed link (D-083). The answer is the same whether the address was new
 * or already had an account, so the form never says which. Stays on the page so several people can be added in a row.
 */
export function CreatePersonForm({
  roles,
  scopeOptions,
  wholeOrganisation,
}: {
  roles: readonly TenantRoleKey[];
  scopeOptions: readonly { id: string; label: string }[];
  wholeOrganisation: boolean;
}) {
  const { run, pending, error, done, statusRef } = useApiAction(invitationErrorMessage);
  const formRef = React.useRef<HTMLFormElement>(null);
  const [role, setRole] = React.useState<TenantRoleKey | ''>('');
  const [scope, setScope] = React.useState('');
  const [errors, setErrors] = React.useState<Partial<Record<FieldName, string>>>({});
  const nameRef = React.useRef<HTMLInputElement>(null);
  const emailRef = React.useRef<HTMLInputElement>(null);
  const roleRef = React.useRef<HTMLButtonElement>(null);
  const scopeRef = React.useRef<HTMLButtonElement>(null);

  React.useEffect(() => nameRef.current?.focus(), []);

  const scopes = [
    ...(wholeOrganisation && role !== 'branch_admin'
      ? [{ id: WHOLE, label: i.wholeOrganisation }]
      : []),
    ...(role === 'tenant_admin' ? [] : scopeOptions),
  ];

  function focusFirst(found: Partial<Record<FieldName, string>>) {
    if (found.name) nameRef.current?.focus();
    else if (found.email) emailRef.current?.focus();
    else if (found.role) roleRef.current?.focus();
    else if (found.scope) scopeRef.current?.focus();
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const displayName = String(data.get('displayName') ?? '').trim();
    const email = String(data.get('email') ?? '').trim();
    const local: Partial<Record<FieldName, string>> = {
      name: displayName && displayName.length <= 120 ? undefined : c.fieldErrors.name,
      email: EMAIL.test(email) ? undefined : i.fieldErrors.email,
      role: role ? undefined : i.fieldErrors.role,
      scope: scope && scopes.some((s) => s.id === scope) ? undefined : i.fieldErrors.scope,
    };
    setErrors(local);
    if (Object.values(local).some(Boolean) || !role) {
      focusFirst(local);
      return;
    }
    const failure = await run(
      (csrf) =>
        createPerson({ displayName, email, role, branchId: scope === WHOLE ? null : scope }, csrf),
      c.done(displayName),
      {
        onSuccess: () => {
          formRef.current?.reset();
          setRole('');
          setScope('');
        },
      },
    );
    if (failure) {
      const found: Partial<Record<FieldName, string>> = {
        name: failure.fields.includes('displayName') ? c.fieldErrors.name : undefined,
        email: failure.fields.includes('email') ? i.fieldErrors.email : undefined,
        role: failure.fields.includes('role') ? i.fieldErrors.role : undefined,
        scope: failure.fields.includes('branchId') ? i.fieldErrors.scope : undefined,
      };
      setErrors(found);
      focusFirst(found);
    }
  }

  const message = error && !Object.values(errors).some(Boolean) ? error : (done ?? null);

  return (
    <form ref={formRef} onSubmit={submit} noValidate className="flex max-w-xl flex-col gap-4">
      <p className="text-sm text-muted-foreground">{c.description}</p>
      {message ? (
        <InlineAlert ref={statusRef} tone={error ? 'danger' : 'success'}>
          {message}
          {done && !error ? <span className="block">{c.another}</span> : null}
        </InlineAlert>
      ) : null}
      <FormField label={c.name} help={c.nameHelp} error={errors.name} required>
        {(field) => (
          <Input {...field} ref={nameRef} name="displayName" autoComplete="off" maxLength={120} />
        )}
      </FormField>
      <FormField label={i.email} error={errors.email} required>
        {(field) => (
          <Input
            {...field}
            ref={emailRef}
            name="email"
            type="email"
            inputMode="email"
            autoComplete="off"
            maxLength={254}
          />
        )}
      </FormField>
      <FormField label={i.role} error={errors.role} required>
        {(field) => (
          <Select
            value={role}
            onValueChange={(next) => {
              setRole(next as TenantRoleKey);
              setScope('');
            }}
          >
            <SelectTrigger {...field} ref={roleRef} className="w-full">
              <SelectValue placeholder={i.chooseRole} />
            </SelectTrigger>
            <SelectContent>
              {roles.map((key) => (
                <SelectItem key={key} value={key}>
                  {t.roles[key]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </FormField>
      <FormField
        label={i.scope}
        help={wholeOrganisation ? i.scopeHelpTenant : i.scopeHelpBranch}
        error={errors.scope}
        required
      >
        {(field) => (
          <Select value={scope} onValueChange={setScope} disabled={!role}>
            <SelectTrigger {...field} ref={scopeRef} className="w-full">
              <SelectValue placeholder={i.chooseScope} />
            </SelectTrigger>
            <SelectContent>
              {scopes.map((option) => (
                <SelectItem key={option.id} value={option.id}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </FormField>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" aria-disabled={pending || undefined}>
          {pending ? c.submitting : c.submit}
        </Button>
        <Button asChild variant="outline">
          <Link href="/admin/users">{c.backToUsers}</Link>
        </Button>
      </div>
    </form>
  );
}
