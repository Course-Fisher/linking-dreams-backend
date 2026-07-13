import { IsIn } from 'class-validator';

export class RespondSplitDto {
  @IsIn(['accept', 'reject'])
  action: 'accept' | 'reject';
}
