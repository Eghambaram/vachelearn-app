'use client';

import * as React from 'react';
import { StatusBadge } from '@/components/status-badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

/*
 * Attendance sheet (UI spec #37) on a sample roster (D-150). Marks stay in the page; nothing is saved. The real sheet
 * (slice 5.5) saves each mark with the instructor and time, append-only.
 */

const MARKS = ['present', 'late', 'absent', 'excused'] as const;
type Mark = (typeof MARKS)[number];
const LABEL: Record<Mark, string> = {
  present: 'Present',
  late: 'Late',
  absent: 'Absent',
  excused: 'Excused',
};

// Sample roster, inline: client modules never import `mocks/` (client-boundary test).
const ROSTER = [
  'Asha Patel',
  'Ravi Kumar',
  'Meera Iyer',
  'Daniel Brooks',
  'Sofia Martinez',
  'Arjun Nair',
  'Priya Shah',
  'Liam Carter',
  'Fatima Khan',
  'Vikram Rao',
  'Emma Wilson',
  'Karthik Menon',
  'Neha Gupta',
  'Omar Haddad',
].map((name) => `${name} (Demo)`);

export function AttendanceSheet() {
  const [marks, setMarks] = React.useState<Record<string, Mark | undefined>>({});
  const [message, setMessage] = React.useState('');
  const done = ROSTER.filter((p) => marks[p]).length;

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
        <CardTitle>
          <h2 className="text-base font-semibold">Roster</h2>
        </CardTitle>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-muted-foreground" aria-live="polite">
            {done} of {ROSTER.length} marked
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() =>
              setMarks(Object.fromEntries(ROSTER.map((p) => [p, marks[p] ?? 'present'])))
            }
          >
            Mark the rest present
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={done === 0}
            onClick={() =>
              setMessage(
                `Demo — attendance for ${done} learners was not saved. This works once the screen is connected.`,
              )
            }
          >
            Save attendance
          </Button>
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <p role="status" className="text-sm text-info empty:hidden">
          {message}
        </p>
        <ul className="flex flex-col divide-y">
          {ROSTER.map((person) => {
            const mark = marks[person];
            return (
              <li
                key={person}
                className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-center gap-3">
                  <span className="font-medium">{person}</span>
                  {mark ? <StatusBadge entity="attendance" status={mark} /> : null}
                </div>
                <fieldset className="flex flex-wrap gap-1.5">
                  <legend className="sr-only">Attendance for {person}</legend>
                  {MARKS.map((m) => (
                    <label
                      key={m}
                      className="inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-md border px-2.5 text-sm has-[:checked]:border-primary has-[:checked]:bg-primary/10 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring"
                    >
                      <input
                        type="radio"
                        name={`att-${person}`}
                        value={m}
                        checked={mark === m}
                        onChange={() => setMarks((s) => ({ ...s, [person]: m }))}
                        className="size-3.5 accent-primary"
                      />
                      {LABEL[m]}
                    </label>
                  ))}
                </fieldset>
              </li>
            );
          })}
        </ul>
      </CardContent>
    </Card>
  );
}
