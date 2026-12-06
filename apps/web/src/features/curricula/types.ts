/* Curriculum shapes for the demo pass (D-150; feature D-155 Needs decision), shared by sample data and screens. */

export type LibraryCourse = {
  id: string;
  title: string;
  category: string;
  durationMinutes: number;
  mode: 'Online' | 'Classroom' | 'Blended';
};

export type CurriculumStep = {
  courseId: string;
  required: boolean;
  /** Locked until the step before is complete (ordered paths). */
  afterPrevious: boolean;
  /** Days after starting the curriculum. */
  dueDays: number;
};

export type Curriculum = {
  id: string;
  name: string;
  objective: string;
  status: 'published' | 'draft' | 'archived';
  version: number;
  sequence: 'ordered' | 'any';
  audience: string[];
  autoEnrolNewHires: boolean;
  certificate: boolean;
  recertifyMonths: number | null;
  enrolled: number;
  completedPercent: number;
  steps: CurriculumStep[];
};

export type LearnerStepState = 'completed' | 'in_progress' | 'available' | 'locked';

export type LearnerCurriculum = {
  curriculumId: string;
  startedOn: string;
  dueOn: string;
  states: LearnerStepState[];
  /** Percent through the current course, for the step in progress. */
  currentPercent: number;
};
