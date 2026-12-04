import type { Metadata } from 'next';
import { DemoBadge } from '@/components/demo-badge';
import { PageHeader } from '@/components/page-header';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { NotificationPreferences, PasswordLink } from '@/features/account/profile-actions';
import { getSession } from '@/lib/api/session';
import { getMessages } from '@/lib/i18n';

// English only for now (D-028); becomes per-request when a second language is added.
const t = getMessages();
const p = t.profile;

export const metadata: Metadata = { title: t.shell.profile };

const initials = (name: string) =>
  name
    .replace(/\(.*?\)/g, '')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('');

/**
 * Profile (UI spec #46). Live: the signed-in user's details, organisations and role from the session, and a password
 * link by email. Editing name/email waits for an API (not built); notification preferences are a demo section
 * (D-150) shown only with demo content, until slice 5.6.
 */
export default async function AccountPage() {
  // The account layout has already handled an unavailable session.
  const session = await getSession();
  const { user } = session;
  return (
    <>
      <PageHeader title={t.shell.profile} description={p.description} />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>
              <h2 className="text-base font-semibold">{p.details}</h2>
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div className="flex items-center gap-4">
              <Avatar className="size-14 text-lg">
                <AvatarFallback className="bg-primary text-primary-foreground">
                  {initials(user.displayName)}
                </AvatarFallback>
              </Avatar>
              <dl className="grid min-w-0 grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
                <dt className="text-muted-foreground">{p.name}</dt>
                <dd className="font-medium break-words">{user.displayName}</dd>
                <dt className="text-muted-foreground">{p.email}</dt>
                <dd className="break-all">{user.email}</dd>
              </dl>
            </div>
            <p className="text-sm text-muted-foreground">{p.detailsNote}</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>
              <h2 className="text-base font-semibold">{p.access}</h2>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid grid-cols-1 gap-x-4 gap-y-2 text-sm sm:grid-cols-[auto_1fr]">
              <dt className="text-muted-foreground">{p.currentRole}</dt>
              <dd className="font-medium">{t.roles[session.role]}</dd>
              <dt className="text-muted-foreground">{p.scope}</dt>
              <dd>{session.scopeLabel}</dd>
              <dt className="text-muted-foreground">{p.organisations}</dt>
              <dd>
                {session.memberships.length === 0 ? (
                  p.noOrganisations
                ) : (
                  <ul className="flex flex-col gap-1">
                    {session.memberships.map((m) => (
                      <li key={m.tenantId}>
                        {m.tenantName}
                        {m.tenantId === session.activeTenantId ? (
                          <span className="text-muted-foreground"> ({p.current})</span>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                )}
              </dd>
            </dl>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>
              <h2 className="text-base font-semibold">{p.password}</h2>
            </CardTitle>
            <CardDescription>{p.passwordHelp}</CardDescription>
          </CardHeader>
          <CardContent>
            <PasswordLink email={user.email} demo={session.demo} />
          </CardContent>
        </Card>

        {session.demoContent ? (
          <Card>
            <CardHeader>
              <CardTitle>
                <h2 className="flex items-center gap-2 text-base font-semibold">
                  {p.notifications}
                  <DemoBadge />
                </h2>
              </CardTitle>
              <CardDescription>{p.notificationsHelp}</CardDescription>
            </CardHeader>
            <CardContent>
              <NotificationPreferences />
            </CardContent>
          </Card>
        ) : null}
      </div>
    </>
  );
}
