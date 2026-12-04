import { DemoPage, demoPageMetadata } from '@/features/demo-screens/demo-page';
import { sessionDetailScreen } from '@/mocks/screens/classroom';

// UI-first demo screen (D-150); the real roster and attendance arrive with slice 5.5.
const screen = sessionDetailScreen('instructor');
export const generateMetadata = () => demoPageMetadata('/instructor/sessions', 'Session');

export default function Page() {
  return <DemoPage navPath="/instructor/sessions" {...screen} />;
}
