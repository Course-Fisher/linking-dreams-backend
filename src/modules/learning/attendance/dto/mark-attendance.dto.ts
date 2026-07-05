import { Type } from 'class-transformer';
import {
  ArrayNotEmpty,
  IsArray,
  IsIn,
  IsString,
  ValidateNested,
} from 'class-validator';

class AttendanceRecordDto {
  @IsString()
  studentId: string;

  @IsIn(['present', 'absent', 'late'])
  status: 'present' | 'absent' | 'late';
}

export class MarkAttendanceDto {
  @IsArray()
  @ArrayNotEmpty()
  @ValidateNested({ each: true })
  @Type(() => AttendanceRecordDto)
  records: AttendanceRecordDto[];
}
