import { DemoPage, demoPageMetadata } from '@/features/demo-screens/demo-page';
import { platformUsersScreen } from '@/mocks/screens/platform';

// UI-first demo screen (D-150); connected to the API in its own slice.
export const generateMetadata = () =>
  demoPageMetadata('/platform/users', platformUsersScreen.title);

export default function Page() {
  return <DemoPage navPath="/platform/users" {...platformUsersScreen} />;
}
