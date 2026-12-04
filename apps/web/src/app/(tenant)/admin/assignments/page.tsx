import { DemoPage, demoPageMetadata } from '@/features/demo-screens/demo-page';
import { assignmentsScreen } from '@/mocks/screens/assignments';

// UI-first demo screen (D-150); the real list arrives with slice 4.1.
export const generateMetadata = () =>
  demoPageMetadata('/admin/assignments', assignmentsScreen.title);

export default function Page() {
  return <DemoPage navPath="/admin/assignments" {...assignmentsScreen} />;
}
