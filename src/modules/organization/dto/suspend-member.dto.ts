import { IsBoolean } from 'class-validator';

export class SuspendMemberDto {
  @IsBoolean()
  suspended: boolean;
}
