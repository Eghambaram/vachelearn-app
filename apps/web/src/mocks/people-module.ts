import type {
  AuditEntry,
  CustomFieldDef,
  MasterRecord,
  Organization,
  PeopleReference,
  Person,
} from '@/features/people-module/types';

/*
 * Sample data for the People module demo (client PSD v1.0; D-156 Needs decision). Every name is fictional and marked
 * "(Demo)" where it is a person; organisations are invented. Nothing here comes from the API.
 */

const ADMIN = 'Priya Raman (Demo)';

function master(
  prefix: string,
  rows: readonly [
    name: string,
    code: string,
    description: string,
    status: MasterRecord['status'],
    usage: number,
  ][],
): MasterRecord[] {
  return rows.map(([name, code, description, status, usage], i) => ({
    id: `${prefix}-${i + 1}`,
    name,
    code,
    description,
    status,
    usage,
    createdBy: i % 3 === 2 ? 'HRIS sync (Demo)' : ADMIN,
    createdOn: `2026-0${(i % 8) + 1}-1${i % 9}`,
    modifiedOn: `2026-1${i % 2}-0${(i % 8) + 1}`,
  }));
}

export const BUSINESS_BRANCHES = master('bb', [
  ['Internal', 'INT', 'Employees on the company payroll', 'active', 9],
  ['External', 'EXT', 'People outside the company who take mandated training', 'active', 2],
  ['Partner', 'PTR', 'Channel and service partners', 'active', 2],
  ['Customer', 'CUS', 'Customer operators trained on supplied equipment', 'active', 1],
  ['Vendor', 'VEN', 'Suppliers working on site', 'suspended', 1],
  ['Distributor', 'DST', 'Regional distributors (not launched yet)', 'draft', 0],
]);

export const DEPARTMENTS = master('dep', [
  ['Production', 'PROD', 'Line operations and shift teams', 'active', 9],
  ['Maintenance', 'MNT', 'Planned and breakdown maintenance', 'active', 4],
  ['Quality', 'QA', 'Inspection, audits and corrective action', 'active', 3],
  ['Health and Safety', 'EHS', 'Environment, health and safety', 'active', 2],
  ['Human Resources', 'HR', 'People operations', 'active', 2],
  ['Finance', 'FIN', 'Accounts and payroll', 'active', 1],
  ['Information Technology', 'IT', 'Systems and support', 'suspended', 0],
  ['Logistics', 'LOG', 'Warehouse and dispatch (planned)', 'draft', 0],
]);

export const JOB_ROLES = master('jr', [
  ['Machine Operator', 'OPR', 'Runs production equipment', 'active', 7],
  ['Maintenance Technician', 'MTECH', 'Maintains plant equipment', 'active', 3],
  ['Quality Inspector', 'QINS', 'Inspects parts and processes', 'active', 3],
  ['Shift Supervisor', 'SSUP', 'Leads a shift team', 'active', 3],
  ['Safety Officer', 'SAFE', 'Runs safety programmes', 'active', 2],
  ['HR Business Partner', 'HRBP', 'Supports managers on people matters', 'active', 1],
  ['Forklift Driver', 'FLD', 'Moves material in the warehouse', 'draft', 0],
]);

export const JOB_TITLES = master('jt', [
  ['Operator Grade I', 'OP1', 'Entry operator', 'active', 4],
  ['Operator Grade II', 'OP2', 'Experienced operator', 'active', 3],
  ['Senior Technician', 'STECH', 'Senior maintenance role', 'active', 2],
  ['Supervisor', 'SUP', 'First-line leader', 'active', 3],
  ['Plant Manager', 'PM', 'Runs a plant', 'active', 2],
  ['Learning Manager', 'LMGR', 'Owns training plans', 'active', 1],
  ['Trainee', 'TRN', 'Apprentices (being retired)', 'suspended', 1],
]);

export const USER_TYPES = master('ut', [
  ['Employee', 'EMP', 'Permanent staff', 'active', 10],
  ['Contractor', 'CON', 'Fixed-term contract staff', 'active', 3],
  ['Temporary Employee', 'TMP', 'Seasonal or temporary staff', 'active', 1],
  ['Partner', 'PRT', 'Partner staff', 'active', 2],
  ['Customer', 'CST', 'Customer operators', 'active', 1],
  ['Consultant', 'CNS', 'External advisers', 'draft', 0],
]);

