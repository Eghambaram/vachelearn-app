import { DemoPage, demoPageMetadata } from '@/features/demo-screens/demo-page';
import { learnerOrdersScreen } from '@/mocks/screens/operations';

// UI-first demo screen (D-150); connected to the API in its own slice.
export const generateMetadata = () => demoPageMetadata('/learn/orders', learnerOrdersScreen.title);

export default function Page() {
  return <DemoPage navPath="/learn/orders" {...learnerOrdersScreen} />;
}
