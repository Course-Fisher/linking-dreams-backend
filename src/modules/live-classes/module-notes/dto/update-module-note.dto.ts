import { PartialType } from '@nestjs/mapped-types';
import { CreateModuleNoteDto } from './create-module-note.dto';

export class UpdateModuleNoteDto extends PartialType(CreateModuleNoteDto) {}
