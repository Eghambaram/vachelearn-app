import { DemoPage, demoPageMetadata } from '@/features/demo-screens/demo-page';
import { classroomScreen } from '@/mocks/screens/classroom';

// UI-first demo screen (D-150); connected to the API in its own slice.
export const generateMetadata = () => demoPageMetadata('/admin/classroom', classroomScreen.title);

export default function Page() {
  return <DemoPage navPath="/admin/classroom" {...classroomScreen} />;
}
