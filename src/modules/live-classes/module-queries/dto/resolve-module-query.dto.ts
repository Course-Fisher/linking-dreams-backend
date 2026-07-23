import { IsBoolean } from 'class-validator';

export class ResolveModuleQueryDto {
  @IsBoolean()
  isResolved!: boolean;
}
