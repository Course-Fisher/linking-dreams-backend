import {
  Body,
  Controller,
  Delete,
  Param,
  ParseIntPipe,
  Patch,
  Post,
} from '@nestjs/common';
import {
  MemberHasPermission,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import { ApiExcludeController } from '@nestjs/swagger';

import { ModuleNotesService } from './module-notes.service';
import { CreateModuleNoteDto } from './dto/create-module-note.dto';
import { UpdateModuleNoteDto } from './dto/update-module-note.dto';

@ApiExcludeController()
@Controller('admin')
export class AdminModuleNotesController {
  constructor(private readonly moduleNotesService: ModuleNotesService) {}

  @Post('modules/:moduleId/notes')
  @MemberHasPermission({ permissions: { courses: ['create'] } })
  create(
    @Param('moduleId', ParseIntPipe) moduleId: number,
    @Body() dto: CreateModuleNoteDto,
    @Session() session: UserSession,
  ) {
    return this.moduleNotesService.create(moduleId, dto, session);
  }

  @Patch('module-notes/:id')
  @MemberHasPermission({ permissions: { courses: ['update'] } })
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateModuleNoteDto,
    @Session() session: UserSession,
  ) {
    return this.moduleNotesService.update(id, dto, session);
  }

  @Delete('module-notes/:id')
  @MemberHasPermission({ permissions: { courses: ['delete'] } })
  remove(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.moduleNotesService.remove(id, session);
  }
}
