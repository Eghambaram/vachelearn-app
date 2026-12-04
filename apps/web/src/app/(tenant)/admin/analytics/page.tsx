import { DemoPage, demoPageMetadata } from '@/features/demo-screens/demo-page';
import { analyticsScreen } from '@/mocks/screens/operations';

// UI-first demo screen (D-150); connected to the API in its own slice.
export const generateMetadata = () => demoPageMetadata('/admin/analytics', analyticsScreen.title);

export default function Page() {
  return <DemoPage navPath="/admin/analytics" {...analyticsScreen} />;
}
