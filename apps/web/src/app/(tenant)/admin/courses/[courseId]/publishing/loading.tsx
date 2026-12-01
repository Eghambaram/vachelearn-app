import { PageLoading } from '@/components/page-loading';
import { getMessages } from '@/lib/i18n';

// English only for now (D-028); becomes per-request when a second language is added.
const t = getMessages();

/** Arriving at Publishing (Slice 3.6b): placeholders while the checks and the history are read. */
export default function Loading() {
  return <PageLoading label={t.coursePublishing.loading} />;
}
