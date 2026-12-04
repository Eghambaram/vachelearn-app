'use client';

import * as React from 'react';
import { FormField } from '@/components/form-field';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { getMessages } from '@/lib/i18n';
import type { DemoField, DemoForm } from './types';

// English only for now (D-028); becomes per-request when a second language is added.
const t = getMessages();
const d = t.demoScreens;

/**
 * A form on a demo screen (D-150): opens in a dialog, checks required fields like the real form will, then closes and
 * says plainly that nothing was saved — never a fake success. `trigger` replaces the default button (e.g. a menu item).
 */
export function DemoFormDialog({
  form,
  onDone,
  trigger,
  variant = 'default',
}: {
  form: DemoForm;
  /** Called with the "not saved" message after a valid submit. */
  onDone: (message: string) => void;
  trigger?: React.ReactNode;
  variant?: 'default' | 'outline';
}) {
  const [open, setOpen] = React.useState(false);
  const [values, setValues] = React.useState<Record<string, string>>({});
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const formId = React.useId();

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const found: Record<string, string> = {};
    for (const field of form.fields) {
      if ('required' in field && field.required && !values[field.id]?.trim()) {
        found[field.id] = d.fieldRequired(field.label);
      }
    }
    setErrors(found);
    if (Object.keys(found).length > 0) {
      // After the errors render: the first control FormField marked invalid.
      requestAnimationFrame(() =>
        document
          .getElementById(formId)
          ?.querySelector<HTMLElement>('[aria-invalid="true"]')
          ?.focus(),
      );
      return;
    }
    setOpen(false);
    setValues({});
    onDone(d.notSaved(form.title));
  }

  const set = (id: string, value: string) => {
    setValues((v) => ({ ...v, [id]: value }));
    setErrors((e) => ({ ...e, [id]: '' }));
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setErrors({});
      }}
    >
      <DialogTrigger asChild>
        {trigger ?? (
          <Button type="button" variant={variant}>
            {form.trigger}
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{form.title}</DialogTitle>
          <DialogDescription>{form.description ?? d.note}</DialogDescription>
        </DialogHeader>
        <form id={formId} onSubmit={submit} noValidate className="flex flex-col gap-4">
          {form.fields.map((field) => (
            <Field
              key={field.id}
              field={field}
              id={`${formId}-${field.id}`}
              value={values[field.id] ?? ''}
              error={errors[field.id] || undefined}
              onChange={(v) => set(field.id, v)}
            />
          ))}
        </form>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => setOpen(false)}>
            {d.cancel}
          </Button>
          <Button type="submit" form={formId}>
            {form.submit}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Field({
  field,
  id,
  value,
  error,
  onChange,
}: {
  field: DemoField;
  id: string;
  value: string;
  error?: string;
  onChange: (value: string) => void;
}) {
  if (field.kind === 'checkbox') {
    return (
      <div className="flex items-start gap-3">
        <Checkbox
          id={id}
          checked={value === 'true'}
          onCheckedChange={(checked) => onChange(checked === true ? 'true' : '')}
          aria-describedby={field.help ? `${id}-help` : undefined}
          className="mt-0.5"
        />
        <div className="flex flex-col gap-0.5">
          <label htmlFor={id} className="text-sm font-medium">
            {field.label}
          </label>
          {field.help ? (
            <p id={`${id}-help`} className="text-sm text-muted-foreground">
              {field.help}
            </p>
          ) : null}
        </div>
      </div>
    );
  }
  if (field.kind === 'radio') {
    return (
      <fieldset className="flex flex-col gap-2">
        <legend className="text-sm font-medium">{field.label}</legend>
        {field.help ? <p className="text-sm text-muted-foreground">{field.help}</p> : null}
        {field.options.map((option, i) => (
          <label
            key={option.value}
            className="flex cursor-pointer items-start gap-3 rounded-lg border p-3 has-[:checked]:border-primary has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring"
          >
            <input
              id={i === 0 ? id : undefined}
              type="radio"
              name={id}
              value={option.value}
              checked={(value || field.options[0]!.value) === option.value}
              onChange={() => onChange(option.value)}
              className="mt-1 size-4 accent-primary"
            />
            <span className="flex flex-col gap-0.5">
              <span className="text-sm font-medium">{option.label}</span>
              {option.help ? (
                <span className="text-sm text-muted-foreground">{option.help}</span>
              ) : null}
            </span>
          </label>
        ))}
      </fieldset>
    );
  }
  return (
    <FormField
      label={field.label}
      help={field.help}
      error={error}
      required={'required' in field ? field.required : undefined}
    >
      {(control) => {
        const props = control;
        if (field.kind === 'textarea') {
          return <Textarea {...props} value={value} onChange={(e) => onChange(e.target.value)} />;
        }
        if (field.kind === 'select') {
          return (
            <Select value={value || undefined} onValueChange={onChange}>
              <SelectTrigger {...props} className="w-full">
                <SelectValue placeholder={field.label}>
                  {field.options.find((o) => o.value === value)?.label}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {field.options.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          );
        }
        return (
          <Input
            {...props}
            type={field.kind === 'number' ? 'number' : field.kind === 'date' ? 'date' : 'text'}
            placeholder={field.kind === 'text' ? field.placeholder : undefined}
            value={value}
            autoComplete="off"
            onChange={(e) => onChange(e.target.value)}
          />
        );
      }}
    </FormField>
  );
}
