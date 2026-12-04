import { DemoPage, demoPageMetadata } from '@/features/demo-screens/demo-page';
import { SettingsNav } from '@/features/tenancy/settings-nav';
import { notificationsScreen } from '@/mocks/screens/operations';

// UI-first demo screen (D-150); notification templates arrive with slice 5.6.
export const generateMetadata = () =>
  demoPageMetadata('/admin/settings', notificationsScreen.title);

export default function Page() {
  return (
    <DemoPage
      navPath="/admin/settings"
      {...notificationsScreen}
      before={<SettingsNav current="/admin/settings/notifications" demoContent />}
    />
  );
}
