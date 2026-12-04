'use client';

import * as React from 'react';
import { Info } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { forgotPassword } from '@/lib/api/auth';
import { getMessages } from '@/lib/i18n';

// English only for now (D-028); becomes per-request when a second language is added.
const t = getMessages();
const p = t.profile;

/**
 * Live: asks the API to email the signed-in user a set-password link (`POST /auth/password/forgot`, D-087). The API
 * answers 202 whether or not the address exists, so the message never claims more than that.
 */
export function PasswordLink({ email, demo }: { email: string; demo: boolean }) {
  const [state, setState] = React.useState<'idle' | 'sending' | 'sent' | 'failed'>('idle');
  if (demo) return <p className="text-sm text-muted-foreground">{p.demoPassword}</p>;
  return (
    <div className="flex flex-col items-start gap-3">
      <Button
        type="button"
        variant="outline"
        disabled={state === 'sending' || state === 'sent'}
        onClick={async () => {
          setState('sending');
          const result = await forgotPassword({ email });
          setState(result.ok ? 'sent' : 'failed');
        }}
      >
        {state === 'sending' ? p.sending : p.sendLink}
      </Button>
      <p role="status" className="text-sm empty:hidden">
        {state === 'sent' ? p.linkSent(email) : state === 'failed' ? p.linkFailed : ''}
      </p>
    </div>
  );
}

/** Notification preferences (UI spec #46, slice 5.6) as a demo section (D-150): choices stay in the page. */
export function NotificationPreferences() {
  const [checked, setChecked] = React.useState<Record<string, boolean>>({
    assigned: true,
    reminders: true,
    certificates: true,
    sessions: false,
  });
  const [saved, setSaved] = React.useState(false);
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        setSaved(true);
      }}
    >
      <fieldset className="flex flex-col gap-3">
        <legend className="sr-only">{p.notifications}</legend>
        {p.notificationOptions.map((o) => (
          <div key={o.id} className="flex items-center gap-3">
            <Checkbox
              id={`pref-${o.id}`}
              checked={checked[o.id] ?? false}
              onCheckedChange={(v) => {
                setChecked((s) => ({ ...s, [o.id]: v === true }));
                setSaved(false);
              }}
            />
            <label htmlFor={`pref-${o.id}`} className="text-sm">
              {o.label}
            </label>
          </div>
        ))}
      </fieldset>
      <Button type="submit" className="w-fit">
        {p.savePreferences}
      </Button>
      <div role="status" className="empty:hidden">
        {saved ? (
          <p className="flex items-start gap-2 rounded-lg border border-info/40 bg-info-subtle px-3 py-2 text-sm text-info">
            <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            {p.preferencesNotSaved}
          </p>
        ) : null}
      </div>
    </form>
  );
}
