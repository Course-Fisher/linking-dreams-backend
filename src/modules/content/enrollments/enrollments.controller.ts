import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  ParseIntPipe,
  Query,
} from '@nestjs/common';
import {
  MemberHasPermission,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';

import { AuthorizationService } from '../common/authorization.service';
import { InstructorContextService } from '../../../common/shared/instructor-context.service';
import { EnrollmentsService } from './enrollments.service';
import { CreateEnrollmentDto } from './dto/create-enrollment.dto';
import { CreateEnrollmentIntentDto } from './dto/create-enrollment-intent.dto';
import { UpdateEnrollmentDto } from './dto/update-enrollment.dto';
import { EnrollmentsQueryDto } from './dto/enrollments-query.dto';
import { PaginationQueryDto } from '../../../common/dto/pagination.dto';

@Controller('enrollments')
export class EnrollmentsController {
  constructor(
    private readonly enrollmentsService: EnrollmentsService,
    private readonly authorizationService: AuthorizationService,
    private readonly instructorContext: InstructorContextService,
  ) {}

  @Post('intent')
  async createIntent(
    @Body() dto: CreateEnrollmentIntentDto,
    @Session() session: UserSession,
  ) {
    return this.enrollmentsService.createIntent(dto, session);
  }

  @Post()
  async create(
    @Body() createEnrollmentDto: CreateEnrollmentDto,
    @Session() session: UserSession,
  ) {
    return this.enrollmentsService.create(createEnrollmentDto, session);
  }

  @Get()
  @MemberHasPermission({ permissions: { students: ['read'] } })
  async findAll(
    @Session() session: UserSession,
    @Query() query: EnrollmentsQueryDto,
  ) {
    if (this.authorizationService.isAdmin(session))
      return this.enrollmentsService.findAllForAdmin({
        studentId: query.studentId,
        status: query.status,
        courseId: query.courseId,
        page: query.page ?? 1,
        limit: query.limit,
      });
    return this.enrollmentsService.findAllForInstructor(session, {
      status: query.status,
      page: query.page ?? 1,
      limit: query.limit,
    });
  }

  @Get('history')
  async findMyEnrollments(
    @Session() session: UserSession,
    @Query() query: PaginationQueryDto,
  ) {
    return this.enrollmentsService.findAllForStudent(session, {
      page: query.page ?? 1,
      limit: query.limit,
    });
  }

  @Get(':id')
  async findOne(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    if (this.authorizationService.isAdmin(session))
      return this.enrollmentsService.findOneForAdmin(id);
    if (await this.instructorContext.tryResolveInstructorId(session))
      return this.enrollmentsService.findOneForInstructor(id, session);
    return this.enrollmentsService.findOneForStudent(id, session);
  }

  @Patch(':id')
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() updateEnrollmentDto: UpdateEnrollmentDto,
    @Session() session: UserSession,
  ) {
    return this.enrollmentsService.update(id, updateEnrollmentDto, session);
  }

  @Delete(':id')
  @MemberHasPermission({ permissions: { students: ['delete'] } })
  async remove(@Param('id', ParseIntPipe) id: number) {
    return this.enrollmentsService.remove(id);
  }
}
