import type * as React from 'react';
import { DemoBadge } from '@/components/demo-badge';
import { PageHeader } from '@/components/page-header';
import { PermissionDenied } from '@/components/permission-denied';
import { notAvailableForRealSession } from '@/components/shell/workspace';
import { DemoNote } from '@/features/demo-screens/demo-screen';
import { getSession } from '@/lib/api/session';

/**
 * Frame for a hand-built demo screen (D-150): real sessions outside demo content see "not available yet" (D-097);
 * the viewer still needs the screen's permission; the page is marked Demo.
 */
export async function DemoFrame({
  navPath,
  permission,
  title,
  description,
  breadcrumbs,
  actions,
  children,
}: {
  navPath: string;
  permission: string;
  title: string;
  description?: string;
  breadcrumbs: { label: string; href?: string }[];
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const notAvailable = await notAvailableForRealSession(navPath);
  if (notAvailable) return notAvailable;
  const session = await getSession();
  if (!session.permissions.includes(permission)) return <PermissionDenied headingLevel="h1" />;
  return (
    <>
      <PageHeader
        title={title}
        description={description}
        breadcrumbs={breadcrumbs}
        meta={<DemoBadge />}
        actions={actions}
      />
      <DemoNote />
      {children}
    </>
  );
}
