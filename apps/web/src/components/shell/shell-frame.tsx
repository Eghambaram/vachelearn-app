'use client';

import * as React from 'react';
import { SidebarBody } from '@/components/shell/sidebar';
import { SkipLink } from '@/components/shell/skip-link';
import type { SessionView, Workspace } from '@/lib/api/session-types';
import type { NavItem } from '@/lib/nav';
import { getMessages } from '@/lib/i18n';
import { useLocalPreference } from '@/lib/use-local-preference';
import { cn } from '@/lib/utils';

// English only for now (D-028); becomes per-request when a second language is added.
const t = getMessages();

const KEY = 'vl.nav.rail';

/**
 * The desktop grid: sidebar column and page column. The sidebar can shrink to an icon rail (D-150 demo pass); the
 * choice is remembered in this browser only, and the page renders fully expanded without it.
 */
export function ShellFrame({
  session,
  workspace,
  items,
  brandLogo,
  children,
}: {
  session: SessionView;
  workspace: Workspace;
  items: readonly NavItem[];
  brandLogo: string | null;
  children: React.ReactNode;
}) {
  const [stored, setStored] = useLocalPreference(KEY, '0');
  const rail = stored === '1';
  const toggle = () => setStored(rail ? '0' : '1');

  return (
    <div
      className={cn(
        'min-h-dvh lg:grid lg:transition-[grid-template-columns] lg:duration-200 motion-reduce:transition-none',
        rail ? 'lg:grid-cols-[4.5rem_minmax(0,1fr)]' : 'lg:grid-cols-[16rem_minmax(0,1fr)]',
      )}
    >
      <SkipLink />
      <aside
        aria-label={t.shell.sidebarLabel}
        className="surface-dark sticky top-0 hidden h-dvh overflow-hidden bg-sidebar text-sidebar-foreground lg:block"
      >
        <SidebarBody
          session={session}
          workspace={workspace}
          items={items}
          brandLogo={brandLogo}
          rail={rail}
          onToggleRail={toggle}
        />
      </aside>
      {children}
    </div>
  );
}
