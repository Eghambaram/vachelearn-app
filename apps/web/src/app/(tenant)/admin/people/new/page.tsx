import type { Metadata } from 'next';
import { notAvailableMetadata } from '@/components/shell/workspace';
import { DemoFrame } from '@/features/demo-screens/demo-frame';
import { UserWizard } from '@/features/people-module/user-wizard';
import { PEOPLE, PEOPLE_REFERENCE } from '@/mocks/people-module';

// UI-first demo screen (D-150): the PSD's six-step user creation (D-156 Needs decision).
export async function generateMetadata(): Promise<Metadata> {
  return (await notAvailableMetadata('/admin/people')) ?? { title: 'Create user' };
}

export default function CreateUserPage() {
  return (
    <DemoFrame
      navPath="/admin/people"
      permission="role.assign"
      title="Create user"
      description="Six short steps. The user is saved as Draft after step 1 and can sign in only once you activate them."
      breadcrumbs={[
        { label: 'Dashboard', href: '/admin' },
        { label: 'Directory', href: '/admin/people' },
        { label: 'Create user' },
      ]}
    >
      <UserWizard reference={PEOPLE_REFERENCE} people={PEOPLE} />
    </DemoFrame>
  );
}