export const ORG_FIELDS: CustomFieldDef[] = [
  ['Region', 'text'],
  ['Legal entity', 'dropdown'],
  ['Headcount budget', 'number'],
  ['Opened on', 'date'],
  ['ISO 45001 certified', 'boolean'],
].map(([label, type], i) => ({
  key: `org${i + 1}`,
  defaultLabel: `Custom attribute ${i + 1}`,
  label: label!,
  description: '',
  type: type as CustomFieldDef['type'],
  mandatory: i === 0,
  visible: true,
  searchable: i < 2,
  reportable: true,
  editable: true,
  filled: i < 4 ? 8 : 3,
  options: type === 'dropdown' ? ['Sample Industries Pvt Ltd', 'Sample Partners LLP'] : undefined,
}));

/** Ten user attributes: eight text, two date (PSD §7.7), with the PSD's example customer labels. */
export const USER_FIELDS: CustomFieldDef[] = [
  'Employee grade',
  'Business unit',
  'Region',
  'Employee category',
  'Certification group',
  'Business segment',
  'Project code',
  'Location code',
  'Certification date',
  'Contract expiry date',
].map((label, i) => ({
  key: `ca${i + 1}`,
  defaultLabel: `Custom attribute ${i + 1}`,
  label,
  description: i === 9 ? 'Contractors only: access is reviewed before this date' : '',
  type: i >= 8 ? 'date' : 'text',
  mandatory: i === 0,
  visible: i !== 6,
  searchable: i < 4,
  reportable: i !== 6,
  editable: true,
  filled: i < 6 ? 14 : i === 9 ? 3 : 0,
}));

const ORG = (
  id: string,
  name: string,
  code: string,
  branchId: string,
  parentId: string | null,
  costCenter: string,
  status: Organization['status'],
  people: number,
  region: string,
): Organization => ({
  id,
  name,
  code,
  branchId,
  parentId,
  costCenter,
  description: '',
  status,
  people,
  createdOn: '2026-03-02',
  modifiedOn: '2026-11-18',
  attributes: {
    org1: region,
    org2: branchId === 'bb-1' ? 'Sample Industries Pvt Ltd' : 'Sample Partners LLP',
    org3: String(people * 4),
    org4: '2019-04-01',
    org5: status === 'active' ? 'Yes' : 'No',
  },
});

export const ORGANIZATIONS: Organization[] = [
  ORG('org-1', 'Sample Industries (Demo)', 'SI', 'bb-1', null, 'CC-1000', 'active', 0, 'India'),
  ORG('org-2', 'Pune Plant', 'SI-PUN', 'bb-1', 'org-1', 'CC-1100', 'active', 0, 'West'),
  ORG('org-3', 'Assembly', 'SI-PUN-ASM', 'bb-1', 'org-2', 'CC-1110', 'active', 4, 'West'),
  ORG('org-4', 'Paint Shop', 'SI-PUN-PNT', 'bb-1', 'org-2', 'CC-1120', 'active', 2, 'West'),
  ORG('org-5', 'Maintenance Pune', 'SI-PUN-MNT', 'bb-1', 'org-2', 'CC-1130', 'active', 2, 'West'),
  ORG('org-6', 'Chennai Plant', 'SI-CHN', 'bb-1', 'org-1', 'CC-1200', 'active', 0, 'South'),
  ORG('org-7', 'Machining', 'SI-CHN-MCH', 'bb-1', 'org-6', 'CC-1210', 'active', 3, 'South'),
  ORG('org-8', 'Quality Lab', 'SI-CHN-QL', 'bb-1', 'org-6', 'CC-1220', 'active', 2, 'South'),
  ORG('org-9', 'Corporate', 'SI-CORP', 'bb-1', 'org-1', 'CC-1900', 'active', 2, 'India'),
  ORG(
    'org-10',
    'Sample Service Partners (Demo)',
    'SSP',
    'bb-3',
    null,
    'CC-3000',
    'active',
    2,
    'South',
  ),
  ORG(
    'org-11',
    'Sample Customer Works (Demo)',
    'SCW',
    'bb-4',
    null,
    'CC-4000',
    'active',
    1,
    'East',
  ),
  ORG(
    'org-12',
    'Sample Contract Staffing (Demo)',
    'SCS',
    'bb-2',
    null,
    'CC-2000',
    'active',
    2,
    'West',
  ),
  ORG('org-13', 'Sample Supplies (Demo)', 'SSU', 'bb-5', null, 'CC-5000', 'suspended', 1, 'North'),
  ORG('org-14', 'Nagpur Plant', 'SI-NGP', 'bb-1', 'org-1', 'CC-1300', 'draft', 0, 'Central'),
];

