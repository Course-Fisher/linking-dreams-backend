import { IsObject, IsString } from 'class-validator';

export class CreateRoleDto {
  @IsString()
  name: string;

  @IsObject()
  permission: Record<string, string[]>;
}
