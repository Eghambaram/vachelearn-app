import { DemoPage, demoPageMetadata } from '@/features/demo-screens/demo-page';
import { certificatesScreen } from '@/mocks/screens/learning-admin';

// UI-first demo screen (D-150); connected to the API in its own slice.
export const generateMetadata = () =>
  demoPageMetadata('/admin/certificates', certificatesScreen.title);

export default function Page() {
  return <DemoPage navPath="/admin/certificates" {...certificatesScreen} />;
}
