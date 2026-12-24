/*
 * People module demo (client PSD v1.0 "People Module", D-156 Needs decision). Shapes for the sample data only: the
 * real people model is the membership API (D-047, D-100); nothing here is persisted.
 */

export type RecordStatus = 'draft' | 'active' | 'suspended' | 'archived';

/** Business branch, department, job role, job title and user type share one shape (PSD §3, §5). */
export type MasterRecord = {
  id: string;
  name: string;
  code: string;
  description: string;
  status: RecordStatus;
  createdBy: string;
  createdOn: string;
  modifiedOn: string;
  /** People (or organizations, for a business branch) using it: blocks deletion when above 0. */
  usage: number;
};

export type MasterKind =
  'business-branches' | 'departments' | 'job-roles' | 'job-titles' | 'user-types';

export type Organization = {
  id: string;
  name: string;
  code: string;
  branchId: string;
  parentId: string | null;
  costCenter: string;
  description: string;
  status: RecordStatus;
  createdOn: string;
  modifiedOn: string;
  people: number;
  /** The five organization-level custom attributes (PSD §4.4 B), by attribute key. */
  attributes: Record<string, string>;
};

export type FieldType = 'text' | 'number' | 'date' | 'dropdown' | 'boolean';

export type CustomFieldDef = {
  key: string;
  /** "Custom attribute 1"… (PSD default label). */
  defaultLabel: string;
  label: string;
  description: string;
  type: FieldType;
  mandatory: boolean;
  visible: boolean;
  searchable: boolean;
  reportable: boolean;
  editable: boolean;
  /** Values already stored: the type can no longer change without a migration (PSD §7.7). */
  filled: number;
  options?: readonly string[];
};

export type LmsRole =
  | 'tenant_admin'
  | 'branch_admin'
  | 'learning_manager'
  | 'compliance_viewer'
  | 'instructor'
  | 'learner';

export type RoleAssignment = {
  role: LmsRole;
  scope: string;
  assignedOn: string;
  assignedBy: string;
  expiresOn: string | null;
};

export type FieldSource = 'hris' | 'admin';

export type Person = {
  id: string;
  firstName: string;
  lastName: string;
  username: string;
  email: string;
  phone: string;
  hireDate: string;
  managerId: string | null;
  branchId: string;
  organizationId: string;
  departmentId: string | null;
  jobRoleId: string | null;
  jobTitleId: string | null;
  userTypeId: string | null;
  costCenter: string;
  status: Exclude<RecordStatus, 'archived'>;
  createdOn: string;
  lastLogin: string | null;
  signIn: 'invitation' | 'sso';
  source: FieldSource;
  lastSync: string | null;
  employeeId: string;
  employmentType: string;
  employmentStatus: string;
  employmentStart: string;
  employmentEnd: string;
  location: string;
  workLocation: string;
  timeZone: string;
  language: string;
  country: string;
  address: {
    line1: string;
    line2: string;
    city: string;
    state: string;
    postalCode: string;
    country: string;
  };
  alternateEmail: string;
  alternatePhone: string;
  workPhone: string;
  roles: RoleAssignment[];
  custom: Record<string, string>;
  /** Learning history kept on suspension (PSD §9.2). */
  learning: { enrolled: number; completed: number; certificates: number };
};

export type AuditEntry = {
  id: string;
  entityType: string;
  entityId: string;
  action:
    'Create' | 'Update' | 'Activate' | 'Suspend' | 'Role assigned' | 'Role removed' | 'Export';
  field: string | null;
  oldValue: string | null;
  newValue: string | null;
  changedBy: string;
  changedOn: string;
  source: 'Admin portal' | 'API' | 'HRIS' | 'System';
  ip: string | null;
  remarks: string | null;
};

export type PeopleReference = {
  branches: readonly MasterRecord[];
  organizations: readonly Organization[];
  departments: readonly MasterRecord[];
  jobRoles: readonly MasterRecord[];
  jobTitles: readonly MasterRecord[];
  userTypes: readonly MasterRecord[];
  userFields: readonly CustomFieldDef[];
};