type Seed = [
  first: string,
  last: string,
  org: string,
  dep: string | null,
  role: string | null,
  title: string | null,
  type: string,
  status: Person['status'],
  roles: Person['roles'],
  manager: string | null,
];

const learner = (scope: string): Person['roles'][number] => ({
  role: 'learner',
  scope,
  assignedOn: '2026-04-01',
  assignedBy: 'HRIS sync (Demo)',
  expiresOn: null,
});

const SEEDS: Seed[] = [
  [
    'Priya',
    'Raman',
    'org-9',
    'dep-5',
    'jr-6',
    'jt-6',
    'ut-1',
    'active',
    [
      {
        role: 'tenant_admin',
        scope: 'Whole organisation',
        assignedOn: '2026-02-01',
        assignedBy: 'Platform support (Demo)',
        expiresOn: null,
      },
    ],
    null,
  ],
  [
    'Vikram',
    'Desai',
    'org-2',
    'dep-1',
    'jr-4',
    'jt-5',
    'ut-1',
    'active',
    [
      {
        role: 'branch_admin',
        scope: 'Pune site',
        assignedOn: '2026-03-10',
        assignedBy: ADMIN,
        expiresOn: null,
      },
      learner('Pune site'),
    ],
    'p-1',
  ],
  [
    'Asha',
    'Patel',
    'org-3',
    'dep-1',
    'jr-1',
    'jt-2',
    'ut-1',
    'active',
    [learner('Pune site')],
    'p-6',
  ],
  [
    'Ravi',
    'Kumar',
    'org-3',
    'dep-1',
    'jr-1',
    'jt-1',
    'ut-2',
    'active',
    [learner('Pune site')],
    'p-6',
  ],
  [
    'Meera',
    'Iyer',
    'org-8',
    'dep-3',
    'jr-3',
    'jt-2',
    'ut-1',
    'active',
    [
      learner('Chennai site'),
      {
        role: 'instructor',
        scope: 'Chennai site',
        assignedOn: '2026-05-02',
        assignedBy: ADMIN,
        expiresOn: '2027-05-01',
      },
    ],
    'p-9',
  ],
  [
    'Kiran',
    'Shetty',
    'org-3',
    'dep-1',
    'jr-4',
    'jt-4',
    'ut-1',
    'active',
    [
      learner('Pune site'),
      {
        role: 'learning_manager',
        scope: 'Whole organisation',
        assignedOn: '2026-06-12',
        assignedBy: ADMIN,
        expiresOn: null,
      },
    ],
    'p-2',
  ],
  [
    'Daniel',
    'Brooks',
    'org-10',
    'dep-2',
    'jr-2',
    'jt-3',
    'ut-4',
    'active',
    [learner('Chennai site')],
    null,
  ],
  [
    'Sofia',
    'Martinez',
    'org-11',
    'dep-1',
    'jr-1',
    'jt-2',
    'ut-5',
    'active',
    [learner('Chennai site')],
    null,
  ],
  [
    'Arjun',
    'Nair',
    'org-6',
    'dep-1',
    'jr-4',
    'jt-5',
    'ut-1',
    'active',
    [learner('Chennai site')],
    'p-1',
  ],
  [
    'Fatima',
    'Khan',
    'org-4',
    'dep-4',
    'jr-5',
    'jt-4',
    'ut-1',
    'active',
    [
      learner('Pune site'),
      {
        role: 'compliance_viewer',
        scope: 'Whole organisation',
        assignedOn: '2026-07-01',
        assignedBy: ADMIN,
        expiresOn: null,
      },
    ],
    'p-2',
  ],
  [
    'Joseph',
    'Mathew',
    'org-5',
    'dep-2',
    'jr-2',
    'jt-3',
    'ut-1',
    'active',
    [learner('Pune site')],
    'p-6',
  ],
  [
    'Lakshmi',
    'Rao',
    'org-7',
    'dep-1',
    'jr-1',
    'jt-1',
    'ut-3',
    'active',
    [learner('Chennai site')],
    'p-9',
  ],
  [
    'Mohan',
    'Pillai',
    'org-12',
    'dep-1',
    'jr-1',
    'jt-1',
    'ut-2',
    'suspended',
    [learner('Pune site')],
    'p-6',
  ],
  [
    'Neha',
    'Joshi',
    'org-9',
    'dep-6',
    null,
    null,
    'ut-1',
    'active',
    [learner('Whole organisation')],
    'p-1',
  ],
  [
    'Omar',
    'Siddiqui',
    'org-13',
    'dep-2',
    'jr-2',
    'jt-7',
    'ut-2',
    'suspended',
    [learner('Pune site')],
    null,
  ],
  ['Rekha', 'Menon', 'org-7', 'dep-3', 'jr-3', 'jt-1', 'ut-1', 'draft', [], 'p-9'],
  [
    'Suresh',
    'Babu',
    'org-12',
    'dep-1',
    'jr-1',
    'jt-1',
    'ut-2',
    'active',
    [learner('Pune site')],
    'p-6',
  ],
  ['Tara', 'Gill', 'org-10', 'dep-4', 'jr-5', 'jt-4', 'ut-4', 'draft', [], null],
  [
    'Usha',
    'Verma',
    'org-5',
    'dep-2',
    'jr-2',
    'jt-2',
    'ut-1',
    'active',
    [learner('Pune site')],
    'p-6',
  ],
  [
    'Wei',
    'Chen',
    'org-8',
    'dep-3',
    'jr-3',
    'jt-1',
    'ut-1',
    'active',
    [learner('Chennai site')],
    'p-5',
  ],
  [
    'Yusuf',
    'Ali',
    'org-4',
    'dep-1',
    'jr-1',
    'jt-1',
    'ut-1',
    'active',
    [learner('Pune site')],
    'p-6',
  ],
  [
    'Zara',
    'Thomas',
    'org-7',
    'dep-1',
    'jr-1',
    'jt-2',
    'ut-1',
    'active',
    [learner('Chennai site')],
    'p-9',
  ],
];

