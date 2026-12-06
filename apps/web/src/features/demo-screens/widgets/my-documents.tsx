'use client';

import * as React from 'react';
import {
  Building2,
  Download,
  Eye,
  FileText,
  FileType2,
  LayoutGrid,
  List,
  Presentation,
  Search,
  Star,
  Trash2,
  Upload,
  UserRound,
  X,
} from 'lucide-react';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { EmptyState } from '@/components/empty-state';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { formatFileSize } from '@/lib/format';
import { cn } from '@/lib/utils';
import { useDemoNotice } from '../demo-table';

/*
 * My documents (D-150 demo pass; feature D-153 Needs decision): reference material for a learner — SOPs, work
 * instructions, slide decks — from the organisation, plus files the learner adds. Sample rows are inline (client
 * modules never import `mocks/`). Added files stay in this page: they open from the browser's own copy and are never
 * uploaded or saved.
 */

type Kind = 'pdf' | 'word' | 'slides';
type Category = 'SOP' | 'Work instruction' | 'Reference' | 'Training slides' | 'Other';
type Doc = {
  id: string;
  title: string;
  kind: Kind;
  category: Category;
  sizeBytes: number;
  updated: string;
  source: 'organisation' | 'mine';
  owner: string;
  course?: string;
  pinned?: boolean;
  /** A browser-local copy of a file the learner added (object URL); never sent anywhere. */
  localUrl?: string;
};

const SAMPLE: Doc[] = [
  {
    id: 'd1',
    title: 'Lockout/tagout procedure v4 (Demo)',
    kind: 'pdf',
    category: 'SOP',
    sizeBytes: 1_840_000,
    updated: '2 Dec 2026',
    source: 'organisation',
    owner: 'Safety team (Demo)',
    course: 'Machine Guarding (Demo)',
    pinned: true,
  },
  {
    id: 'd2',
    title: 'Forklift pre-use checklist (Demo)',
    kind: 'pdf',
    category: 'Work instruction',
    sizeBytes: 420_000,
    updated: '28 Nov 2026',
    source: 'organisation',
    owner: 'Warehouse ops (Demo)',
    course: 'Forklift Operation Basics (Demo)',
  },
  {
    id: 'd3',
    title: 'Fire safety refresher slides (Demo)',
    kind: 'slides',
    category: 'Training slides',
    sizeBytes: 6_200_000,
    updated: '20 Nov 2026',
    source: 'organisation',
    owner: 'Training team (Demo)',
    course: 'Fire Safety Refresher (Demo)',
  },
  {
    id: 'd4',
    title: 'PPE matrix by work area (Demo)',
    kind: 'word',
    category: 'Reference',
    sizeBytes: 310_000,
    updated: '14 Nov 2026',
    source: 'organisation',
    owner: 'Safety team (Demo)',
  },
  {
    id: 'd5',
    title: 'Chemical spill response SOP (Demo)',
    kind: 'pdf',
    category: 'SOP',
    sizeBytes: 980_000,
    updated: '6 Nov 2026',
    source: 'organisation',
    owner: 'EHS (Demo)',
  },
  {
    id: 'd6',
    title: 'Shift handover template (Demo)',
    kind: 'word',
    category: 'Work instruction',
    sizeBytes: 120_000,
    updated: '30 Oct 2026',
    source: 'organisation',
    owner: 'Operations (Demo)',
  },
  {
    id: 'd7',
    title: 'My notes – conveyor maintenance (Demo)',
    kind: 'word',
    category: 'Other',
    sizeBytes: 86_000,
    updated: '25 Nov 2026',
    source: 'mine',
    owner: 'You',
  },
  {
    id: 'd8',
    title: 'Quality induction deck (Demo)',
    kind: 'slides',
    category: 'Training slides',
    sizeBytes: 3_400_000,
    updated: '18 Nov 2026',
    source: 'mine',
    owner: 'You',
  },
];

const CATEGORIES: Category[] = ['SOP', 'Work instruction', 'Reference', 'Training slides', 'Other'];
const KIND_LABEL: Record<Kind, string> = { pdf: 'PDF', word: 'Word', slides: 'PowerPoint' };
const KIND_ICON = { pdf: FileText, word: FileType2, slides: Presentation } as const;
const KIND_TILE: Record<Kind, string> = {
  pdf: 'bg-danger-subtle text-danger',
  word: 'bg-info-subtle text-info',
  slides: 'bg-warning-subtle text-warning',
};
const ACCEPT = '.pdf,.doc,.docx,.ppt,.pptx';
const MAX_BYTES = 25 * 1024 * 1024;

