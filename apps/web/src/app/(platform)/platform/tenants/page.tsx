import { DemoPage, demoPageMetadata } from '@/features/demo-screens/demo-page';
import { tenantsScreen } from '@/mocks/screens/platform';

// UI-first demo screen (D-150); connected to the API in its own slice.
export const generateMetadata = () => demoPageMetadata('/platform/tenants', tenantsScreen.title);

export default function Page() {
  return <DemoPage navPath="/platform/tenants" {...tenantsScreen} />;
}
