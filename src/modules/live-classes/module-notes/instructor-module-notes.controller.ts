import {
  Body,
  Controller,
  Delete,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { ApiExcludeController } from '@nestjs/swagger';

import { RequirePermission } from '@decorators/require-permission.decorator';
import { PermissionGuard } from '@shared/permission.guard';
import { ModuleNotesService } from './module-notes.service';
import { CreateModuleNoteDto } from './dto/create-module-note.dto';
import { UpdateModuleNoteDto } from './dto/update-module-note.dto';

@ApiExcludeController()
@Controller('instructor')
@UseGuards(PermissionGuard)
export class InstructorModuleNotesController {
  constructor(private readonly moduleNotesService: ModuleNotesService) {}

  @Post('modules/:moduleId/notes')
  @RequirePermission({ courses: ['create'] })
  create(
    @Param('moduleId', ParseIntPipe) moduleId: number,
    @Body() dto: CreateModuleNoteDto,
    @Session() session: UserSession,
  ) {
    return this.moduleNotesService.create(moduleId, dto, session);
  }

  @Patch('module-notes/:id')
  @RequirePermission({ courses: ['update'] })
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateModuleNoteDto,
    @Session() session: UserSession,
  ) {
    return this.moduleNotesService.update(id, dto, session);
  }

  @Delete('module-notes/:id')
  @RequirePermission({ courses: ['delete'] })
  remove(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.moduleNotesService.remove(id, session);
  }
}
