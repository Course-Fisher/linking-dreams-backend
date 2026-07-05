import { ArrayNotEmpty, IsInt } from 'class-validator';

export class SetStudentPreferencesDto {
  @ArrayNotEmpty()
  @IsInt({ each: true })
  categoryIds: number[];
}
