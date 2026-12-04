'use client';

import * as React from 'react';
import Link from 'next/link';
import { CircleAlert, FlaskConical, Info } from 'lucide-react';
import { KpiCard } from '@/components/kpi-card';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { getMessages } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { DemoCell } from './demo-cell';
import { DemoFormDialog } from './demo-form-dialog';
import { ActionButton, DemoTable, useDemoNotice } from './demo-table';
import { DemoWidget } from './demo-widgets';
import type { DemoScreenSpec, DemoSection } from './types';

// English only for now (D-028); becomes per-request when a second language is added.
const t = getMessages();
const d = t.demoScreens;

/** The demo-pass note: always visible above the screen so no one mistakes it for live data (D-150). */
export function DemoNote() {
  return (
    <p className="flex items-start gap-2 rounded-lg border border-warning/40 bg-warning-subtle px-3 py-2 text-sm text-warning">
      <FlaskConical aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      {d.note}
    </p>
  );
}

/** Header buttons of a demo screen (rendered in PageHeader `actions`). */
export function DemoHeaderActions({ spec }: { spec: DemoScreenSpec }) {
  const { notice, show } = useDemoNotice();
  if (!spec.actions?.length) return null;
  return (
    <div className="flex flex-col items-stretch gap-2 sm:items-end">
      <div className="flex flex-wrap gap-2">
        {spec.actions.map((form, i) => (
          <DemoFormDialog
            key={form.trigger}
            form={form}
            onDone={show}
            variant={i === 0 ? 'default' : 'outline'}
          />
        ))}
      </div>
      <div className="max-w-md">{notice}</div>
    </div>
  );
}

/** The body of a demo screen: KPIs, then tabs or sections. */
export function DemoScreenBody({ spec }: { spec: DemoScreenSpec }) {
  return (
    <div className="flex flex-col gap-6">
      <DemoNote />
      {spec.kpis?.length ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {spec.kpis.map((k) => (
            // The page's Demo badge and note already cover every figure here.
            <KpiCard key={k.label} label={k.label} value={k.value} helper={k.helper} />
          ))}
        </div>
      ) : null}
      {spec.tabs?.length ? (
        <Tabs defaultValue={spec.tabs[0]!.id} className="gap-4">
          <TabsList className="h-auto flex-wrap">
            {spec.tabs.map((tab) => (
              <TabsTrigger key={tab.id} value={tab.id}>
                {tab.label}
              </TabsTrigger>
            ))}
          </TabsList>
          {spec.tabs.map((tab) => (
            <TabsContent key={tab.id} value={tab.id} className="flex flex-col gap-6">
              {tab.sections.map((s, i) => (
                <Section key={i} section={s} />
              ))}
            </TabsContent>
          ))}
        </Tabs>
      ) : (
        (spec.sections ?? []).map((s, i) => <Section key={i} section={s} />)
      )}
    </div>
  );
}

function Block({
  title,
  description,
  children,
}: {
  title?: string;
  description?: string;
  children: React.ReactNode;
}) {
  if (!title) return <>{children}</>;
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2 className="text-base font-semibold">{title}</h2>
        </CardTitle>
        {description ? <CardDescription>{description}</CardDescription> : null}
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

function Section({ section }: { section: DemoSection }) {
  const { notice, show } = useDemoNotice();
  switch (section.kind) {
    case 'table':
      return (
        <Block title={section.title} description={section.description}>
          <DemoTable spec={section.table} />
        </Block>
      );
    case 'facts':
      return (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {section.facts.map((f) => (
            <Block key={f.title} title={f.title}>
              <dl className="grid grid-cols-1 gap-x-4 gap-y-3 sm:grid-cols-[minmax(8rem,auto)_1fr]">
                {f.items.map((item) => (
                  <React.Fragment key={item.label}>
                    <dt className="text-sm text-muted-foreground">{item.label}</dt>
                    <dd className="text-sm">
                      <DemoCell value={item.value} />
                    </dd>
                  </React.Fragment>
                ))}
              </dl>
            </Block>
          ))}
        </div>
      );
    case 'bars':
      return (
        <Block title={section.title} description={section.description}>
          <ul className="flex flex-col gap-3">
            {section.rows.map((r) => (
              <li key={r.label} className="flex flex-col gap-1">
                <div className="flex justify-between gap-3 text-sm">
                  <span>{r.label}</span>
                  <span className="font-medium tabular-nums">{r.text}</span>
                </div>
                <div aria-hidden="true" className="h-2 rounded-full bg-muted">
                  <div
                    className="h-2 rounded-full bg-primary"
                    style={{ width: `${Math.round((r.value / Math.max(r.max, 1)) * 100)}%` }}
                  />
                </div>
              </li>
            ))}
          </ul>
        </Block>
      );
    case 'steps':
      return (
        <Block title={section.title} description={section.description}>
          <ol className="flex flex-col gap-3">
            {section.items.map((item, i) => (
              <li key={item.title} className="flex gap-3 rounded-lg border p-3">
                <span
                  aria-hidden="true"
                  className="flex size-7 shrink-0 items-center justify-center rounded-full bg-muted text-sm font-semibold"
                >
                  {i + 1}
                </span>
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium">{item.title}</span>
                    {item.status ? <DemoCell value={item.status} /> : null}
                  </div>
                  {item.description ? (
                    <p className="text-sm text-muted-foreground">{item.description}</p>
                  ) : null}
                </div>
              </li>
            ))}
          </ol>
        </Block>
      );
    case 'cards':
      return (
        <section className="flex flex-col gap-3">
          {section.title ? <h2 className="text-base font-semibold">{section.title}</h2> : null}
          {section.description ? (
            <p className="text-sm text-muted-foreground">{section.description}</p>
          ) : null}
          {notice}
          <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {section.items.map((item) => (
              <li key={item.title}>
                <Card className="h-full">
                  <CardHeader>
                    <CardTitle>
                      <h3 className="text-base font-semibold">
                        {item.href ? (
                          <Link href={item.href} className="hover:underline">
                            {item.title}
                          </Link>
                        ) : (
                          item.title
                        )}
                      </h3>
                    </CardTitle>
                    {item.meta ? (
                      <div>
                        <DemoCell value={item.meta} />
                      </div>
                    ) : null}
                  </CardHeader>
                  <CardContent className="flex flex-1 flex-col gap-3">
                    {item.body ? (
                      <p className="text-sm text-muted-foreground">{item.body}</p>
                    ) : null}
                    {item.actions?.length ? (
                      <div className="mt-auto flex flex-wrap gap-2">
                        {item.actions.map((a) => (
                          <ActionButton
                            key={a.label}
                            action={a}
                            rowLabel={item.title}
                            onDone={show}
                          />
                        ))}
                      </div>
                    ) : null}
                  </CardContent>
                </Card>
              </li>
            ))}
          </ul>
        </section>
      );
    case 'callout': {
      const Icon = section.tone === 'warning' ? CircleAlert : Info;
      return (
        <div
          className={cn(
            'flex items-start gap-3 rounded-lg border px-4 py-3',
            section.tone === 'warning'
              ? 'border-warning/40 bg-warning-subtle text-warning'
              : 'border-info/40 bg-info-subtle text-info',
          )}
        >
          <Icon aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
          <div className="flex flex-col gap-1">
            <p className="font-semibold">{section.title}</p>
            <p className="text-sm">{section.body}</p>
          </div>
        </div>
      );
    }
    case 'widget':
      return <DemoWidget name={section.widget} />;
  }
}
