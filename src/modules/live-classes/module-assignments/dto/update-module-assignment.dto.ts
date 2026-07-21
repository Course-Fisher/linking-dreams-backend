import { PartialType } from '@nestjs/mapped-types';
import { CreateModuleAssignmentDto } from './create-module-assignment.dto';

export class UpdateModuleAssignmentDto extends PartialType(
  CreateModuleAssignmentDto,
) {}