function kindOf(name: string): Kind | null {
  const ext = name.toLowerCase().split('.').pop();
  if (ext === 'pdf') return 'pdf';
  if (ext === 'doc' || ext === 'docx') return 'word';
  if (ext === 'ppt' || ext === 'pptx') return 'slides';
  return null;
}

type Tab = 'all' | 'organisation' | 'mine' | 'pinned';

export function MyDocuments() {
  const [docs, setDocs] = React.useState<Doc[]>(SAMPLE);
  const [tab, setTab] = React.useState<Tab>('all');
  const [query, setQuery] = React.useState('');
  const [kinds, setKinds] = React.useState<Kind[]>([]);
  const [category, setCategory] = React.useState<Category | 'all'>('all');
  const [view, setView] = React.useState<'grid' | 'list'>('grid');
  const [uploadOpen, setUploadOpen] = React.useState(false);
  const [preview, setPreview] = React.useState<Doc | null>(null);
  const { notice, show } = useDemoNotice();
  const searchId = React.useId();
  const categoryId = React.useId();

  // Object URLs for added files are released when the page goes away.
  const urls = React.useRef<string[]>([]);
  React.useEffect(() => () => urls.current.forEach((u) => URL.revokeObjectURL(u)), []);

  const needle = query.trim().toLowerCase();
  const shown = docs.filter(
    (d) =>
      (tab === 'all' || (tab === 'pinned' ? d.pinned : d.source === tab)) &&
      (kinds.length === 0 || kinds.includes(d.kind)) &&
      (category === 'all' || d.category === category) &&
      (!needle ||
        d.title.toLowerCase().includes(needle) ||
        (d.course ?? '').toLowerCase().includes(needle)),
  );
  const counts: Record<Tab, number> = {
    all: docs.length,
    organisation: docs.filter((d) => d.source === 'organisation').length,
    mine: docs.filter((d) => d.source === 'mine').length,
    pinned: docs.filter((d) => d.pinned).length,
  };
  const filtered = kinds.length > 0 || category !== 'all' || needle !== '';

  const togglePin = (id: string) =>
    setDocs((list) => list.map((d) => (d.id === id ? { ...d, pinned: !d.pinned } : d)));

  function open(doc: Doc) {
    if (doc.localUrl) window.open(doc.localUrl, '_blank', 'noopener,noreferrer');
    else setPreview(doc);
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <Tabs value={tab} onValueChange={(v) => setTab(v as Tab)}>
          <TabsList className="h-auto flex-wrap">
            {(
              [
                ['all', 'All'],
                ['organisation', 'From my organisation'],
                ['mine', 'My uploads'],
                ['pinned', 'Pinned'],
              ] as const
            ).map(([value, label]) => (
              <TabsTrigger key={value} value={value}>
                {label}
                <span className="ml-1.5 rounded-full bg-muted px-1.5 text-xs tabular-nums">
                  {counts[value]}
                </span>
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <Button type="button" onClick={() => setUploadOpen(true)}>
          <Upload aria-hidden="true" />
          Add document
        </Button>
      </div>

      <div
        role="search"
        aria-label="Find documents"
        className="flex flex-col gap-3 rounded-xl border bg-card p-3 md:flex-row md:flex-wrap md:items-end"
      >
        <div className="flex flex-col gap-1.5 md:w-72">
          <Label htmlFor={searchId}>Search</Label>
          <div className="relative">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              id={searchId}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Title or course"
              className="pl-8"
            />
          </div>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={categoryId}>Type of document</Label>
          <select
            id={categoryId}
            value={category}
            onChange={(e) => setCategory(e.target.value as Category | 'all')}
            className="h-9 rounded-md border bg-transparent px-3 text-sm md:w-48"
          >
            <option value="all">Any type</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
        <fieldset className="flex flex-col gap-1.5">
          <legend className="mb-1.5 text-sm font-medium">File format</legend>
          <div className="flex flex-wrap gap-1.5">
            {(Object.keys(KIND_LABEL) as Kind[]).map((k) => {
              const on = kinds.includes(k);
              return (
                <button
                  key={k}
                  type="button"
                  aria-pressed={on}
                  onClick={() =>
                    setKinds((list) => (on ? list.filter((x) => x !== k) : [...list, k]))
                  }
                  className={cn(
                    'h-9 rounded-full border px-3 text-sm font-medium transition-colors',
                    on ? 'border-transparent bg-primary text-primary-foreground' : 'hover:bg-muted',
                  )}
                >
                  {KIND_LABEL[k]}
                </button>
              );
            })}
          </div>
        </fieldset>
        <div className="flex items-center gap-1 md:ml-auto">
          {filtered ? (
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setQuery('');
                setKinds([]);
                setCategory('all');
              }}
            >
              Clear filters
            </Button>
          ) : null}
          <div role="group" aria-label="Layout" className="flex rounded-lg border p-0.5">
            <ViewButton active={view === 'grid'} label="Grid" onClick={() => setView('grid')}>
              <LayoutGrid aria-hidden="true" />
            </ViewButton>
            <ViewButton active={view === 'list'} label="List" onClick={() => setView('list')}>
              <List aria-hidden="true" />
            </ViewButton>
          </div>
        </div>
      </div>

      <p className="text-sm text-muted-foreground" aria-live="polite">
        {shown.length === 1 ? '1 document' : `${shown.length} documents`}
      </p>
      {notice}

      {shown.length === 0 ? (
        <EmptyState
          headingLevel="h2"
          title={tab === 'mine' && !filtered ? 'No uploads yet' : 'No documents match'}
          description={
            tab === 'mine' && !filtered
              ? 'Add PDFs, Word files or slide decks you want to keep with your training.'
              : 'Try another word, type or format.'
          }
          action={
            tab === 'mine' && !filtered ? (
              <Button type="button" onClick={() => setUploadOpen(true)}>
                <Upload aria-hidden="true" />
                Add document
              </Button>
            ) : undefined
          }
        />
      ) : view === 'grid' ? (
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {shown.map((doc) => (
            <li key={doc.id}>
              <DocCard
                doc={doc}
                onOpen={() => open(doc)}
                onPin={() => togglePin(doc.id)}
                onDownload={() =>
                  show(`Demo — downloading “${doc.title}” works once documents are connected.`)
                }
                onRemove={() => {
                  setDocs((list) => list.filter((d) => d.id !== doc.id));
                  show(`Demo — “${doc.title}” was removed from this page only.`);
                }}
              />
            </li>
          ))}
        </ul>
      ) : (
        <ul className="flex flex-col divide-y rounded-xl border bg-card">
          {shown.map((doc) => (
            <li key={doc.id} className="flex flex-col gap-3 p-3 sm:flex-row sm:items-center">
              <DocSummary doc={doc} />
              <div className="flex shrink-0 gap-1.5 sm:ml-auto">
                <DocActions
                  doc={doc}
                  onOpen={() => open(doc)}
                  onPin={() => togglePin(doc.id)}
                  onDownload={() =>
                    show(`Demo — downloading “${doc.title}” works once documents are connected.`)
                  }
                  onRemove={() => {
                    setDocs((list) => list.filter((d) => d.id !== doc.id));
                    show(`Demo — “${doc.title}” was removed from this page only.`);
                  }}
                />
              </div>
            </li>
          ))}
        </ul>
      )}

      <UploadDialog
        open={uploadOpen}
        onOpenChange={setUploadOpen}
        onAdd={(doc, url) => {
          urls.current.push(url);
          setDocs((list) => [doc, ...list]);
          setTab('mine');
          show(
            `Demo — “${doc.title}” was added to this page only. It opens from your browser and is not uploaded.`,
          );
        }}
      />

      <Dialog open={preview !== null} onOpenChange={(o) => !o && setPreview(null)}>
        <DialogContent className="sm:max-w-xl">
          {preview ? (
            <>
              <DialogHeader>
                <DialogTitle>{preview.title}</DialogTitle>
                <DialogDescription>
                  {KIND_LABEL[preview.kind]} · {preview.category} ·{' '}
                  {formatFileSize(preview.sizeBytes)}
                </DialogDescription>
              </DialogHeader>
              <div
                aria-hidden="true"
                className="flex aspect-[4/3] flex-col gap-3 rounded-lg border bg-muted/40 p-6"
              >
                <div className="h-4 w-2/3 rounded bg-muted" />
                <div className="h-3 w-full rounded bg-muted" />
                <div className="h-3 w-11/12 rounded bg-muted" />
                <div className="h-3 w-5/6 rounded bg-muted" />
                <div className="mt-4 h-24 w-full rounded bg-muted" />
                <div className="h-3 w-3/4 rounded bg-muted" />
              </div>
              <p className="text-sm text-muted-foreground">
                Demo — the document preview appears here once documents are connected. Shared by{' '}
                {preview.owner}, updated {preview.updated}
                {preview.course ? `, used in ${preview.course}` : ''}.
              </p>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setPreview(null)}>
                  Close
                </Button>
              </DialogFooter>
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function ViewButton({
  active,
  label,
  onClick,
  children,
}: {
  active: boolean;
  label: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      aria-label={label}
      onClick={onClick}
      className={cn(
        'flex size-8 items-center justify-center rounded-md [&_svg]:size-4',
        active ? 'bg-muted text-foreground' : 'text-muted-foreground hover:text-foreground',
      )}
    >
      {children}
    </button>
  );
}

function DocSummary({ doc }: { doc: Doc }) {
  const Icon = KIND_ICON[doc.kind];
  return (
    <div className="flex min-w-0 items-start gap-3">
      <span
        aria-hidden="true"
        className={cn(
          'flex size-11 shrink-0 items-center justify-center rounded-xl',
          KIND_TILE[doc.kind],
        )}
      >
        <Icon className="size-5" />
      </span>
      <div className="flex min-w-0 flex-col gap-1">
        <p className="font-medium leading-snug">
          {doc.title}
          {doc.pinned ? (
            <>
              {' '}
              <span className="sr-only">(pinned)</span>
            </>
          ) : null}
        </p>
        <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
          <span className="rounded-full border px-2 py-0.5 font-medium text-foreground">
            {doc.category}
          </span>
          <span>{KIND_LABEL[doc.kind]}</span>
          <span aria-hidden="true">·</span>
          <span>{formatFileSize(doc.sizeBytes)}</span>
          <span aria-hidden="true">·</span>
          <span>Updated {doc.updated}</span>
        </p>
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          {doc.source === 'organisation' ? (
            <Building2 aria-hidden="true" className="size-3.5" />
          ) : (
            <UserRound aria-hidden="true" className="size-3.5" />
          )}
          {doc.owner}
          {doc.course ? ` · ${doc.course}` : ''}
        </p>
      </div>
    </div>
  );
}

type ActionProps = {
  doc: Doc;
  onOpen: () => void;
  onPin: () => void;
  onDownload: () => void;
  onRemove: () => void;
};

function DocActions({ doc, onOpen, onPin, onDownload, onRemove }: ActionProps) {
  const name = (
    <>
      {' '}
      <span className="sr-only">{doc.title}</span>
    </>
  );
  return (
    <>
      <Button type="button" size="sm" variant="outline" onClick={onOpen}>
        <Eye aria-hidden="true" />
        Open{name}
      </Button>
      <Button
        type="button"
        size="sm"
        variant="ghost"
        aria-pressed={Boolean(doc.pinned)}
        onClick={onPin}
        aria-label={`Pin ${doc.title}`}
      >
        <Star aria-hidden="true" className={cn(doc.pinned && 'fill-current text-warning')} />
      </Button>
      {doc.source === 'organisation' ? (
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={onDownload}
          aria-label={`Download ${doc.title}`}
        >
          <Download aria-hidden="true" />
        </Button>
      ) : (
        <ConfirmDialog
          trigger={
            <Button type="button" size="sm" variant="ghost" aria-label={`Remove ${doc.title}`}>
              <Trash2 aria-hidden="true" />
            </Button>
          }
          title="Remove this document?"
          impact={`“${doc.title}” is removed from My documents. Demo — nothing is saved.`}
          confirmLabel="Remove document"
          destructive
          onConfirm={onRemove}
        />
      )}
    </>
  );
}

function DocCard(props: ActionProps) {
  return (
    <div className="flex h-full flex-col gap-4 rounded-2xl border bg-card p-4 shadow-sm transition-shadow hover:shadow-md">
      <DocSummary doc={props.doc} />
      <div className="mt-auto flex flex-wrap gap-1.5 border-t pt-3">
        <DocActions {...props} />
      </div>
    </div>
  );
}

function UploadDialog({
  open,
  onOpenChange,
  onAdd,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAdd: (doc: Doc, url: string) => void;
}) {
  const [file, setFile] = React.useState<File | null>(null);
  const [title, setTitle] = React.useState('');
  const [category, setCategory] = React.useState<Category>('Reference');
  const [error, setError] = React.useState<string | null>(null);
  const [dragging, setDragging] = React.useState(false);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const fileId = React.useId();
  const titleId = React.useId();
  const catId = React.useId();
  const errorId = React.useId();

  function reset() {
    setFile(null);
    setTitle('');
    setCategory('Reference');
    setError(null);
  }

  function pick(f: File | undefined) {
    if (!f) return;
    if (!kindOf(f.name)) {
      setError('Choose a PDF, Word (.doc, .docx) or PowerPoint (.ppt, .pptx) file.');
      return;
    }
    if (f.size > MAX_BYTES) {
      setError(`This file is ${formatFileSize(f.size)}. The limit is 25 MB.`);
      return;
    }
    setError(null);
    setFile(f);
    if (!title) setTitle(f.name.replace(/\.[^.]+$/, ''));
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!file) {
      setError('Choose a file to add.');
      inputRef.current?.focus();
      return;
    }
    const url = URL.createObjectURL(file);
    onAdd(
      {
        id: `local-${Date.now()}`,
        title: title.trim() || file.name,
        kind: kindOf(file.name)!,
        category,
        sizeBytes: file.size,
        updated: 'Just now',
        source: 'mine',
        owner: 'You',
        localUrl: url,
      },
      url,
    );
    reset();
    onOpenChange(false);
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) reset();
        onOpenChange(o);
      }}
    >
      <DialogContent className="sm:max-w-lg">
        <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
          <DialogHeader>
            <DialogTitle>Add a document</DialogTitle>
            <DialogDescription>
              PDF, Word or PowerPoint, up to 25 MB. Demo — the file stays in this browser and is not
              uploaded.
            </DialogDescription>
          </DialogHeader>

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              pick(e.dataTransfer.files[0]);
            }}
            className={cn(
              'flex flex-col items-center gap-2 rounded-xl border-2 border-dashed p-6 text-center transition-colors',
              dragging ? 'border-primary bg-primary/5' : 'border-border',
              error && 'border-danger',
            )}
          >
            {file ? (
              <div className="flex w-full items-center gap-3 text-left">
                <DocSummary
                  doc={{
                    id: 'pending',
                    title: file.name,
                    kind: kindOf(file.name)!,
                    category,
                    sizeBytes: file.size,
                    updated: 'Just now',
                    source: 'mine',
                    owner: 'You',
                  }}
                />
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="ml-auto"
                  aria-label="Choose another file"
                  onClick={() => setFile(null)}
                >
                  <X aria-hidden="true" />
                </Button>
              </div>
            ) : (
              <>
                <Upload aria-hidden="true" className="size-8 text-muted-foreground" />
                <p className="text-sm font-medium">Drag a file here</p>
                <p className="text-xs text-muted-foreground">or</p>
                <Label
                  htmlFor={fileId}
                  className="cursor-pointer rounded-md border bg-card px-3 py-2 text-sm font-medium hover:bg-muted has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring"
                >
                  Choose a file
                  <input
                    ref={inputRef}
                    id={fileId}
                    type="file"
                    accept={ACCEPT}
                    aria-invalid={error ? true : undefined}
                    aria-describedby={error ? errorId : undefined}
                    className="sr-only"
                    onChange={(e) => pick(e.target.files?.[0])}
                  />
                </Label>
              </>
            )}
          </div>
          {error ? (
            <p id={errorId} role="alert" className="text-sm text-danger">
              {error}
            </p>
          ) : null}

          <div className="flex flex-col gap-1.5">
            <Label htmlFor={titleId}>Title</Label>
            <Input id={titleId} value={title} onChange={(e) => setTitle(e.target.value)} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={catId}>Type of document</Label>
            <select
              id={catId}
              value={category}
              onChange={(e) => setCategory(e.target.value as Category)}
              className="h-9 rounded-md border bg-transparent px-3 text-sm"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit">
              <Upload aria-hidden="true" />
              Add document
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
