import { DemoPage, demoPageMetadata } from '@/features/demo-screens/demo-page';
import { learnerSurveysScreen } from '@/mocks/screens/operations';

// UI-first demo screen (D-150); connected to the API in its own slice.
export const generateMetadata = () =>
  demoPageMetadata('/learn/surveys', learnerSurveysScreen.title);

export default function Page() {
  return <DemoPage navPath="/learn/surveys" {...learnerSurveysScreen} />;
}
