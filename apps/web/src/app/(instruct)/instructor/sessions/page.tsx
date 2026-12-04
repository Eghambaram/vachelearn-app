import { DemoPage, demoPageMetadata } from '@/features/demo-screens/demo-page';
import { instructorSessionsScreen } from '@/mocks/screens/classroom';

// UI-first demo screen (D-150); connected to the API in its own slice.
export const generateMetadata = () =>
  demoPageMetadata('/instructor/sessions', instructorSessionsScreen.title);

export default function Page() {
  return <DemoPage navPath="/instructor/sessions" {...instructorSessionsScreen} />;
}
