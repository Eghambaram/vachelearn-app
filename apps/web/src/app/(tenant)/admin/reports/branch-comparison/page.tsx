import { DemoPage, demoPageMetadata } from '@/features/demo-screens/demo-page';
import { branchComparisonScreen } from '@/mocks/screens/learning-admin';

// UI-first demo screen (D-150); the real report arrives with slice 5.2.
export const generateMetadata = () =>
  demoPageMetadata('/admin/reports', branchComparisonScreen.title);

export default function Page() {
  return <DemoPage navPath="/admin/reports" {...branchComparisonScreen} />;
}
