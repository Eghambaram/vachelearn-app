import Link from 'next/link';
import { cn } from '@/lib/utils';

/*
 * Section menu of People setup (PSD §2.1 submenus): one link per master-data list, current page marked.
 * A plain list of links (not tabs) because each section is its own page and URL.
 */

export const SETUP_SECTIONS = [
  { id: 'business-branches', label: 'Business branch' },
  { id: 'organizations', label: 'Organization' },
  { id: 'departments', label: 'Department' },
  { id: 'job-roles', label: 'Job role' },
  { id: 'job-titles', label: 'Job title' },
  { id: 'user-types', label: 'User type' },
  { id: 'custom-fields', label: 'Custom fields' },
] as const;

export type SetupSection = (typeof SETUP_SECTIONS)[number]['id'];

export function SetupNav({ current }: { current: SetupSection | null }) {
  return (
    <nav aria-label="People setup sections" className="-mx-1 overflow-x-auto pb-1">
      <ul className="flex min-w-max gap-1 border-b px-1">
        <li>
          <Link
            href="/admin/people-setup"
            aria-current={current === null ? 'page' : undefined}
            className={cn(
              'inline-flex border-b-2 px-3 py-2 text-sm font-medium focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
              current === null
                ? 'border-primary text-primary'
                : 'border-transparent text-muted-foreground hover:text-foreground',
            )}
          >
            Overview
          </Link>
        </li>
        {SETUP_SECTIONS.map((s) => (
          <li key={s.id}>
            <Link
              href={`/admin/people-setup/${s.id}`}
              aria-current={current === s.id ? 'page' : undefined}
              className={cn(
                'inline-flex border-b-2 px-3 py-2 text-sm font-medium whitespace-nowrap focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                current === s.id
                  ? 'border-primary text-primary'
                  : 'border-transparent text-muted-foreground hover:text-foreground',
              )}
            >
              {s.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
