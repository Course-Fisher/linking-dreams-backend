import { IsEnum } from 'class-validator';

export class RespondSplitDto {
  @IsEnum(['accept', 'reject'])
  action: 'accept' | 'reject';
}
