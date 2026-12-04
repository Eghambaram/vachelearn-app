'use client';

import * as React from 'react';
import { Award } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';

/*
 * Certificate template editor (UI spec #25) on sample values (D-150). The preview uses the design tokens and the
 * tenant's name only; the real template (slice 4.6) renders the PDF on the server, with the brand colour (D-147).
 */
export function CertificateTemplate() {
  const [title, setTitle] = React.useState('Certificate of Completion');
  const [body, setBody] = React.useState(
    'has successfully completed the course and passed its assessment.',
  );
  const [signatory, setSignatory] = React.useState('Asha Patel (Demo), Head of Training');
  const [showExpiry, setShowExpiry] = React.useState(true);
  const [showScore, setShowScore] = React.useState(false);
  const [message, setMessage] = React.useState('');

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-[22rem_1fr]">
      <Card>
        <CardHeader>
          <CardTitle>
            <h2 className="text-base font-semibold">Default template</h2>
          </CardTitle>
          <CardDescription>
            Used by every course unless the course picks another. Changes apply to certificates
            issued from now on; issued ones never change.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="ct-title">Heading</Label>
            <Input id="ct-title" value={title} onChange={(e) => setTitle(e.target.value)} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="ct-body">Wording after the learner’s name</Label>
            <Textarea id="ct-body" value={body} onChange={(e) => setBody(e.target.value)} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="ct-sign">Signed by</Label>
            <Input id="ct-sign" value={signatory} onChange={(e) => setSignatory(e.target.value)} />
          </div>
          <div className="flex items-center justify-between gap-3">
            <Label htmlFor="ct-expiry">Show the expiry date</Label>
            <Switch id="ct-expiry" checked={showExpiry} onCheckedChange={setShowExpiry} />
          </div>
          <div className="flex items-center justify-between gap-3">
            <Label htmlFor="ct-score">Show the score</Label>
            <Switch id="ct-score" checked={showScore} onCheckedChange={setShowScore} />
          </div>
          <Button
            type="button"
            onClick={() =>
              setMessage(
                'Demo — the template was not saved. This works once the screen is connected.',
              )
            }
          >
            Save template
          </Button>
          <p role="status" className="text-sm text-info empty:hidden">
            {message}
          </p>
        </CardContent>
      </Card>

      <section aria-labelledby="ct-preview" className="flex flex-col gap-2">
        <h2 id="ct-preview" className="text-base font-semibold">
          Preview (sample learner)
        </h2>
        <div className="flex aspect-[1.414] w-full flex-col items-center justify-center gap-3 rounded-lg border-8 border-double border-primary/40 bg-card p-6 text-center shadow-sm sm:gap-4 sm:p-10">
          <Award aria-hidden="true" className="size-10 text-primary" />
          <p className="text-xs tracking-widest text-muted-foreground uppercase">
            Demo Manufacturing Co
          </p>
          <p className="text-2xl font-semibold sm:text-3xl">{title || 'Heading'}</p>
          <p className="text-sm text-muted-foreground">This certifies that</p>
          <p className="text-xl font-semibold text-primary sm:text-2xl">Ravi Kumar (Demo)</p>
          <p className="max-w-md text-sm">{body}</p>
          <p className="font-medium">Fire Safety Refresher (Demo)</p>
          <div className="flex flex-wrap justify-center gap-x-6 gap-y-1 text-xs text-muted-foreground">
            <span>Issued 4 Dec 2026</span>
            {showExpiry ? <span>Valid until 4 Dec 2027</span> : null}
            {showScore ? <span>Score 92%</span> : null}
          </div>
          <p className="border-t pt-2 text-sm">{signatory}</p>
          <p className="text-xs text-muted-foreground">
            Verify at vachelearn.example/verify · ID VL-DEMO-0000
          </p>
        </div>
      </section>
    </div>
  );
}
