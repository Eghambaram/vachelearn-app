'use client';

import * as React from 'react';
import { ArrowDown, ArrowUp, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useDemoNotice } from '@/features/demo-screens/demo-table';
import { NativeSelect } from './form-bits';
import { AttributeInput } from './organization-manager';
import { LockedHint } from './shared';
import type { CustomFieldDef, FieldType } from './types';

/*
 * Custom field configuration (PSD §4.4 B, §7.7): white-label each attribute, choose its type while it holds no values,
 * and set mandatory / visible / searchable / reportable / editable and the order. A live preview shows the form.
 * Demo: "Save" changes nothing (D-156 Needs decision; CLAUDE.md forbids generic custom0..n columns, so the real
 * model would be typed field definitions — see the decision row).
 */

const FLAGS = [
  ['mandatory', 'Required'],
  ['visible', 'Visible'],
  ['searchable', 'Searchable'],
  ['reportable', 'In reports'],
  ['editable', 'Editable'],
] as const;

export function CustomFieldsConfig({
  userFields,
  orgFields,
}: {
  userFields: readonly CustomFieldDef[];
  orgFields: readonly CustomFieldDef[];
}) {
  return (
    <section aria-labelledby="cf-title" className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 id="cf-title" className="text-lg font-semibold">
          Custom fields
        </h2>
        <p className="max-w-3xl text-sm text-muted-foreground">
          Give the extra fields your own names. The labels appear in the user form, user details,
          filters, reports and exports.
        </p>
      </div>
      <Tabs defaultValue="user">
        <TabsList>
          <TabsTrigger value="user">User fields ({userFields.length})</TabsTrigger>
          <TabsTrigger value="org">Organization fields ({orgFields.length})</TabsTrigger>
        </TabsList>
        <TabsContent value="user" className="pt-4">
          <FieldTable
            initial={userFields}
            caption="User custom fields: eight text and two date by default"
            types={['text', 'date']}
          />
        </TabsContent>
        <TabsContent value="org" className="pt-4">
          <FieldTable
            initial={orgFields}
            caption="Organization custom fields"
            types={['text', 'number', 'date', 'dropdown', 'boolean']}
          />
        </TabsContent>
      </Tabs>
    </section>
  );
}

const TYPE_LABEL: Record<FieldType, string> = {
  text: 'Text',
  number: 'Number',
  date: 'Date',
  dropdown: 'Dropdown',
  boolean: 'Yes / no',
};

