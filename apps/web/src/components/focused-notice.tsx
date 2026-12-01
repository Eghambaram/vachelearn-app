'use client';

import { InlineAlert, useFocusOnChange } from '@/components/inline-alert';

/**
 * A message for a change made on the previous page (e.g. "Branch added." after creating one), or for one refused
 * there: shown and focused on arrival, so the result is announced although the form that made it is gone (WCAG 2.4.3,
 * 4.1.3). Focus follows the message, so a new one at the same place is announced too (UX review 3.6b).
 */
export function FocusedNotice({
  message,
  tone = 'success',
}: {
  message: string;
  tone?: 'success' | 'danger';
}) {
  const ref = useFocusOnChange<HTMLDivElement>(message);
  return (
    <InlineAlert ref={ref} tone={tone} className="max-w-2xl">
      {message}
    </InlineAlert>
  );
}
