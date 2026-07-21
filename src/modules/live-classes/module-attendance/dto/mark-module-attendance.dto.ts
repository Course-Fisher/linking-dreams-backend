import { Type } from 'class-transformer';
import {
  ArrayNotEmpty,
  IsArray,
  IsIn,
  IsString,
  ValidateNested,
} from 'class-validator';

class ModuleAttendanceRecordDto {
  @IsString()
  studentId!: string;

  @IsIn(['present', 'absent', 'late'])
  status!: 'present' | 'absent' | 'late';
}

export class MarkModuleAttendanceDto {
  @IsArray()
  @ArrayNotEmpty()
  @ValidateNested({ each: true })
  @Type(() => ModuleAttendanceRecordDto)
  records!: ModuleAttendanceRecordDto[];
}
