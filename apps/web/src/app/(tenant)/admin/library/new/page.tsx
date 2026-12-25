import type { Metadata } from 'next';
import { PageHeader } from '@/components/page-header';
import { PermissionDenied } from '@/components/permission-denied';
import { AddContentForm } from '@/features/content-library/add-content-form';
import { RealDataOnly } from '@/features/people/real-data-only';
import { getSession } from '@/lib/api/session';
import { getMessages } from '@/lib/i18n';

// English only for now (D-028); becomes per-request when a second language is added.
const t = getMessages();
const l = t.contentLibrary;

export const metadata: Metadata = { title: l.newTitle };

export const dynamic = 'force-dynamic';

/** Add content (Slice 3.9b, D-158): a file through the existing upload, then its library details. */
export default async function NewContentPage() {
  const session = await getSession();
  if (session.demo) return <RealDataOnly />;
  const perms = new Set(session.permissions);
  if (!perms.has('asset.upload') || !perms.has('content.manage') || session.support) {
    return <PermissionDenied headingLevel="h1" />;
  }
  return (
    <>
      <PageHeader
        title={l.newTitle}
        breadcrumbs={[{ label: l.title, href: '/admin/library' }, { label: l.newTitle }]}
      />
      <AddContentForm />
    </>
  );
}
