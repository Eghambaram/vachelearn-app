import { DemoPage, demoPageMetadata } from '@/features/demo-screens/demo-page';
import { platformSettingsScreen } from '@/mocks/screens/platform';

// UI-first demo screen (D-150); connected to the API in its own slice.
export const generateMetadata = () =>
  demoPageMetadata('/platform/settings', platformSettingsScreen.title);

export default function Page() {
  return <DemoPage navPath="/platform/settings" {...platformSettingsScreen} />;
}
