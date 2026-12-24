import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { notAvailableMetadata } from '@/components/shell/workspace';
import { DemoFrame } from '@/features/demo-screens/demo-frame';
import { CustomFieldsConfig } from '@/features/people-module/custom-fields-config';
import { MasterDataManager } from '@/features/people-module/master-data-manager';
import { OrganizationManager } from '@/features/people-module/organization-manager';
import { SETUP_SECTIONS, SetupNav, type SetupSection } from '@/features/people-module/setup-nav';
import type { MasterKind, MasterRecord } from '@/features/people-module/types';
import {
  BUSINESS_BRANCHES,
  DEPARTMENTS,
  JOB_ROLES,
  JOB_TITLES,
  ORGANIZATIONS,
  ORG_FIELDS,
  USER_FIELDS,
  USER_TYPES,
} from '@/mocks/people-module';

// UI-first demo screens (D-150): one page per People master-data list (D-156 Needs decision).
type Props = { params: Promise<{ section: string }> };

const MASTER: Record<MasterKind, MasterRecord[]> = {
  'business-branches': BUSINESS_BRANCHES,
  departments: DEPARTMENTS,
  'job-roles': JOB_ROLES,
  'job-titles': JOB_TITLES,
  'user-types': USER_TYPES,
};

function sectionOf(id: string) {
  return SETUP_SECTIONS.find((s) => s.id === id);
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const gated = await notAvailableMetadata('/admin/people-setup');
  if (gated) return gated;
  const { section } = await params;
  return { title: sectionOf(section)?.label ?? 'Page not found' };
}

export default async function PeopleSetupSectionPage({ params }: Props) {
  const { section } = await params;
  const meta = sectionOf(section);
  if (!meta) notFound();
  const id = meta.id as SetupSection;
  return (
    <DemoFrame
      navPath="/admin/people-setup"
      permission="reference_data.manage"
      title={meta.label}
      breadcrumbs={[
        { label: 'Dashboard', href: '/admin' },
        { label: 'People setup', href: '/admin/people-setup' },
        { label: meta.label },
      ]}
    >
      <SetupNav current={id} />
      {id === 'organizations' ? (
        <OrganizationManager
          initial={ORGANIZATIONS}
          branches={BUSINESS_BRANCHES}
          fields={ORG_FIELDS}
        />
      ) : id === 'custom-fields' ? (
        <CustomFieldsConfig userFields={USER_FIELDS} orgFields={ORG_FIELDS} />
      ) : (
        <MasterDataManager key={id} kind={id} initial={MASTER[id]} />
      )}
    </DemoFrame>
  );
}
