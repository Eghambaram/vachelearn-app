import type { Metadata } from 'next';
import { ErrorState } from '@/components/error-state';
import { PageHeader } from '@/components/page-header';
import { PermissionDenied } from '@/components/permission-denied';
import { ReloadButton } from '@/components/reload-button';
import { RealDataOnly } from '@/features/people/real-data-only';
import { BrandingSettings } from '@/features/tenancy/branding-settings';
import { SettingsNav } from '@/features/tenancy/settings-nav';
import { activeTenant } from '@/lib/api/session-types';
import { readBranding } from '@/lib/api/tenancy-server';
import { getSession } from '@/lib/api/session';
import { getMessages } from '@/lib/i18n';

// English only for now (D-028); becomes per-request when a second language is added.
const t = getMessages();

export const metadata: Metadata = { title: t.branding.title };

export const dynamic = 'force-dynamic';

/**
 * The organisation's logo and colour (UI spec #30; Slice 3.8b; D-146–D-149): read with `branding.read`, changed with
 * `branding.update` (Tenant Admin; the API checks again on every change). Real data only — no demo branding here.
 */
export default async function BrandingSettingsPage() {
  const session = await getSession();
  if (session.demo) return <RealDataOnly />;
  const perms = new Set(session.permissions);
  if (!perms.has('branding.read')) return <PermissionDenied headingLevel="h1" />;
  const result = await readBranding();
  if (!result.ok && result.status === 403) return <PermissionDenied headingLevel="h1" />;
  const editable = perms.has('branding.update') && !session.support;
  const orgName = activeTenant(session)?.tenantName ?? t.branding.yourOrganisation;
  return (
    <>
      <PageHeader title={t.settings.title} description={t.branding.description} />
      {perms.has('tenant_settings.read') ? (
        <SettingsNav current="/admin/settings/branding" demoContent={session.demoContent} />
      ) : null}
      {result.ok ? (
        <BrandingSettings
          branding={result.data}
          orgName={orgName}
          editable={editable}
          support={Boolean(session.support)}
        />
      ) : (
        <ErrorState
          requestId={result.error.requestId === 'none' ? undefined : result.error.requestId}
          action={<ReloadButton />}
        />
      )}
    </>
  );
}