function FieldTable({
  initial,
  caption,
  types,
}: {
  initial: readonly CustomFieldDef[];
  caption: string;
  types: readonly FieldType[];
}) {
  const [fields, setFields] = React.useState<CustomFieldDef[]>(() => [...initial]);
  const [preview, setPreview] = React.useState<Record<string, string>>({});
  const { notice, show } = useDemoNotice();
  const [announce, setAnnounce] = React.useState('');

  const patch = (key: string, p: Partial<CustomFieldDef>) =>
    setFields((all) => all.map((f) => (f.key === key ? { ...f, ...p } : f)));
  const move = (i: number, by: -1 | 1) => {
    const next = [...fields];
    const [f] = next.splice(i, 1);
    next.splice(i + by, 0, f!);
    setFields(next);
    setAnnounce(`${f!.label} moved to position ${i + by + 1} of ${fields.length}.`);
  };
  const empty = fields.some((f) => !f.label.trim());

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="flex flex-col gap-3">
        <div className="overflow-x-auto rounded-xl border bg-card">
          <Table>
            <TableCaption className="sr-only">{caption}. Demo data.</TableCaption>
            <TableHeader>
              <TableRow>
                <TableHead>Order</TableHead>
                <TableHead className="min-w-52">Display label</TableHead>
                <TableHead>Type</TableHead>
                {FLAGS.map(([, label]) => (
                  <TableHead key={label} className="text-center">
                    {label}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {fields.map((f, i) => (
                <TableRow key={f.key}>
                  <TableCell>
                    <div className="flex items-center gap-0.5">
                      <span className="w-5 text-xs text-muted-foreground tabular-nums">
                        {i + 1}
                      </span>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-7"
                        disabled={i === 0}
                        onClick={() => move(i, -1)}
                        aria-label={`Move ${f.label || f.defaultLabel} up`}
                      >
                        <ArrowUp aria-hidden="true" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-7"
                        disabled={i === fields.length - 1}
                        onClick={() => move(i, 1)}
                        aria-label={`Move ${f.label || f.defaultLabel} down`}
                      >
                        <ArrowDown aria-hidden="true" />
                      </Button>
                    </div>
                  </TableCell>
                  <TableCell>
                    <label htmlFor={`label-${f.key}`} className="sr-only">
                      Display label for {f.defaultLabel}
                    </label>
                    <Input
                      id={`label-${f.key}`}
                      value={f.label}
                      maxLength={60}
                      aria-invalid={!f.label.trim() || undefined}
                      onChange={(e) => patch(f.key, { label: e.target.value })}
                    />
                    <span className="mt-1 block text-xs text-muted-foreground">
                      {f.defaultLabel} · {f.filled} values stored
                    </span>
                  </TableCell>
                  <TableCell>
                    <label htmlFor={`type-${f.key}`} className="sr-only">
                      Type of {f.label || f.defaultLabel}
                    </label>
                    <NativeSelect
                      id={`type-${f.key}`}
                      value={f.type}
                      disabled={f.filled > 0}
                      aria-describedby={f.filled > 0 ? `type-lock-${f.key}` : undefined}
                      onChange={(e) => patch(f.key, { type: e.target.value as FieldType })}
                      className="w-32"
                    >
                      {types.map((t) => (
                        <option key={t} value={t}>
                          {TYPE_LABEL[t]}
                        </option>
                      ))}
                    </NativeSelect>
                    {f.filled > 0 ? (
                      <span id={`type-lock-${f.key}`} className="mt-1 block">
                        <LockedHint>Has values: changing needs a migration</LockedHint>
                      </span>
                    ) : null}
                  </TableCell>
                  {FLAGS.map(([flag, label]) => (
                    <TableCell key={flag} className="text-center">
                      <input
                        type="checkbox"
                        checked={f[flag]}
                        onChange={(e) => patch(f.key, { [flag]: e.target.checked })}
                        aria-label={`${label}: ${f.label || f.defaultLabel}`}
                        className="size-4 accent-[var(--vl-color-primary)]"
                      />
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        <p className="sr-only" role="status">
          {announce}
        </p>
        {empty ? (
          <p className="text-sm font-medium text-danger" role="alert">
            Every field needs a display label.
          </p>
        ) : null}
        <div className="flex flex-wrap gap-2">
          <Button
            disabled={empty}
            onClick={() =>
              show(
                'Configuration checked: labels are unique and types match stored values. Demo: nothing is saved. The real change is recorded in the audit log.',
              )
            }
          >
            Save configuration
          </Button>
          <Button variant="outline" onClick={() => setFields([...initial])}>
            <RotateCcw aria-hidden="true" />
            Undo changes
          </Button>
        </div>
        {notice}
      </div>
      <aside
        aria-labelledby="cf-preview"
        className="flex flex-col gap-3 rounded-xl border bg-muted/40 p-4"
      >
        <h3 id="cf-preview" className="text-sm font-semibold">
          Preview: how the form looks
        </h3>
        {fields
          .filter((f) => f.visible)
          .map((f) => (
            <AttributeInput
              key={f.key}
              field={{ ...f, label: f.label || f.defaultLabel }}
              idPrefix="preview-"
              value={preview[f.key] ?? ''}
              readOnly={!f.editable}
              onChange={(v) => setPreview((p) => ({ ...p, [f.key]: v }))}
            />
          ))}
        {fields.some((f) => !f.visible) ? (
          <p className="text-xs text-muted-foreground">
            Hidden:{' '}
            {fields
              .filter((f) => !f.visible)
              .map((f) => f.label)
              .join(', ')}
          </p>
        ) : null}
      </aside>
    </div>
  );
}
