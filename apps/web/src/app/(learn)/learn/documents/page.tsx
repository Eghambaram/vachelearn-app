import { DemoPage, demoPageMetadata } from '@/features/demo-screens/demo-page';
import { learnerDocumentsScreen } from '@/mocks/screens/operations';

// UI-first demo screen (D-150; feature D-153 Needs decision); connected to the API in its own slice.
export const generateMetadata = () =>
  demoPageMetadata('/learn/documents', learnerDocumentsScreen.title);

export default function Page() {
  return <DemoPage navPath="/learn/documents" {...learnerDocumentsScreen} />;
}
