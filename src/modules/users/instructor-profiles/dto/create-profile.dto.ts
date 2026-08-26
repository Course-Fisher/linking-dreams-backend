import { Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsInt,
  IsIn,
  IsISO8601,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';
import {
  GENDER_VALUES,
  TEACHING_LANGUAGE_VALUES,
  TEACHING_LEVEL_VALUES,
  TIME_COMMITMENT_VALUES,
  TIME_SLOT_VALUES,
} from '../onboarding-fields';

const toArray = ({ value }: { value: unknown }): unknown => {
  if (value === undefined || value === null || value === '') return undefined;
  if (Array.isArray(value)) return value;
  if (typeof value !== 'string') return [value];
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [parsed];
  } catch {
    return [value];
  }
};

const toNumberArray = (params: { value: unknown }): unknown => {
  const array = toArray(params);
  if (!Array.isArray(array)) return array;
  return array.map((item) => Number(item)).filter((n) => Number.isInteger(n));
};

const toBoolean = ({ value }: { value: unknown }): unknown => {
  if (typeof value === 'boolean') return value;
  if (value === 'true') return true;
  if (value === 'false') return false;
  return undefined;
};

export class CreateProfileDto {
  @IsOptional()
  @IsString()
  headline?: string;

  @IsOptional()
  @IsString()
  bio?: string;

  @IsOptional()
  @IsString()
  qualifications?: string;

  @IsOptional()
  @IsString()
  expertiseAreas?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  yearsOfExperience?: number;

  @IsOptional()
  @IsString()
  socialLinks?: string;

  @IsOptional()
  @IsString()
  phoneNumber?: string;

  @IsOptional()
  @IsString()
  location?: string;

  @IsOptional()
  @IsString()
  profileImage?: string;

  @IsOptional()
  @IsIn(GENDER_VALUES)
  gender?: string;

  @IsOptional()
  @IsString()
  currentOccupation?: string;

  @IsOptional()
  @IsString()
  currentOrganization?: string;

  @IsOptional()
  @IsString()
  jobTitle?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  yearsOfIndustryExperience?: number;

  @IsOptional()
  @IsString()
  linkedinUrl?: string;

  @IsOptional()
  @IsString()
  websiteUrl?: string;

  @IsOptional()
  @Transform(toNumberArray)
  @IsArray()
  @IsInt({ each: true })
  teachingCategoryIds?: number[];

  @IsOptional()
  @IsString()
  customCategories?: string;

  @IsOptional()
  @IsString()
  subjects?: string;

  @IsOptional()
  @IsString()
  skills?: string;

  @IsOptional()
  @Transform(toArray)
  @IsArray()
  @IsIn(TEACHING_LEVEL_VALUES, { each: true })
  teachingLevels?: string[];

  @IsOptional()
  @Transform(toArray)
  @IsArray()
  @IsIn(TEACHING_LANGUAGE_VALUES, { each: true })
  teachingLanguages?: string[];

  @IsOptional()
  @IsString()
  certificationsSummary?: string;

  @IsOptional()
  @IsString()
  portfolioLinks?: string;

  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  hasTaughtBefore?: boolean;

  @IsOptional()
  @Transform(toArray)
  @IsArray()
  @IsIn(TIME_SLOT_VALUES, { each: true })
  preferredTimeSlots?: string[];

  @IsOptional()
  @IsIn(TIME_COMMITMENT_VALUES)
  timeCommitment?: string;

  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  hasComputer?: boolean;

  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  hasStableInternet?: boolean;

  @IsOptional()
  @IsString()
  revenueExpectation?: string;

  @IsOptional()
  @IsString()
  referenceNumber?: string;

  @IsOptional()
  @IsString()
  additionalComments?: string;

  @IsOptional()
  @IsString()
  legalName?: string;

  @IsOptional()
  @IsISO8601()
  dateOfBirth?: string;

  @IsOptional()
  @IsString()
  addressLine?: string;

  @IsOptional()
  @IsString()
  city?: string;

  @IsOptional()
  @IsString()
  state?: string;

  @IsOptional()
  @IsString()
  postalCode?: string;

  @IsOptional()
  @IsString()
  country?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  onboardingStep?: number;

  @IsOptional()
  @Transform(({ value }) => (Array.isArray(value) ? value : [value]))
  @IsArray()
  @IsString({ each: true })
  documentLabels?: string[];
}
