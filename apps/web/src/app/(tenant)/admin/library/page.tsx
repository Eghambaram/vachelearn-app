import type { Metadata } from 'next';
import Link from 'next/link';
import { PageHeader } from '@/components/page-header';
import { PermissionDenied } from '@/components/permission-denied';
import { Button } from '@/components/ui/button';
import { LibraryList } from '@/features/content-library/library-list';
import { RealDataOnly } from '@/features/people/real-data-only';
import { readContentItems } from '@/lib/api/content-library-server';
import { getSession } from '@/lib/api/session';
import { getMessages } from '@/lib/i18n';

// English only for now (D-028); becomes per-request when a second language is added.
const t = getMessages();
const l = t.contentLibrary;

export const metadata: Metadata = { title: l.title };

export const dynamic = 'force-dynamic';

/**
 * Content library (Slice 3.9b, D-158) on the real API, also in demo organisations (it holds real files only). The
 * permission check here only picks the state to show; the API decides.
 */
export default async function LibraryPage() {
  const session = await getSession();
  if (session.demo) return <RealDataOnly />;
  const perms = new Set(session.permissions);
  if (!perms.has('content.read')) return <PermissionDenied headingLevel="h1" />;
  const initial = await readContentItems({ status: 'active' });
  if (!initial.ok && initial.status === 403) return <PermissionDenied headingLevel="h1" />;
  const canAdd = perms.has('asset.upload') && !session.support;
  return (
    <>
      <PageHeader
        title={l.title}
        description={l.description}
        actions={
          canAdd ? (
            <Button asChild>
              <Link href="/admin/library/new">{l.add}</Link>
            </Button>
          ) : null
        }
      />
      <LibraryList initial={initial} canAdd={canAdd} />
    </>
  );
}
