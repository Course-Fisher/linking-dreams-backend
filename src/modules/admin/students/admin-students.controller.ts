import { Controller, Get, Param, Query } from '@nestjs/common';
import {
  MemberHasPermission,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';

import {
  PaginationQueryDto,
  SearchQueryDto,
} from '../../../common/dto/pagination.dto';
import { StudentsService } from '../../content/students/students.service';

@Controller('admin/students')
export class AdminStudentsController {
  constructor(private readonly studentsService: StudentsService) {}

  @Get()
  @MemberHasPermission({ permissions: { students: ['read'] } })
  findAll(@Query() query: SearchQueryDto) {
    return this.studentsService.findAllForAdmin(query);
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
