export interface IOption {
  value: string;
  label: string;
}

export const GENDERS = [
  { value: 'male', label: 'Male' },
  { value: 'female', label: 'Female' },
  { value: 'other', label: 'Other' },
  { value: 'prefer_not_to_say', label: 'Prefer not to say' },
] as const satisfies readonly IOption[];

export const TEACHING_LEVELS = [
  { value: 'primary', label: 'Primary (1-8)' },
  { value: 'secondary', label: 'Secondary (9-10, SEE)' },
  { value: 'higher_secondary', label: 'Higher secondary (11-12)' },
  { value: 'bachelors', label: "Bachelor's" },
  { value: 'masters', label: "Master's" },
  { value: 'professional', label: 'Professional / vocational' },
  { value: 'hobbyist', label: 'Hobbyist / general interest' },
] as const satisfies readonly IOption[];

export const TEACHING_LANGUAGES = [
  { value: 'english', label: 'English' },
  { value: 'nepali', label: 'Nepali' },
  { value: 'hindi', label: 'Hindi' },
  { value: 'newari', label: 'Newari' },
  { value: 'maithili', label: 'Maithili' },
  { value: 'bhojpuri', label: 'Bhojpuri' },
] as const satisfies readonly IOption[];

export const TEACHING_MODES = [
  { value: 'online', label: 'Online' },
  { value: 'offline', label: 'Offline' },
  { value: 'hybrid', label: 'Hybrid' },
] as const satisfies readonly IOption[];

export const QUALIFICATIONS = [
  { value: 'see', label: 'SEE / SLC' },
  { value: 'plus_two', label: '+2 / Intermediate' },
  { value: 'diploma', label: 'Diploma' },
  { value: 'bachelors', label: "Bachelor's degree" },
  { value: 'masters', label: "Master's degree" },
  { value: 'mphil', label: 'MPhil' },
  { value: 'phd', label: 'PhD' },
  { value: 'other', label: 'Other' },
] as const satisfies readonly IOption[];

export const TIME_SLOTS = [
  { value: 'early_morning', label: 'Early morning (5-8am)' },
  { value: 'morning', label: 'Morning (8am-12pm)' },
  { value: 'afternoon', label: 'Afternoon (12-5pm)' },
  { value: 'evening', label: 'Evening (5-9pm)' },
  { value: 'night', label: 'Night (9pm-12am)' },
  { value: 'weekends', label: 'Weekends only' },
] as const satisfies readonly IOption[];

export const TIME_COMMITMENTS = [
  { value: 'fulltime', label: 'I will be working full time' },
  { value: 'one_to_two_hours', label: 'I will be giving 1-2 hours' },
  { value: 'parttime', label: 'I will only be able to work part time' },
  { value: 'unsure', label: "I don't know yet" },
] as const satisfies readonly IOption[];

export const SUBJECTS = [
  { value: 'web_development', label: 'Web development' },
  { value: 'mobile_development', label: 'Mobile development' },
  { value: 'programming_fundamentals', label: 'Programming fundamentals' },
  { value: 'data_science', label: 'Data science' },
  { value: 'artificial_intelligence', label: 'Artificial intelligence' },
  { value: 'graphic_design', label: 'Graphic design' },
  { value: 'design_and_animation', label: 'Design and animation' },
  { value: 'digital_marketing', label: 'Digital marketing' },
  { value: 'business_and_management', label: 'Business and management' },
  { value: 'accounting_and_finance', label: 'Accounting and finance' },
  { value: 'mathematics', label: 'Mathematics' },
  { value: 'science', label: 'Science' },
  { value: 'english_language', label: 'English language' },
  { value: 'nepali_language', label: 'Nepali language' },
  { value: 'test_preparation', label: 'Test preparation' },
  { value: 'political_economy', label: 'Political economy' },
] as const satisfies readonly IOption[];

export const SKILLS = [
  { value: 'curriculum_design', label: 'Curriculum design' },
  { value: 'lesson_planning', label: 'Lesson planning' },
  { value: 'classroom_management', label: 'Classroom management' },
  { value: 'public_speaking', label: 'Public speaking' },
  { value: 'mentoring', label: 'Mentoring' },
  { value: 'assessment_design', label: 'Assessment design' },
  { value: 'live_instruction', label: 'Live instruction' },
  { value: 'video_production', label: 'Video production' },
  { value: 'content_writing', label: 'Content writing' },
  { value: 'research', label: 'Research' },
  { value: 'project_supervision', label: 'Project supervision' },
  { value: 'exam_coaching', label: 'Exam coaching' },
] as const satisfies readonly IOption[];

export const GENDER_VALUES = GENDERS.map((o) => o.value);
export const TEACHING_LEVEL_VALUES = TEACHING_LEVELS.map((o) => o.value);
export const TEACHING_LANGUAGE_VALUES = TEACHING_LANGUAGES.map((o) => o.value);
export const TEACHING_MODE_VALUES = TEACHING_MODES.map((o) => o.value);
export const QUALIFICATION_VALUES = QUALIFICATIONS.map((o) => o.value);
export const TIME_SLOT_VALUES = TIME_SLOTS.map((o) => o.value);
export const TIME_COMMITMENT_VALUES = TIME_COMMITMENTS.map((o) => o.value);
export const SUBJECT_VALUES = SUBJECTS.map((o) => o.value);
export const SKILL_VALUES = SKILLS.map((o) => o.value);

