import type { Metadata } from 'next';
import type * as React from 'react';
import { DemoBadge } from '@/components/demo-badge';
import { PageHeader } from '@/components/page-header';
import { PermissionDenied } from '@/components/permission-denied';
import { notAvailableForRealSession, notAvailableMetadata } from '@/components/shell/workspace';
import { getSession } from '@/lib/api/session';
import { DemoHeaderActions, DemoScreenBody } from './demo-screen';
import type { DemoScreenSpec } from './types';

export type DemoPageProps = {
  /** The nav path this screen lives under (decides the "not available yet" state for real sessions). */
  navPath: string;
  title: string;
  description?: string;
  breadcrumbs: { label: string; href?: string }[];
  /** Any one of these lets the viewer in (deny by default; demo roles carry the same keys as the real ones). */
  permissions?: string[];
  spec: DemoScreenSpec;
  /** Rendered between the header and the body (e.g. a section nav). */
  before?: React.ReactNode;
};

/**
 * A screen from the UI-first demo pass (D-150), on sample data. Real sessions outside demo content see "not available
 * yet" (D-097), exactly like the Phase 1 demo screens; the viewer still needs the screen's permission.
 */
export async function DemoPage({
  navPath,
  title,
  description,
  breadcrumbs,
  permissions,
  spec,
  before,
}: DemoPageProps) {
  const notAvailable = await notAvailableForRealSession(navPath);
  if (notAvailable) return notAvailable;
  const session = await getSession();
  if (permissions?.length && !permissions.some((p) => session.permissions.includes(p))) {
    return <PermissionDenied headingLevel="h1" />;
  }
  return (
    <>
      <PageHeader
        title={title}
        description={description}
        breadcrumbs={breadcrumbs}
        meta={<DemoBadge />}
        actions={<DemoHeaderActions spec={spec} />}
      />
      {before}
      <DemoScreenBody spec={spec} />
    </>
  );
}

export async function demoPageMetadata(navPath: string, title: string): Promise<Metadata> {
  return (await notAvailableMetadata(navPath)) ?? { title };
}
