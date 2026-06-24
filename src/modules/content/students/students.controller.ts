import { Controller, Get, Param, Query } from '@nestjs/common';
import {
  MemberHasPermission,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';

import { StudentsService } from './students.service';
import { AuthorizationService } from '../common/authorization.service';
import {
  PaginationQueryDto,
  SearchQueryDto,
} from '../../../common/dto/pagination.dto';

@Controller('students')
export class StudentsController {
  constructor(
    private readonly studentsService: StudentsService,
    private readonly authorizationService: AuthorizationService,
  ) {}

  @Get()
  @MemberHasPermission({ permissions: { students: ['read'] } })
  async findAll(
    @Session() session: UserSession,
    @Query() query: SearchQueryDto,
  ) {
    if (this.authorizationService.isAdmin(session))
      return this.studentsService.findAllForAdmin(query);
    return this.studentsService.findAllForInstructor(session, query);
  }

  @Get(':id')
  @MemberHasPermission({ permissions: { students: ['read'] } })
  getStudentDetail(@Session() session: UserSession, @Param('id') id: string) {
    return this.studentsService.getStudentDetail(id, session);
  }

  @Get(':id/activity')
  @MemberHasPermission({ permissions: { students: ['read'] } })
  getStudentActivity(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Query() query: PaginationQueryDto,
  ) {
    return this.studentsService.getStudentActivity(id, session, query);
  }
}
