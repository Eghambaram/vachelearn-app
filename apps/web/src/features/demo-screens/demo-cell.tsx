import Link from 'next/link';
import { ProgressBar } from '@/components/progress-bar';
import { StatusBadge } from '@/components/status-badge';
import { formatDateOnly, formatDateTime, formatMoney } from '@/lib/format';
import { getMessages } from '@/lib/i18n';
import type { StatusEntity, StatusOf } from '@/lib/status';
import type { DemoCell as Cell } from './types';

// English only for now (D-028); becomes per-request when a second language is added.
const t = getMessages();
const d = t.demoScreens;

/** Renders one demo cell with the design system's components (status text + tone + icon, dates with time zone). */
export function DemoCell({ value }: { value: Cell }) {
  if (value === null || value === '')
    return <span className="text-muted-foreground">{d.none}</span>;
  if (typeof value === 'string' || typeof value === 'number') return <>{value}</>;
  if ('status' in value) {
    const { entity, value: status, label } = value.status;
    return (
      <StatusBadge
        entity={entity as StatusEntity}
        status={status as StatusOf<StatusEntity>}
        label={label}
      />
    );
  }
  if ('link' in value) {
    return (
      <Link
        href={value.link.href}
        className="font-medium text-primary underline-offset-4 hover:underline"
      >
        {value.link.label}
      </Link>
    );
  }
  if ('progress' in value) {
    return (
      <ProgressBar value={value.progress} label={d.progress(value.progress)} className="min-w-24" />
    );
  }
  if ('date' in value)
    return <span className="whitespace-nowrap">{formatDateOnly(value.date)}</span>;
  if ('dateTime' in value) {
    return <span className="whitespace-nowrap">{formatDateTime(value.dateTime)}</span>;
  }
  if ('money' in value) {
    return (
      <span className="whitespace-nowrap tabular-nums">
        {formatMoney(value.money.minor, value.money.currency)}
      </span>
    );
  }
  return <span className="text-muted-foreground">{value.muted}</span>;
}

/** The value a cell sorts and searches by. */
export function cellSortValue(value: Cell): string | number {
  if (value === null) return '';
  if (typeof value === 'string' || typeof value === 'number') return value;
  if ('status' in value) return value.status.label ?? value.status.value;
  if ('link' in value) return value.link.label;
  if ('progress' in value) return value.progress;
  if ('date' in value) return value.date;
  if ('dateTime' in value) return value.dateTime;
  if ('money' in value) return value.money.minor;
  return value.muted;
}
