import { DemoPage, demoPageMetadata } from '@/features/demo-screens/demo-page';
import { sessionDetailScreen } from '@/mocks/screens/classroom';

// UI-first demo screen (D-150); the real roster and attendance arrive with slice 5.5.
const screen = sessionDetailScreen('admin');
export const generateMetadata = () => demoPageMetadata('/admin/classroom', 'Session');

export default function Page() {
  return <DemoPage navPath="/admin/classroom" {...screen} />;
}
