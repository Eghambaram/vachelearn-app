'use client';

import * as React from 'react';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';

/*
 * Assessment builder (UI spec #24) on sample questions (D-150). Edits stay in the page; nothing is saved. The real
 * builder (slice 4.4) saves a draft version and the server checks it before publishing.
 */

type Option = { id: string; text: string; correct: boolean };
type Question = {
  id: string;
  stem: string;
  type: 'single' | 'multiple';
  points: number;
  options: Option[];
};

let seq = 100;
const id = () => `n${seq++}`;

const INITIAL: Question[] = [
  {
    id: 'q1',
    stem: 'Which extinguisher is used on electrical fires? (Demo)',
    type: 'single',
    points: 1,
    options: [
      { id: 'a', text: 'Water', correct: false },
      { id: 'b', text: 'CO₂', correct: true },
      { id: 'c', text: 'Foam', correct: false },
    ],
  },
  {
    id: 'q2',
    stem: 'Select every item of PPE required in the paint shop. (Demo)',
    type: 'multiple',
    points: 2,
    options: [
      { id: 'a', text: 'Respirator', correct: true },
      { id: 'b', text: 'Safety glasses', correct: true },
      { id: 'c', text: 'Ear defenders', correct: false },
      { id: 'd', text: 'Nitrile gloves', correct: true },
    ],
  },
  {
    id: 'q3',
    stem: 'Who may remove a lockout padlock? (Demo)',
    type: 'single',
    points: 1,
    options: [
      { id: 'a', text: 'The person who fitted it', correct: true },
      { id: 'b', text: 'Any supervisor', correct: false },
    ],
  },
];

/** What the server would refuse on publish; shown as a checklist so authors fix it before trying. */
function problems(questions: Question[]) {
  const found: string[] = [];
  questions.forEach((q, i) => {
    const n = i + 1;
    if (!q.stem.trim()) found.push(`Question ${n} has no text.`);
    if (q.options.length < 2) found.push(`Question ${n} needs at least two answers.`);
    const correct = q.options.filter((o) => o.correct).length;
    if (correct === 0) found.push(`Question ${n} has no correct answer.`);
    if (q.type === 'single' && correct > 1)
      found.push(`Question ${n} is single choice but has ${correct} correct answers.`);
  });
  return found;
}

