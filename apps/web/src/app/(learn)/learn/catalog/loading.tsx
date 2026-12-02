import { PageLoading } from '@/components/page-loading';
import { getMessages } from '@/lib/i18n';

// English only for now (D-028); becomes per-request when a second language is added.
const t = getMessages();

/** Arriving at the catalog (Slice 3.7b): placeholders while the courses are read. */
export default function Loading() {
  return <PageLoading label={t.courseCatalog.loading} />;
}
