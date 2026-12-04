import type { StatusEntity } from '@/lib/status';

/*
 * The UI-first demo pass (D-150): screens built on sample data before their API exists. Everything here is plain data,
 * so a server page can describe a table, a form or a detail page and hand it to the client composites. Each screen is
 * wired to its real endpoint in its own later slice, which replaces these descriptions with the API's views.
 */

/** One table cell. Plain values are text; the tagged forms render as the design system's components. */
export type DemoCell =
  | string
  | number
  | null
  | { status: { entity: StatusEntity; value: string; label?: string } }
  | { link: { href: string; label: string } }
  | { progress: number }
  | { date: string }
  | { dateTime: string }
  | { money: { minor: number; currency: string } }
  | { muted: string };

export type DemoColumn = {
  id: string;
  header: string;
  /** Sorts on this column's value (in memory: the demo has no API yet). */
  sortable?: boolean;
  align?: 'start' | 'end';
};

export type DemoFilter = {
  id: string;
  label: string;
  /** The first option is the default ("All …"); its value is ignored when filtering. */
  options: { value: string; label: string }[];
};

/** A field in a demo form. Values are kept in the page only; nothing is sent. */
export type DemoField =
  | {
      kind: 'text';
      id: string;
      label: string;
      help?: string;
      placeholder?: string;
      required?: boolean;
    }
  | { kind: 'textarea'; id: string; label: string; help?: string; required?: boolean }
  | { kind: 'number'; id: string; label: string; help?: string; required?: boolean }
  | { kind: 'date'; id: string; label: string; help?: string; required?: boolean }
  | {
      kind: 'select';
      id: string;
      label: string;
      help?: string;
      required?: boolean;
      options: { value: string; label: string }[];
    }
  | { kind: 'checkbox'; id: string; label: string; help?: string }
  | {
      kind: 'radio';
      id: string;
      label: string;
      help?: string;
      options: { value: string; label: string; help?: string }[];
    };

export type DemoForm = {
  /** Button that opens it. */
  trigger: string;
  title: string;
  description?: string;
  fields: DemoField[];
  submit: string;
};

/** A row action: a link, a form, or a confirmation that states its impact. */
export type DemoAction =
  | { kind: 'link'; label: string; href: string }
  | { kind: 'form'; label: string; form: DemoForm }
  | {
      kind: 'confirm';
      label: string;
      title: string;
      impact: string;
      confirm: string;
      destructive?: boolean;
    };

export type DemoRow = {
  id: string;
  /** Names the row in "Actions for …" labels. */
  label: string;
  cells: Record<string, DemoCell>;
  /** Text the search box matches (lower-cased when compared). */
  search?: string;
  /** This row's value for each filter id. */
  filterValues?: Record<string, string>;
  actions?: DemoAction[];
};

export type DemoTableSpec = {
  caption: string;
  columns: DemoColumn[];
  rows: DemoRow[];
  searchLabel?: string;
  filters?: DemoFilter[];
  empty: { title: string; description?: string };
  /** Rows per page (default 10). */
  pageSize?: number;
};

export type DemoKpi = { label: string; value: string; helper?: string };

/** A label/value list for detail pages. */
export type DemoFacts = { title: string; items: { label: string; value: DemoCell }[] };

/** One block of a demo screen. */
export type DemoSection =
  | { kind: 'table'; title?: string; description?: string; table: DemoTableSpec }
  | { kind: 'facts'; facts: DemoFacts[] }
  /** A ranked list with a bar per row; the value is always written as text too (no chart-only data). */
  | {
      kind: 'bars';
      title: string;
      description?: string;
      rows: { label: string; value: number; max: number; text: string }[];
    }
  | {
      kind: 'steps';
      title: string;
      description?: string;
      items: { title: string; description?: string; status?: DemoCell }[];
    }
  | {
      kind: 'cards';
      title?: string;
      description?: string;
      items: {
        title: string;
        body?: string;
        meta?: DemoCell;
        href?: string;
        actions?: DemoAction[];
      }[];
    }
  | { kind: 'callout'; tone: 'info' | 'warning'; title: string; body: string }
  /** A bespoke client composite, by key (see `demo-widgets.tsx`). */
  | { kind: 'widget'; widget: string };

export type DemoScreenSpec = {
  kpis?: DemoKpi[];
  /** Header buttons; the first is the primary action. */
  actions?: DemoForm[];
  sections?: DemoSection[];
  /** Tabs replace `sections` when present. */
  tabs?: { id: string; label: string; sections: DemoSection[] }[];
};
