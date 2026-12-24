import {
  Archive,
  CircleCheck,
  CircleDashed,
  CircleSlash,
  Cloud,
  Lock,
  UserCog,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import type { FieldSource, LmsRole, MasterKind, MasterRecord, Person, RecordStatus } from './types';

/*
 * Shared pieces of the People module demo (PSD v1.0; D-156 Needs decision). Status is shown by text, colour and icon
 * (WCAG 1.4.1), in the vocabulary of the UI rules: Active green, Draft neutral, Suspended red, Archived grey.
 */

const STATUS: Record<RecordStatus, { label: string; className: string; icon: typeof CircleCheck }> =
  {
    active: { label: 'Active', className: 'bg-success-subtle text-success', icon: CircleCheck },
    draft: { label: 'Draft', className: 'bg-muted text-neutral-700', icon: CircleDashed },
    suspended: { label: 'Suspended', className: 'bg-danger-subtle text-danger', icon: CircleSlash },
    archived: { label: 'Archived', className: 'bg-muted text-muted-foreground', icon: Archive },
  };

export const STATUS_LABEL = (s: RecordStatus) => STATUS[s].label;

export function RecordStatusPill({
  status,
  className,
}: {
  status: RecordStatus;
  className?: string;
}) {
  const meta = STATUS[status];
  const Icon = meta.icon;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap',
        meta.className,
        className,
      )}
    >
      <Icon aria-hidden="true" className="size-3.5" />
      {meta.label}
    </span>
  );
}

/** The six fixed tenant roles (D-053 Confirmed); the PSD's role names are mapped in D-156. */
export const ROLES: Record<
  LmsRole,
  { label: string; description: string; scope: 'tenant' | 'branch' | 'either'; privileged: boolean }
> = {
  tenant_admin: {
    label: 'Tenant Admin',
    description:
      'Runs the whole organisation: people, courses, settings. (PSD: Customer Super Administrator)',
    scope: 'tenant',
    privileged: true,
  },
  branch_admin: {
    label: 'Branch Admin',
    description:
      'Manages people and assignments in their sites. (PSD: People Administrator, site scope)',
    scope: 'branch',
    privileged: true,
  },
  learning_manager: {
    label: 'Learning Manager',
    description: 'Assigns training and follows progress. (PSD: Manager / Catalog Administrator)',
    scope: 'either',
    privileged: false,
  },
  compliance_viewer: {
    label: 'Compliance Viewer',
    description: 'Reads compliance status and reports. (PSD: Report Administrator)',
    scope: 'either',
    privileged: false,
  },
  instructor: {
    label: 'Instructor',
    description: 'Runs classroom sessions and reviews attempts.',
    scope: 'either',
    privileged: false,
  },
  learner: {
    label: 'Learner',
    description: 'Takes assigned and self-enrolled courses.',
    scope: 'either',
    privileged: false,
  },
};

export const SCOPES = ['Whole organisation', 'Pune site', 'Chennai site'] as const;

export function nameOf(list: readonly MasterRecord[], id: string | null | undefined) {
  return list.find((r) => r.id === id)?.name ?? '—';
}

/** Where a value comes from (PSD §11.4): HRIS-managed fields are locked unless an override is allowed. */
export function SourceTag({ source, sync }: { source: FieldSource; sync?: string | null }) {
  return source === 'hris' ? (
    <span className="inline-flex items-center gap-1 rounded-full bg-info-subtle px-2 py-0.5 text-xs font-medium text-info">
      <Cloud aria-hidden="true" className="size-3.5" />
      From HRIS{sync ? ` · synced ${sync}` : ''}
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
      <UserCog aria-hidden="true" className="size-3.5" />
      Managed in VacheLearn
    </span>
  );
}

export function LockedHint({ children }: { children: React.ReactNode }) {
  return (
    <span className="flex items-center gap-1 text-xs text-muted-foreground">
      <Lock aria-hidden="true" className="size-3" />
      {children}
    </span>
  );
}

/** Masks personal contact data until an authorised admin chooses to show it (Security guidelines §13.4). */
export function maskEmail(email: string) {
  const [user, domain] = email.split('@');
  if (!user || !domain) return '••••';
  return `${user.slice(0, 2)}•••@${domain}`;
}

export function maskPhone(phone: string) {
  if (!phone) return '';
  return `${phone.slice(0, 4)} •••• ••${phone.replace(/\D/g, '').slice(-2)}`;
}

/** CSV cell safe against spreadsheet formula injection (Security guidelines §11.2). */
export function csvCell(value: string) {
  const guarded = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\n]/.test(guarded) ? `"${guarded.replace(/"/g, '""')}"` : guarded;
}

export function downloadCsv(filename: string, rows: readonly (readonly string[])[]) {
  const blob = new Blob([rows.map((r) => r.map(csvCell).join(',')).join('\n')], {
    type: 'text/csv;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export const MASTER_META: Record<
  MasterKind,
  { singular: string; plural: string; usedBy: string; intro: string; codeExample: string }
> = {
  'business-branches': {
    singular: 'business branch',
    plural: 'business branches',
    usedBy: 'organizations',
    intro:
      'The first-level classification of people and organizations by their relationship with you: internal, partner, customer, vendor. Not the same as your sites (Branches), which control access.',
    codeExample: 'PTR',
  },
  departments: {
    singular: 'department',
    plural: 'departments',
    usedBy: 'people',
    intro: 'The functional area a person works in.',
    codeExample: 'MNT',
  },
  'job-roles': {
    singular: 'job role',
    plural: 'job roles',
    usedBy: 'people',
    intro:
      'What a person does professionally. This is HR information only: it never grants access (that is the LMS role).',
    codeExample: 'OPR',
  },
  'job-titles': {
    singular: 'job title',
    plural: 'job titles',
    usedBy: 'people',
    intro: 'The formal designation of a person in the organization.',
    codeExample: 'SUP',
  },
  'user-types': {
    singular: 'user type',
    plural: 'user types',
    usedBy: 'people',
    intro: 'How a person is engaged: employee, contractor, partner, customer.',
    codeExample: 'CON',
  },
};

export const STEPS = [
  { id: 'basic', label: 'Basic information' },
  { id: 'profile', label: 'Profile information' },
  { id: 'additional', label: 'Additional information' },
  { id: 'communication', label: 'Communication' },
  { id: 'roles', label: 'Roles' },
  { id: 'custom', label: 'Custom fields' },
] as const;

export function fullName(p: Pick<Person, 'firstName' | 'lastName'>) {
  return `${p.firstName} ${p.lastName}`;
}
