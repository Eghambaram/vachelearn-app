'use client';

import * as React from 'react';
import type { ContentItemKind, ContentItemSummary } from '@vachelearn/contracts';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { listContentItems } from '@/lib/api/content-library';
import { formatFileSize } from '@/lib/format';
import { getMessages } from '@/lib/i18n';

// English only for now (D-028); becomes per-request when a second language is added.
const t = getMessages();
const l = t.contentLibrary;

type State =
  | { status: 'loading' }
  | { status: 'failed' }
  | { status: 'ready'; items: ContentItemSummary[]; nextCursor: string | null };

/**
 * "Choose from the library" in the lesson panel (Slice 3.9b, D-158): active items of the lesson's kind, by title,
 * searchable. Failed files are not offered (the API refuses them); the API checks the choice again when the lesson is
 * saved (an item archived meanwhile is refused there). Choosing only fills the panel — nothing is saved until "Save".
 */
export function LibraryPicker({
  kind,
  onChoose,
}: {
  kind: ContentItemKind;
  onChoose: (item: ContentItemSummary) => void;
}) {
  const [open, setOpen] = React.useState(false);
  const [search, setSearch] = React.useState('');
  const [state, setState] = React.useState<State>({ status: 'loading' });
  const [more, setMore] = React.useState(false);
  const timer = React.useRef<ReturnType<typeof setTimeout>>(undefined);
  const typeName = l.types[kind].toLowerCase();

  const load = React.useCallback(
    async (query: string, cursor?: string) => {
      const result = await listContentItems({
        kind,
        status: 'active',
        sort: 'title',
        limit: 25,
        search: query.trim() || undefined,
        cursor,
      });
      if (!result.ok) return setState({ status: 'failed' });
      const usable = result.data.data.filter((i) => i.file.status !== 'failed');
      setState((prev) => ({
        status: 'ready',
        items: cursor && prev.status === 'ready' ? [...prev.items, ...usable] : usable,
        nextCursor: result.data.page.nextCursor,
      }));
    },
    [kind],
  );

  function changeOpen(next: boolean) {
    setOpen(next);
    if (next) {
      setSearch('');
      setState({ status: 'loading' });
      void load('');
    }
  }

  function changeSearch(value: string) {
    setSearch(value);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      setState({ status: 'loading' });
      void load(value);
    }, 300);
  }

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogTrigger asChild>
        <Button type="button" variant="outline" size="sm" className="self-start">
          {l.pickerOpen}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{l.pickerTitle(typeName)}</DialogTitle>
          <DialogDescription>{l.pickerDescription}</DialogDescription>
        </DialogHeader>
        <label className="flex flex-col gap-1 text-sm font-medium">
          {l.pickerSearch}
          <Input
            type="search"
            value={search}
            autoComplete="off"
            maxLength={100}
            onChange={(e) => changeSearch(e.target.value)}
          />
        </label>
        <div aria-live="polite" className="flex flex-col gap-2">
          {state.status === 'loading' ? (
            <p className="text-sm text-muted-foreground">{l.pickerLoading}</p>
          ) : state.status === 'failed' ? (
            <div className="flex items-center gap-3 text-sm">
              <span className="text-danger">{l.pickerFailed}</span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setState({ status: 'loading' });
                  void load(search);
                }}
              >
                {l.pickerRetry}
              </Button>
            </div>
          ) : state.items.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {search.trim() ? l.noMatchTitle : l.pickerEmpty(typeName)}
            </p>
          ) : (
            <ul className="flex flex-col divide-y rounded-lg border">
              {state.items.map((item) => (
                <li key={item.id} className="flex items-center gap-3 px-3 py-2">
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="font-medium break-words">{item.title}</span>
                    <span className="text-xs break-all text-muted-foreground">
                      {item.file.fileName} · {formatFileSize(item.file.sizeBytes)}
                      {item.file.status !== 'ready' ? ` · ${l.fileState[item.file.status]}` : ''}
                    </span>
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => {
                      onChoose(item);
                      setOpen(false);
                    }}
                  >
                    {l.pickerChoose} <span className="sr-only">{`: ${item.title}`}</span>
                  </Button>
                </li>
              ))}
            </ul>
          )}
          {state.status === 'ready' && state.nextCursor ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="self-start"
              aria-disabled={more || undefined}
              onClick={async () => {
                if (more || !state.nextCursor) return;
                setMore(true);
                await load(search, state.nextCursor);
                setMore(false);
              }}
            >
              {l.pickerMore}
            </Button>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}