export function AssessmentBuilder() {
  const [questions, setQuestions] = React.useState(INITIAL);
  const [passMark, setPassMark] = React.useState('80');
  const [shuffle, setShuffle] = React.useState(true);
  const [announce, setAnnounce] = React.useState('');
  const total = questions.reduce((s, q) => s + q.points, 0);
  const issues = problems(questions);

  const update = (qid: string, change: (q: Question) => Question) =>
    setQuestions((qs) => qs.map((q) => (q.id === qid ? change(q) : q)));

  function move(index: number, by: -1 | 1) {
    setQuestions((qs) => {
      const next = [...qs];
      const [q] = next.splice(index, 1);
      next.splice(index + by, 0, q!);
      return next;
    });
    setAnnounce(`Question moved to position ${index + by + 1} of ${questions.length}.`);
    requestAnimationFrame(() =>
      document.getElementById(`move-${by < 0 ? 'up' : 'down'}-${questions[index]!.id}`)?.focus(),
    );
  }

  function addQuestion() {
    const q: Question = {
      id: id(),
      stem: '',
      type: 'single',
      points: 1,
      options: [
        { id: id(), text: '', correct: false },
        { id: id(), text: '', correct: false },
      ],
    };
    setQuestions((qs) => [...qs, q]);
    setAnnounce(`Question ${questions.length + 1} added.`);
    requestAnimationFrame(() => document.getElementById(`stem-${q.id}`)?.focus());
  }

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1fr_20rem]">
      <div className="flex flex-col gap-4">
        <p className="sr-only" role="status">
          {announce}
        </p>
        {questions.map((q, i) => (
          <Card key={q.id}>
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
              <CardTitle>
                <h2 className="text-base font-semibold">Question {i + 1}</h2>
              </CardTitle>
              <div className="flex gap-1">
                <Button
                  id={`move-up-${q.id}`}
                  type="button"
                  variant="ghost"
                  size="icon"
                  disabled={i === 0}
                  onClick={() => move(i, -1)}
                  aria-label={`Move question ${i + 1} up`}
                >
                  <ArrowUp aria-hidden="true" />
                </Button>
                <Button
                  id={`move-down-${q.id}`}
                  type="button"
                  variant="ghost"
                  size="icon"
                  disabled={i === questions.length - 1}
                  onClick={() => move(i, 1)}
                  aria-label={`Move question ${i + 1} down`}
                >
                  <ArrowDown aria-hidden="true" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => {
                    setQuestions((qs) => qs.filter((x) => x.id !== q.id));
                    setAnnounce(`Question ${i + 1} removed.`);
                  }}
                  aria-label={`Remove question ${i + 1}`}
                >
                  <Trash2 aria-hidden="true" />
                </Button>
              </div>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor={`stem-${q.id}`}>Question text</Label>
                <Input
                  id={`stem-${q.id}`}
                  value={q.stem}
                  onChange={(e) => update(q.id, (x) => ({ ...x, stem: e.target.value }))}
                />
              </div>
              <div className="flex flex-wrap gap-4">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor={`type-${q.id}`}>Type</Label>
                  <select
                    id={`type-${q.id}`}
                    value={q.type}
                    onChange={(e) =>
                      update(q.id, (x) => ({ ...x, type: e.target.value as Question['type'] }))
                    }
                    className="h-9 rounded-md border bg-transparent px-3 text-sm"
                  >
                    <option value="single">Single choice</option>
                    <option value="multiple">Multiple select</option>
                  </select>
                </div>
                <div className="flex w-24 flex-col gap-1.5">
                  <Label htmlFor={`points-${q.id}`}>Points</Label>
                  <Input
                    id={`points-${q.id}`}
                    type="number"
                    min={1}
                    value={q.points}
                    onChange={(e) =>
                      update(q.id, (x) => ({
                        ...x,
                        points: Math.max(1, Number(e.target.value) || 1),
                      }))
                    }
                  />
                </div>
              </div>
              <fieldset className="flex flex-col gap-2">
                <legend className="mb-1 text-sm font-medium">
                  Answers — tick the {q.type === 'single' ? 'correct one' : 'correct ones'}
                </legend>
                {q.options.map((o, oi) => (
                  <div key={o.id} className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={o.correct}
                      onChange={(e) =>
                        update(q.id, (x) => ({
                          ...x,
                          options: x.options.map((y) =>
                            y.id === o.id ? { ...y, correct: e.target.checked } : y,
                          ),
                        }))
                      }
                      aria-label={`Answer ${oi + 1} is correct`}
                      className="size-4 accent-primary"
                    />
                    <Input
                      value={o.text}
                      aria-label={`Answer ${oi + 1}`}
                      onChange={(e) =>
                        update(q.id, (x) => ({
                          ...x,
                          options: x.options.map((y) =>
                            y.id === o.id ? { ...y, text: e.target.value } : y,
                          ),
                        }))
                      }
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() =>
                        update(q.id, (x) => ({
                          ...x,
                          options: x.options.filter((y) => y.id !== o.id),
                        }))
                      }
                      aria-label={`Remove answer ${oi + 1}`}
                    >
                      <Trash2 aria-hidden="true" />
                    </Button>
                  </div>
                ))}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="w-fit"
                  onClick={() =>
                    update(q.id, (x) => ({
                      ...x,
                      options: [...x.options, { id: id(), text: '', correct: false }],
                    }))
                  }
                >
                  <Plus aria-hidden="true" />
                  Add answer
                </Button>
              </fieldset>
            </CardContent>
          </Card>
        ))}
        <div className="flex flex-wrap gap-2">
          <Button type="button" onClick={addQuestion}>
            <Plus aria-hidden="true" />
            Add question
          </Button>
          <Button type="button" variant="outline" disabled title="Arrives with slice 4.4">
            Add from question bank
          </Button>
        </div>
      </div>

      <aside className="flex flex-col gap-4">
        <Card>
          <CardHeader>
            <CardTitle>
              <h2 className="text-base font-semibold">Settings</h2>
            </CardTitle>
            <CardDescription>
              {questions.length} questions · {total} points
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="pass-mark">Pass mark (%)</Label>
              <Input
                id="pass-mark"
                type="number"
                min={1}
                max={100}
                value={passMark}
                onChange={(e) => setPassMark(e.target.value)}
              />
            </div>
            <div className="flex items-center justify-between gap-3">
              <Label htmlFor="shuffle">Shuffle questions</Label>
              <Switch id="shuffle" checked={shuffle} onCheckedChange={setShuffle} />
            </div>
            <p className="text-sm text-muted-foreground">
              Time limit 20 minutes · 3 attempts · results shown after submitting (Demo)
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>
              <h2 className="text-base font-semibold">Before publishing</h2>
            </CardTitle>
          </CardHeader>
          <CardContent>
            {issues.length === 0 ? (
              <p className="text-sm text-success">
                Ready to publish: every question has a correct answer.
              </p>
            ) : (
              <ul className="flex list-disc flex-col gap-1 pl-5 text-sm text-danger">
                {issues.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </aside>
    </div>
  );
}
