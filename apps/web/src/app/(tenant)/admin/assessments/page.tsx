import { DemoPage, demoPageMetadata } from '@/features/demo-screens/demo-page';
import { assessmentsScreen } from '@/mocks/screens/learning-admin';

// UI-first demo screen (D-150); connected to the API in its own slice.
export const generateMetadata = () =>
  demoPageMetadata('/admin/assessments', assessmentsScreen.title);

export default function Page() {
  return <DemoPage navPath="/admin/assessments" {...assessmentsScreen} />;
}
