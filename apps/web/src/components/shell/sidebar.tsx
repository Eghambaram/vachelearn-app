'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { LucideIcon } from 'lucide-react';
import {
  Award,
  BarChart3,
  BookOpen,
  Building2,
  CalendarDays,
  ChevronDown,
  ChevronsUpDown,
  ClipboardCheck,
  ClipboardList,
  Download,
  FileText,
  FolderOpen,
  GitBranch,
  History,
  LayoutDashboard,
  LifeBuoy,
  LibraryBig,
  MessageSquareText,
  PanelLeftClose,
  PanelLeftOpen,
  Route,
  IdCard,
  SlidersHorizontal,
  ShoppingCart,
  Gauge,
  Mail,
  Settings,
  ShieldCheck,
  ShieldUser,
  TrendingUp,
  UserRoundCog,
  Users,
} from 'lucide-react';
import { switchDemoTenant } from '@/app/demo-actions';
import { BrandLogo } from '@/components/shell/brand-logo';
import { brandLogoUrl } from '@/lib/api/tenancy';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { activeTenant, type SessionView, type Workspace } from '@/lib/api/session-types';
import { activeNavId, groupNav, type NavIcon, type NavItem } from '@/lib/nav';
import { cn } from '@/lib/utils';
import { getMessages } from '@/lib/i18n';
import { useLocalPreference } from '@/lib/use-local-preference';

// English only for now (D-028); becomes per-request when a second language is added.
const t = getMessages();

const ICONS: Record<NavIcon, LucideIcon> = {
  dashboard: LayoutDashboard,
  building: Building2,
  users: Users,
  shield: ShieldUser,
  history: History,
  settings: Settings,
  branch: GitBranch,
  group: UserRoundCog,
  mail: Mail,
  book: BookOpen,
  assign: ClipboardList,
  progress: TrendingUp,
  quiz: ClipboardCheck,
  certificate: Award,
  compliance: ShieldCheck,
  report: FileText,
  chart: BarChart3,
  download: Download,
  calendar: CalendarDays,
  catalog: LibraryBig,
  survey: MessageSquareText,
  cart: ShoppingCart,
  gauge: Gauge,
  folder: FolderOpen,
  route: Route,
  idcard: IdCard,
  sliders: SlidersHorizontal,
};

type SidebarBodyProps = {
  session: SessionView;
  workspace: Workspace;
  items: readonly NavItem[];
  /** Called after a nav link is followed (the mobile drawer closes itself). */
  onNavigate?: () => void;
  /** The organisation's logo asset (D-147), shown next to its name; null when there is none or it could not be read. */
  brandLogo?: string | null;
  /** Desktop icon rail: labels become screen-reader text and sections show without headers. */
  rail?: boolean;
  /** Shows the collapse/expand control (desktop only). */
  onToggleRail?: () => void;
};

