import { PartialType } from '@nestjs/mapped-types';
import { CreateModuleAnnouncementDto } from './create-module-announcement.dto';

export class UpdateModuleAnnouncementDto extends PartialType(
  CreateModuleAnnouncementDto,
) {}