const BRANCH_OF = (orgId: string) => ORGANIZATIONS.find((o) => o.id === orgId)!.branchId;
const CITY = (orgId: string) =>
  ['org-6', 'org-7', 'org-8', 'org-10'].includes(orgId)
    ? 'Chennai'
    : orgId === 'org-11'
      ? 'Kolkata'
      : 'Pune';

export const PEOPLE: Person[] = SEEDS.map(
  ([first, last, org, dep, role, title, type, status, roles, manager], i) => {
    const n = i + 1;
    const hris = !['org-10', 'org-11', 'org-12', 'org-13'].includes(org);
    const city = CITY(org);
    return {
      id: `p-${n}`,
      firstName: first,
      lastName: `${last} (Demo)`,
      username: `${first}.${last}`.toLowerCase(),
      email: `${first}.${last}@example.com`.toLowerCase(),
      phone: `+91 98${String(40000000 + n * 1371).slice(0, 8)}`,
      hireDate: `20${18 + (n % 8)}-0${(n % 9) + 1}-1${n % 9}`,
      managerId: manager,
      branchId: BRANCH_OF(org),
      organizationId: org,
      departmentId: dep,
      jobRoleId: role,
      jobTitleId: title,
      userTypeId: type,
      costCenter: ORGANIZATIONS.find((o) => o.id === org)!.costCenter,
      status,
      createdOn: `2026-0${(n % 9) + 1}-0${(n % 8) + 1}`,
      lastLogin:
        status === 'active'
          ? `2026-12-${String(24 - (n % 20)).padStart(2, '0')} 0${n % 10}:15`
          : null,
      signIn: hris && n % 4 === 0 ? 'sso' : 'invitation',
      source: hris ? 'hris' : 'admin',
      lastSync: hris ? '2026-12-24 06:00' : null,
      employeeId: hris ? `E${String(10230 + n * 17)}` : `X${String(500 + n)}`,
      employmentType: type === 'ut-2' ? 'Fixed-term' : type === 'ut-3' ? 'Temporary' : 'Permanent',
      employmentStatus: status === 'suspended' ? 'On leave' : 'Working',
      employmentStart: `20${18 + (n % 8)}-0${(n % 9) + 1}-1${n % 9}`,
      employmentEnd: type === 'ut-2' ? '2027-03-31' : '',
      location: city,
      workLocation: `${city} — Building ${(n % 3) + 1}`,
      timeZone: 'Asia/Kolkata',
      language: 'English',
      country: 'India',
      address: {
        line1: `${10 + n} Sample Street`,
        line2: 'Demo Nagar',
        city,
        state:
          city === 'Chennai' ? 'Tamil Nadu' : city === 'Kolkata' ? 'West Bengal' : 'Maharashtra',
        postalCode: city === 'Chennai' ? '600001' : city === 'Kolkata' ? '700001' : '411001',
        country: 'India',
      },
      alternateEmail: n % 3 === 0 ? `${first.toLowerCase()}.personal@example.org` : '',
      alternatePhone: '',
      workPhone: n % 2 === 0 ? `+91 20 4000 ${String(1000 + n)}` : '',
      roles,
      custom: {
        ca1: `G${(n % 5) + 1}`,
        ca2: 'Manufacturing',
        ca3: city === 'Chennai' ? 'South' : 'West',
        ca4: type === 'ut-1' ? 'Staff' : 'Non-staff',
        ca5: n % 2 ? 'Machine safety' : 'Quality',
        ca6: 'Automotive',
        ca9: n % 3 ? `2026-0${(n % 9) + 1}-15` : '',
        ca10: type === 'ut-2' ? '2027-03-31' : '',
      },
      learning: { enrolled: 3 + (n % 5), completed: 1 + (n % 4), certificates: n % 3 },
    };
  },
);

