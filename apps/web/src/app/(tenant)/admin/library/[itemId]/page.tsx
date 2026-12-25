import type { Metadata } from 'next';
import Link from 'next/link';
import { EmptyState } from '@/components/empty-state';
import { ErrorState } from '@/components/error-state';
import { PageHeader } from '@/components/page-header';
import { PermissionDenied } from '@/components/permission-denied';
import { ReloadButton } from '@/components/reload-button';
import { ContentItemDetail } from '@/features/content-library/content-item-detail';
import { RealDataOnly } from '@/features/people/real-data-only';
import { readContentItem } from '@/lib/api/content-library-server';
import { getSession } from '@/lib/api/session';
import { getMessages } from '@/lib/i18n';

// English only for now (D-028); becomes per-request when a second language is added.
const t = getMessages();
const l = t.contentLibrary;

export const metadata: Metadata = { title: l.title };

export const dynamic = 'force-dynamic';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Props = {
  params: Promise<{ itemId: string }>;
  searchParams: Promise<{ added?: string | string[] }>;
};

/** One Content library item (Slice 3.9b, D-158). Another tenant's or a missing item reads as "not found" (API 404). */
export default async function ContentItemPage({ params, searchParams }: Props) {
  const { itemId } = await params;
  const { added } = await searchParams;
  const session = await getSession();
  if (session.demo) return <RealDataOnly />;
  const perms = new Set(session.permissions);
  if (!perms.has('content.read')) return <PermissionDenied headingLevel="h1" />;
  const back = (
    <Link
      href="/admin/library"
      className="font-medium text-primary underline-offset-4 hover:underline"
    >
      {l.back}
    </Link>
  );
  const result = UUID.test(itemId) ? await readContentItem(itemId) : null;
  if (!result || (!result.ok && result.status === 404)) {
    return (
      <EmptyState
        headingLevel="h1"
        title={l.notFoundTitle}
        description={l.notFoundBody}
        action={back}
      />
    );
  }
  if (!result.ok && result.status === 403) return <PermissionDenied headingLevel="h1" />;
  if (!result.ok) {
    return (
      <ErrorState
        headingLevel="h1"
        requestId={result.error.requestId === 'none' ? undefined : result.error.requestId}
        action={<ReloadButton />}
      />
    );
  }
  const item = result.data;
  return (
    <>
      <PageHeader
        title={item.title}
        breadcrumbs={[{ label: l.title, href: '/admin/library' }, { label: item.title }]}
      />
      <ContentItemDetail
        // A fresh component per saved version, so a reload shows the API's state.
        key={`${item.id}:${item.version}`}
        item={item}
        canManage={perms.has('content.manage') && !session.support}
        arrival={added === '1' ? 'added' : added === 'details' ? 'details' : null}
      />
    </>
  );
}
