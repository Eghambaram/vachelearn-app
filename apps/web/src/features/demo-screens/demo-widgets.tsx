'use client';

import type * as React from 'react';
import { AssessmentBuilder } from './widgets/assessment-builder';
import { AttendanceSheet } from './widgets/attendance-sheet';
import { CertificateTemplate } from './widgets/certificate-template';
import { MyDocuments } from './widgets/my-documents';

/** Bespoke composites for demo screens that a table or a list cannot show (builders, editors, sheets). */
const WIDGETS: Record<string, () => React.ReactNode> = {
  'assessment-builder': AssessmentBuilder,
  'certificate-template': CertificateTemplate,
  'attendance-sheet': AttendanceSheet,
  'my-documents': MyDocuments,
};

export function DemoWidget({ name }: { name: string }) {
  const Widget = WIDGETS[name];
  return Widget ? <Widget /> : null;
}