/** Sidebar contents, shared by the desktop sidebar and the mobile drawer. Sits on the dark `sidebar` surface. */
export function SidebarBody({
  session,
  workspace,
  items,
  onNavigate,
  brandLogo = null,
  rail = false,
  onToggleRail,
}: SidebarBodyProps) {
  const pathname = usePathname();
  const current = activeNavId(items, pathname);
  const groups = groupNav(workspace, items);
  const closed = useClosedGroups(workspace);
  return (
    <div className={cn('flex h-full flex-col gap-4 py-4', rail ? 'px-2' : 'px-3')}>
      <Link
        href="/"
        className={cn('rounded-lg py-1', rail ? 'self-center px-0' : 'self-start px-2')}
      >
        {rail ? (
          // The mark alone in the rail; the wordmark returns when the menu is expanded.
          // eslint-disable-next-line @next/next/no-img-element -- a static SVG mark, decorative
          <img src="/brand/vache-mark.svg" alt="" width={40} height={40} />
        ) : (
          <BrandLogo />
        )}
        <span className="sr-only">
          {rail ? t.brand.wordmark : ''} {t.brand.homeSuffix}
        </span>
      </Link>
      {rail ? null : (
        <WorkspaceSwitcher session={session} workspace={workspace} brandLogo={brandLogo} />
      )}
      <nav aria-label={t.nav.label} className="-mx-1 flex-1 overflow-y-auto px-1">
        <ul className="flex flex-col gap-1">
          {groups.map((group, index) => {
            const hasCurrent = group.items.some((item) => item.id === current);
            const open = rail || !group.label || !closed.has(group.id);
            const listId = `nav-group-${group.id}`;
            return (
              <li
                key={group.id}
                className={cn(index > 0 && rail && 'border-t border-sidebar-muted/20 pt-1')}
              >
                {group.label && !rail ? (
                  <button
                    type="button"
                    aria-expanded={open}
                    aria-controls={listId}
                    onClick={() => closed.toggle(group.id)}
                    className={cn(
                      'group/heading mt-2 flex min-h-8 w-full items-center gap-2 rounded-md px-3 text-xs font-semibold tracking-wider uppercase transition-colors hover:text-sidebar-foreground',
                      hasCurrent && !open ? 'text-sidebar-foreground' : 'text-sidebar-muted',
                    )}
                  >
                    <span className="flex-1 text-left">{group.label}</span>
                    {hasCurrent && !open ? (
                      <span className="flex items-center">
                        <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
                        <span className="sr-only">, {t.navGroups.containsCurrent}</span>
                      </span>
                    ) : null}
                    <ChevronDown
                      aria-hidden="true"
                      className={cn(
                        'size-4 transition-transform duration-200 motion-reduce:transition-none',
                        !open && '-rotate-90',
                      )}
                    />
                  </button>
                ) : null}
                <div
                  className={cn(
                    'grid transition-[grid-template-rows] duration-200 ease-out motion-reduce:transition-none',
                    open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]',
                  )}
                >
                  <ul
                    id={listId}
                    inert={!open}
                    className="flex min-h-0 flex-col gap-0.5 overflow-hidden"
                  >
                    {group.items.map((item) => {
                      const Icon = ICONS[item.icon];
                      const active = item.id === current;
                      return (
                        <li key={item.id}>
                          <Link
                            href={item.href}
                            aria-current={active ? 'page' : undefined}
                            onClick={onNavigate}
                            title={rail ? item.label : undefined}
                            className={cn(
                              'relative flex min-h-10 items-center gap-3 rounded-lg text-sm font-medium transition-colors',
                              rail ? 'justify-center px-0' : 'px-3',
                              active
                                ? 'bg-sidebar-active text-sidebar-foreground'
                                : 'text-sidebar-muted hover:bg-sidebar-active/40 hover:text-sidebar-foreground',
                            )}
                          >
                            {active && !rail ? (
                              <span
                                aria-hidden="true"
                                className="absolute top-2 bottom-2 left-0 w-1 rounded-r-full bg-sidebar-foreground/80"
                              />
                            ) : null}
                            <Icon aria-hidden="true" className="size-4 shrink-0" />
                            <span className={cn(rail && 'sr-only')}>{item.label}</span>
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              </li>
            );
          })}
        </ul>
      </nav>
      <Link
        href="/help"
        onClick={onNavigate}
        title={rail ? t.shell.helpCardTitle : undefined}
        className={cn(
          'flex items-center gap-3 rounded-xl border border-sidebar-muted/30 hover:bg-sidebar-active/40',
          rail ? 'justify-center px-0 py-3' : 'px-3 py-3 text-sm',
        )}
      >
        <LifeBuoy aria-hidden="true" className="size-5 shrink-0 text-sidebar-muted" />
        <span className={cn('flex flex-col', rail && 'sr-only')}>
          <span className="font-medium text-sidebar-foreground">{t.shell.helpCardTitle}</span>
          <span className="text-xs text-sidebar-muted">{t.shell.helpCardBody}</span>
        </span>
      </Link>
      {onToggleRail ? (
        <button
          type="button"
          onClick={onToggleRail}
          aria-label={rail ? t.navGroups.expandSidebar : undefined}
          title={rail ? t.navGroups.expandSidebar : undefined}
          className={cn(
            'flex min-h-9 items-center gap-2 rounded-lg text-sm text-sidebar-muted hover:bg-sidebar-active/40 hover:text-sidebar-foreground',
            rail ? 'justify-center' : 'px-3',
          )}
        >
          {rail ? (
            <PanelLeftOpen aria-hidden="true" className="size-4" />
          ) : (
            <>
              <PanelLeftClose aria-hidden="true" className="size-4" />
              {t.navGroups.collapseSidebar}
            </>
          )}
        </button>
      ) : null}
    </div>
  );
}

/** Which sections the viewer has collapsed, per workspace, remembered in this browser only (a convenience). */
function useClosedGroups(workspace: Workspace) {
  const [stored, setStored] = useLocalPreference(`vl.nav.closed.${workspace}`, '[]');
  const closed = React.useMemo(() => {
    try {
      const saved = JSON.parse(stored) as unknown;
      return new Set(Array.isArray(saved) ? saved.filter((v) => typeof v === 'string') : []);
    } catch {
      return new Set<string>();
    }
  }, [stored]);
  return {
    has: (id: string) => closed.has(id),
    toggle: (id: string) => {
      const next = new Set(closed);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      setStored(JSON.stringify([...next]));
    },
  };
}

/**
 * Shows where the user is working: tenant + role/scope. A switcher only for users with several tenant memberships
 * (UI spec #47); platform staff see the platform label.
 */
function WorkspaceSwitcher({
  session,
  workspace,
  brandLogo,
}: {
  session: SessionView;
  workspace: Workspace;
  brandLogo: string | null;
}) {
  const tenant = activeTenant(session);
  const title = tenant?.tenantName ?? t.workspaces[workspace];
  const subtitle = `${t.roles[session.role]} · ${session.scopeLabel}`;
  const [pending, startTransition] = React.useTransition();

  const summary = (
    <span className="flex min-w-0 items-center gap-3">
      {tenant && brandLogo ? <TenantLogo key={brandLogo} assetId={brandLogo} /> : null}
      <span className="flex min-w-0 flex-col text-left">
        <span className="truncate text-sm font-semibold text-sidebar-foreground">{title}</span>
        <span className="truncate text-xs text-sidebar-muted">{subtitle}</span>
      </span>
    </span>
  );

  if (session.memberships.length < 2) {
    return <div className="rounded-lg px-3 py-2">{summary}</div>;
  }

  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger
        disabled={pending}
        className="flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 hover:bg-sidebar-active/40"
      >
        {summary}
        <span className="sr-only">{t.shell.workspaceSwitcherSuffix}</span>
        <ChevronsUpDown aria-hidden="true" className="size-4 shrink-0 text-sidebar-muted" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-64">
        <DropdownMenuLabel>{t.shell.switchWorkspace}</DropdownMenuLabel>
        <DropdownMenuRadioGroup
          value={session.activeTenantId ?? undefined}
          onValueChange={(tenantId) => startTransition(() => switchDemoTenant(tenantId))}
        >
          {session.memberships.map((membership) => (
            <DropdownMenuRadioItem key={membership.tenantId} value={membership.tenantId}>
              {membership.tenantName}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/**
 * The organisation's logo next to its name (Slice 3.8b; D-147): decorative, since the name is written beside it. On a
 * white tile so any logo stays visible on the dark sidebar; hidden if the image cannot be loaded (e.g. just removed).
 */
function TenantLogo({ assetId }: { assetId: string }) {
  const [failed, setFailed] = React.useState(false);
  if (failed) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- a signed, short-lived link: next/image would cache it
    <img
      src={brandLogoUrl(assetId)}
      alt=""
      data-testid="tenant-logo"
      // 40 px tall, as wide as the logo's shape needs up to 7 rem: a wide logo stays legible (UX review 3.8b).
      className="h-10 w-auto max-w-28 shrink-0 rounded-md object-contain p-1"
      // The light surface token: logos are made for light backgrounds (D-147).
      style={{ backgroundColor: 'var(--vl-color-surface)' }}
      onError={() => setFailed(true)}
    />
  );
}
