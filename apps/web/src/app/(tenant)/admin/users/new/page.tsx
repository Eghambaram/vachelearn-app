import type { Metadata } from 'next';
import type { TenantRoleKey } from '@vachelearn/contracts';
import { ErrorState } from '@/components/error-state';
import { PageHeader } from '@/components/page-header';
import { PermissionDenied } from '@/components/permission-denied';
import { ReloadButton } from '@/components/reload-button';
import { CreatePersonForm } from '@/features/people/create-person-form';
import { RealDataOnly } from '@/features/people/real-data-only';
import { readBranchOptions } from '@/lib/api/people-server';
import { getSession } from '@/lib/api/session';
import { getMessages } from '@/lib/i18n';

// English only for now (D-028); becomes per-request when a second language is added.
const t = getMessages();

export const metadata: Metadata = { title: t.createPerson.title };

export const dynamic = 'force-dynamic';

const BRANCH_ADMIN_ROLES: readonly TenantRoleKey[] = ['learner', 'instructor'];
const ALL_ROLES: readonly TenantRoleKey[] = [
  'learner',
  'instructor',
  'learning_manager',
  'compliance_viewer',
  'branch_admin',
  'tenant_admin',
];

/**
 * Add a person (D-157) on the real API. What is offered follows the granting rules; the API decides again. Only a
 * Tenant Admin holds `reference_data.manage`: the whole-organisation choice and every role.
 */
export default async function NewPersonPage() {
  const session = await getSession();
  if (session.demo) return <RealDataOnly />;
  const perms = new Set(session.permissions);
  if (!perms.has('invitation.create')) return <PermissionDenied headingLevel="h1" />;
  const tenantWide = perms.has('reference_data.manage');
  const branches = await readBranchOptions();
  const header = (
    <PageHeader
      title={t.createPerson.title}
      breadcrumbs={[
        { label: t.people.title, href: '/admin/users' },
        { label: t.createPerson.title },
      ]}
    />
  );
  if (!branches.ok) {
    return (
      <>
        {header}
        <ErrorState
          requestId={branches.error.requestId === 'none' ? undefined : branches.error.requestId}
          action={<ReloadButton />}
        />
      </>
    );
  }
  return (
    <>
      {header}
      <CreatePersonForm
        roles={tenantWide ? ALL_ROLES : BRANCH_ADMIN_ROLES}
        wholeOrganisation={tenantWide}
        scopeOptions={branches.data.data.map((b) => ({ id: b.id, label: `${b.name} (${b.code})` }))}
      />
    </>
  );
}
