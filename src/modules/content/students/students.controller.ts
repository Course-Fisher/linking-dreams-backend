import { Controller, Get, Query } from '@nestjs/common';
import {
  MemberHasPermission,
  Roles,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';

import { StudentsService } from './students.service';
import { AuthorizationService } from '../common/authorization.service';
import { SearchQueryDto } from '../../../common/dto/pagination.dto';

@Controller('students')
export class StudentsController {
  constructor(
    private readonly studentsService: StudentsService,
    private readonly authorizationService: AuthorizationService,
  ) {}

  @Get()
  @MemberHasPermission({ permissions: { students: ['read'] } })
  @Roles(['admin', 'instructor'])
  async findAll(
    @Session() session: UserSession,
    @Query() query: SearchQueryDto,
  ) {
    if (this.authorizationService.isAdmin(session))
      return this.studentsService.findAllForAdmin(query);
    return this.studentsService.findAllForInstructor(session, query);
  }
}
