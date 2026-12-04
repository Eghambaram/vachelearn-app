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
  ChevronsUpDown,
  ClipboardCheck,
  ClipboardList,
  Download,
  FileText,
  GitBranch,
  History,
  LayoutDashboard,
  LifeBuoy,
  LibraryBig,
  MessageSquareText,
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
import { activeNavId, type NavIcon, type NavItem } from '@/lib/nav';
import { cn } from '@/lib/utils';
import { getMessages } from '@/lib/i18n';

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
};

type SidebarBodyProps = {
  session: SessionView;
  workspace: Workspace;
  items: readonly NavItem[];
  /** Called after a nav link is followed (the mobile drawer closes itself). */
  onNavigate?: () => void;
  /** The organisation's logo asset (D-147), shown next to its name; null when there is none or it could not be read. */
  brandLogo?: string | null;
};

/** Sidebar contents, shared by the desktop sidebar and the mobile drawer. Sits on the dark `sidebar` surface. */
export function SidebarBody({
  session,
  workspace,
  items,
  onNavigate,
  brandLogo = null,
}: SidebarBodyProps) {
  const pathname = usePathname();
  const current = activeNavId(items, pathname);
  return (
    <div className="flex h-full flex-col gap-4 px-3 py-4">
      <Link href="/" className="self-start rounded-lg px-2 py-1">
        <BrandLogo />
        <span className="sr-only"> {t.brand.homeSuffix}</span>
      </Link>
      <WorkspaceSwitcher session={session} workspace={workspace} brandLogo={brandLogo} />
      <nav aria-label={t.nav.label} className="-mx-1 flex-1 overflow-y-auto px-1">
        <ul className="flex flex-col gap-0.5">
          {items.map((item) => {
            const Icon = ICONS[item.icon];
            const active = item.id === current;
            return (
              <li key={item.id}>
                <Link
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  onClick={onNavigate}
                  className={cn(
                    'flex min-h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors',
                    active
                      ? 'bg-sidebar-active text-sidebar-foreground'
                      : 'text-sidebar-muted hover:bg-sidebar-active/40 hover:text-sidebar-foreground',
                  )}
                >
                  <Icon aria-hidden="true" className="size-4 shrink-0" />
                  {item.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      <Link
        href="/help"
        onClick={onNavigate}
        className="flex items-center gap-3 rounded-xl border border-sidebar-muted/30 px-3 py-3 text-sm hover:bg-sidebar-active/40"
      >
        <LifeBuoy aria-hidden="true" className="size-5 shrink-0 text-sidebar-muted" />
        <span className="flex flex-col">
          <span className="font-medium text-sidebar-foreground">{t.shell.helpCardTitle}</span>
          <span className="text-xs text-sidebar-muted">{t.shell.helpCardBody}</span>
        </span>
      </Link>
    </div>
  );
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
