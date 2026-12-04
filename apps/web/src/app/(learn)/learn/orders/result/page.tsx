import { DemoPage, demoPageMetadata } from '@/features/demo-screens/demo-page';
import { checkoutResultScreen } from '@/mocks/screens/operations';

// UI-first demo screen (D-150); connected to the API in its own slice.
export const generateMetadata = () => demoPageMetadata('/learn/orders', checkoutResultScreen.title);

export default function Page() {
  return <DemoPage navPath="/learn/orders" {...checkoutResultScreen} />;
}