export type DocumentFieldType =
  'text' | 'textarea' | 'number' | 'date' | 'select';

export interface IDocumentField {
  key: string;
  label: string;
  type: DocumentFieldType;
  required: boolean;
  placeholder?: string;
  options?: readonly IOption[];
}

export interface IDocumentTypeSpec {
  value: string;
  entryLabel: string;
  fields: readonly IDocumentField[];
  allowsFileless: boolean;
}

const YEAR_FIELD = {
  type: 'number',
  placeholder: 'e.g. 2015',
} as const;

export const DOCUMENT_TYPE_SPECS = [
  {
    value: 'academics',
    entryLabel: 'degree',
    allowsFileless: true,
    fields: [
      {
        key: 'qualification',
        label: 'Qualification',
        type: 'select',
        required: true,
        options: QUALIFICATIONS,
      },
      {
        key: 'fieldOfStudy',
        label: 'Field of study',
        type: 'text',
        required: false,
        placeholder: 'e.g. Marketing',
      },
      {
        key: 'institution',
        label: 'Institution',
        type: 'text',
        required: true,
        placeholder: 'e.g. IE Business School',
      },
      {
        key: 'graduationYear',
        label: 'Graduation year',
        required: false,
        ...YEAR_FIELD,
      },
    ],
  },
  {
    value: 'experience',
    entryLabel: 'role',
    allowsFileless: true,
    fields: [
      {
        key: 'title',
        label: 'Job title',
        type: 'text',
        required: true,
        placeholder: 'e.g. CMO',
      },
      {
        key: 'company',
        label: 'Organisation',
        type: 'text',
        required: true,
        placeholder: 'e.g. DigitalEdge Agency',
      },
      { key: 'startYear', label: 'From', required: true, ...YEAR_FIELD },
      {
        key: 'endYear',
        label: 'To',
        required: false,
        type: 'number',
        placeholder: 'Leave blank if current',
      },
      {
        key: 'description',
        label: 'What you did there',
        type: 'textarea',
        required: false,
        placeholder: 'e.g. Led growth to €5M ARR.',
      },
    ],
  },
  {
    value: 'teaching',
    entryLabel: 'teaching role',
    allowsFileless: true,
    fields: [
      {
        key: 'institution',
        label: 'Institution / platform',
        type: 'text',
        required: true,
        placeholder: 'e.g. Kathmandu University',
      },
      {
        key: 'position',
        label: 'Position',
        type: 'text',
        required: true,
        placeholder: 'e.g. Visiting lecturer',
      },
      {
        key: 'duration',
        label: 'Duration',
        type: 'text',
        required: true,
        placeholder: 'e.g. 2019-2022',
      },
      {
        key: 'subjects',
        label: 'Subjects taught',
        type: 'text',
        required: true,
        placeholder: 'e.g. Digital marketing, SEO',
      },
      {
        key: 'mode',
        label: 'Teaching mode',
        type: 'select',
        required: true,
        options: TEACHING_MODES,
      },
    ],
  },
  {
    value: 'certificates',
    entryLabel: 'certification',
    allowsFileless: false,
    fields: [],
  },
  {
    value: 'awards',
    entryLabel: 'award',
    allowsFileless: true,
    fields: [
      {
        key: 'issuer',
        label: 'Awarded by',
        type: 'text',
        required: false,
      },
      { key: 'issueDate', label: 'Awarded on', type: 'date', required: false },
    ],
  },
  {
    value: 'resume',
    entryLabel: 'résumé',
    allowsFileless: false,
    fields: [],
  },
  {
    value: 'portfolio',
    entryLabel: 'work sample',
    allowsFileless: false,
    fields: [
      {
        key: 'link',
        label: 'Link',
        type: 'text',
        required: false,
        placeholder: 'https://…',
      },
    ],
  },
  { value: 'other', entryLabel: 'document', allowsFileless: false, fields: [] },
] as const satisfies readonly IDocumentTypeSpec[];

export function findDocumentTypeSpec(value: string | null | undefined) {
  return DOCUMENT_TYPE_SPECS.find((spec) => spec.value === value);
}

export function missingDocumentFields(
  documentType: string | null | undefined,
  metadata: Record<string, unknown> | null | undefined,
  fileCount: number,
): string[] {
  const spec = findDocumentTypeSpec(documentType);
  if (!spec) return ['document type'];

  const missing: string[] = [];
  const values = metadata ?? {};

  for (const field of spec.fields) {
    if (!field.required) continue;
    const value = values[field.key];
    const answered =
      (typeof value === 'string' && value.trim() !== '') ||
      (typeof value === 'number' && !Number.isNaN(value));
    if (!answered) {
      missing.push(field.label.toLowerCase());
    }
  }

  if (!spec.allowsFileless && fileCount === 0) {
    missing.push(`a file for this ${spec.entryLabel}`);
  }

  return missing;
}
