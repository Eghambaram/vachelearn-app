import { PageLoading } from '@/components/page-loading';
import { getMessages } from '@/lib/i18n';

// English only for now (D-028); becomes per-request when a second language is added.
const t = getMessages();

/** Arriving at Branding (Slice 3.8b): placeholders while the branding is read. */
export default function Loading() {
  return <PageLoading label={t.branding.loading} rows={3} />;
}
