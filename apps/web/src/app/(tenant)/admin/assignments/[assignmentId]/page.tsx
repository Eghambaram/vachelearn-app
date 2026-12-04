import { DemoPage, demoPageMetadata } from '@/features/demo-screens/demo-page';
import { assignmentDetailScreen } from '@/mocks/screens/assignments';

type Props = { params: Promise<{ assignmentId: string }> };

// UI-first demo screen (D-150); the real detail arrives with slice 4.1.
export const generateMetadata = () => demoPageMetadata('/admin/assignments', 'Assignment');

export default async function Page({ params }: Props) {
  const screen = assignmentDetailScreen((await params).assignmentId);
  return <DemoPage navPath="/admin/assignments" {...screen} />;
}