export const PEOPLE_REFERENCE: PeopleReference = {
  branches: BUSINESS_BRANCHES,
  organizations: ORGANIZATIONS,
  departments: DEPARTMENTS,
  jobRoles: JOB_ROLES,
  jobTitles: JOB_TITLES,
  userTypes: USER_TYPES,
  userFields: USER_FIELDS,
};

/** Audit history for one person (PSD §10): never contains passwords or tokens. */
export function auditFor(person: Person): AuditEntry[] {
  const base = {
    entityType: 'User',
    entityId: person.id,
    ip: '10.20.x.x',
    remarks: null,
  } as const;
  const rows: AuditEntry[] = [
    {
      ...base,
      id: `${person.id}-a1`,
      action: 'Create',
      field: null,
      oldValue: null,
      newValue: 'Draft',
      changedBy: person.source === 'hris' ? 'HRIS sync (Demo)' : ADMIN,
      changedOn: `${person.createdOn} 09:12`,
      source: person.source === 'hris' ? 'HRIS' : 'Admin portal',
      ip: person.source === 'hris' ? null : base.ip,
    },
  ];
  if (person.status !== 'draft') {
    rows.push({
      ...base,
      id: `${person.id}-a2`,
      action: 'Activate',
      field: 'Status',
      oldValue: 'Draft',
      newValue: 'Active',
      changedBy: ADMIN,
      changedOn: `${person.createdOn} 09:40`,
      source: 'Admin portal',
    });
  }
  person.roles.forEach((r, i) =>
    rows.push({
      ...base,
      id: `${person.id}-r${i}`,
      action: 'Role assigned',
      field: 'LMS role',
      oldValue: null,
      newValue: `${r.role.replace('_', ' ')} · ${r.scope}`,
      changedBy: r.assignedBy,
      changedOn: `${r.assignedOn} 10:05`,
      source: r.assignedBy.startsWith('HRIS') ? 'HRIS' : 'Admin portal',
      ip: r.assignedBy.startsWith('HRIS') ? null : base.ip,
    }),
  );
  rows.push({
    ...base,
    id: `${person.id}-a3`,
    action: 'Update',
    field: 'Job title',
    oldValue: 'Operator Grade I',
    newValue: JOB_TITLES.find((t) => t.id === person.jobTitleId)?.name ?? '—',
    changedBy: 'HRIS sync (Demo)',
    changedOn: '2026-11-02 06:00',
    source: 'HRIS',
    ip: null,
    remarks: 'Promotion effective 1 Nov',
  });
  rows.push({
    ...base,
    id: `${person.id}-a4`,
    action: 'Update',
    field: 'Contact number',
    oldValue: '+91 •••• ••12',
    newValue: '+91 •••• ••48',
    changedBy: ADMIN,
    changedOn: '2026-11-20 14:31',
    source: 'Admin portal',
    remarks: 'Requested by the employee',
  });
  if (person.status === 'suspended') {
    rows.push({
      ...base,
      id: `${person.id}-a5`,
      action: 'Suspend',
      field: 'Status',
      oldValue: 'Active',
      newValue: 'Suspended',
      changedBy: ADMIN,
      changedOn: '2026-12-10 11:02',
      source: 'Admin portal',
      remarks: 'Contract paused',
    });
  }
  return rows.sort((a, b) => b.changedOn.localeCompare(a.changedOn));
}
