import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { DOCUMENT_UPLOAD_OPTIONS } from '@utils/upload.util';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';

import { SubmitAssignmentDto } from './dto/submit-assignment.dto';
import { AssignmentSubmissionsService } from './assignment-submissions.service';
import { AssignmentsService } from './assignments.service';
import { AuditAction } from '@decorators/audit-action.decorator';

@ApiTags('Assignments')
@ApiBearerAuth()
@Controller('assignments')
export class AssignmentsController {
  constructor(
    private readonly assignmentsService: AssignmentsService,
    private readonly submissionsService: AssignmentSubmissionsService,
  ) {}

  @Get(':id')
  findOne(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.assignmentsService.findOne(id, session);
  }

  @Post(':id/submissions')
  @AuditAction({
    resource: 'assignments',
    action: 'create',
  })
  @UseInterceptors(FilesInterceptor('files', 10, DOCUMENT_UPLOAD_OPTIONS))
  submit(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: SubmitAssignmentDto,
    @UploadedFiles() files: Express.Multer.File[],
    @Session() session: UserSession,
  ) {
    return this.submissionsService.submit(id, session.user.id, dto, files);
  }
}
