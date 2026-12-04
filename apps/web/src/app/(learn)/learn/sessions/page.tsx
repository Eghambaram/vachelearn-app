import { DemoPage, demoPageMetadata } from '@/features/demo-screens/demo-page';
import { learnerSessionsScreen } from '@/mocks/screens/classroom';

// UI-first demo screen (D-150); connected to the API in its own slice.
export const generateMetadata = () =>
  demoPageMetadata('/learn/sessions', learnerSessionsScreen.title);

export default function Page() {
  return <DemoPage navPath="/learn/sessions" {...learnerSessionsScreen} />;
}
