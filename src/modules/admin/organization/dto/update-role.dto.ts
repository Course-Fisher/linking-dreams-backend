import { IsObject } from 'class-validator';

export class UpdateRoleDto {
  @IsObject()
  permission: Record<string, string[]>;
}
