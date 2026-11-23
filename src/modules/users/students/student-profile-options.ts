export const ACADEMIC_BACKGROUNDS = [
  { value: 'see', label: 'SEE / Class 10' },
  { value: 'plus_two', label: '+2 / Class 12' },
  { value: 'diploma', label: 'Diploma' },
  { value: 'bachelor_studying', label: "Bachelor's (studying)" },
  { value: 'bachelor_completed', label: "Bachelor's (completed)" },
  { value: 'master_or_higher', label: "Master's or higher" },
  { value: 'other', label: 'Other' },
] as const;

export const OCCUPATIONS = [
  { value: 'student', label: 'Student' },
  { value: 'employed', label: 'Employed' },
  { value: 'self_employed', label: 'Self-employed' },
  { value: 'job_seeker', label: 'Job seeker' },
  { value: 'other', label: 'Other' },
] as const;

export const OCCUPATION_VALUES = OCCUPATIONS.map((item) => item.value);

// A student's profile is complete for the app when every starred field is filled.
export const REQUIRED_PROFILE_FIELDS = [
  'name',
  'phoneNumber',
  'dateOfBirth',
  'academic',
  'currentAddress',
  'homeAddress',
] as const;
