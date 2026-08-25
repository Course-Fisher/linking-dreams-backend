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
  UseGuards,
} from '@nestjs/common';
import {
  MemberHasPermission,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import { ApiBearerAuth, ApiExcludeEndpoint, ApiTags } from '@nestjs/swagger';

import { RequirePermission } from '@decorators/require-permission.decorator';
import { AuthorizationService } from '@shared/authorization.service';
import { MemberScopeService } from '@shared/member-scope.service';
import { InstructorContextService } from '@shared/instructor-context.service';
import { PermissionGuard } from '@shared/permission.guard';
import { EnrollmentsService } from './enrollments.service';
import { CreateEnrollmentIntentDto } from './dto/create-enrollment-intent.dto';
import { UpdateEnrollmentDto } from './dto/update-enrollment.dto';
import { EnrollmentsQueryDto } from './dto/enrollments-query.dto';
import { PaginationQueryDto } from '@dto/pagination.dto';

@ApiTags('Enrollments')
@ApiBearerAuth()
@Controller('enrollments')
@UseGuards(PermissionGuard)
export class EnrollmentsController {
  constructor(
    private readonly enrollmentsService: EnrollmentsService,
    private readonly authorizationService: AuthorizationService,
    private readonly instructorContext: InstructorContextService,
    private readonly memberScope: MemberScopeService,
  ) {}

  @Post('intent')
  async createIntent(
    @Body() dto: CreateEnrollmentIntentDto,
    @Session() session: UserSession,
  ) {
    return this.enrollmentsService.createIntent(dto, session);
  }

  @Get('history')
  async findMyEnrollments(
    @Session() session: UserSession,
    @Query() query: PaginationQueryDto,
  ) {
    return this.enrollmentsService.findAll(session, {
      page: query.page ?? 1,
      limit: query.limit,
    });
  }

  @Get('course/:courseId')
  async findMyForCourse(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Session() session: UserSession,
  ) {
    return this.enrollmentsService.getMyEnrollmentForCourse(courseId, session);
  }

  @ApiExcludeEndpoint()
  @Get()
  @RequirePermission({ enrollments: ['read'] })
  async findAll(
    @Session() session: UserSession,
    @Query() query: EnrollmentsQueryDto,
  ) {
    if (this.authorizationService.isAdmin(session)) {
      return this.enrollmentsService.findAllForAdmin({
        scopedCourseIds: this.memberScope.courseIdsWhere(
          await this.memberScope.courseCondition(session),
        ),
        studentId: query.studentId,
        status: query.status,
        courseId: query.courseId,
        categoryId: query.categoryId,
        instructorId: query.instructorId,
        sortBy: query.sortBy,
        sortOrder: query.sortOrder,
        page: query.page ?? 1,
        limit: query.limit,
      });
    }
    return this.enrollmentsService.findAllForInstructor(session, {
      status: query.status,
      courseId: query.courseId,
      sortBy: query.sortBy,
      sortOrder: query.sortOrder,
      page: query.page ?? 1,
      limit: query.limit,
    });
  }

  @ApiExcludeEndpoint()
  @Get(':id/timeline')
  @RequirePermission({ enrollments: ['read'] })
  async getTimeline(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    if (!this.authorizationService.isAdmin(session)) {
      return { modules: [] };
    }
    return this.enrollmentsService.getEnrollmentTimeline(id);
  }

  @Get(':id')
  async findOne(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    if (this.authorizationService.isAdmin(session)) {
      return this.enrollmentsService.findOneForAdmin(id);
    }
    const instructorId =
      this.instructorContext.tryResolveInstructorId(session);
    if (instructorId !== null) {
      return this.enrollmentsService.findOneForInstructor(id, session);
    }
    return this.enrollmentsService.findOne(id, session);
  }

  @Patch(':id')
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() updateEnrollmentDto: UpdateEnrollmentDto,
    @Session() session: UserSession,
  ) {
    return this.enrollmentsService.update(id, updateEnrollmentDto, session);
  }

  @ApiExcludeEndpoint()
  @Delete(':id')
  @MemberHasPermission({ permissions: { enrollments: ['delete'] } })
  remove(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.enrollmentsService.remove(id, session);
  }
}
