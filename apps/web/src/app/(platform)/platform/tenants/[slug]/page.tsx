import { DemoPage, demoPageMetadata } from '@/features/demo-screens/demo-page';
import { tenantDetailScreen } from '@/mocks/screens/platform';

type Props = { params: Promise<{ slug: string }> };

// UI-first demo screen (D-150); connected to the API in its own slice.
export const generateMetadata = () => demoPageMetadata('/platform/tenants', 'Tenant');

export default async function Page({ params }: Props) {
  return <DemoPage navPath="/platform/tenants" {...tenantDetailScreen((await params).slug)} />;
}
