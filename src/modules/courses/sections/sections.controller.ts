import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  MemberHasPermission,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import { ApiBearerAuth, ApiExcludeEndpoint, ApiTags } from '@nestjs/swagger';

import { RequireCourseOwnership } from '@decorators/course-ownership.decorator';
import { CourseOwnershipGuard } from '@shared/course-ownership.guard';
import { CourseOwnershipService } from '@shared/course-ownership.service';
import { AuthorizationService } from '@shared/authorization.service';
import { SearchQueryDto } from '@dto/pagination.dto';
import { ReorderDto } from '@dto/reorder.dto';
import { CreateSectionDto } from './dto/create-section.dto';
import { UpdateSectionDto } from './dto/update-section.dto';
import { SectionsService } from './sections.service';

@ApiTags('Sections')
@ApiBearerAuth()
@Controller('courses/:courseId/sections')
@UseGuards(CourseOwnershipGuard)
export class SectionsController {
  constructor(
    private readonly sectionsService: SectionsService,
    private readonly courseOwnership: CourseOwnershipService,
  ) {}

  @ApiExcludeEndpoint()
  @Post()
  @MemberHasPermission({ permissions: { courses: ['create'] } })
  create(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Body() createSectionDto: CreateSectionDto,
    @Session() session: UserSession,
  ) {
    return this.sectionsService.create(courseId, createSectionDto, session);
  }

  @Get()
  async findAll(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Query() query: SearchQueryDto,
    @Session() session: UserSession,
  ) {
    if (await this.courseOwnership.validateCourseOwnership(courseId, session)) {
      return this.sectionsService.findAllByCourse(courseId, {
        search: query.search,
        page: query.page ?? 1,
        limit: query.limit,
      });
    }
    return this.sectionsService.findAllForEnrolledStudent(courseId, session);
  }

  @ApiExcludeEndpoint()
  @Get(':id')
  @MemberHasPermission({ permissions: { courses: ['read'] } })
  findOne(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.sectionsService.findOneForInstructor(id, courseId, session);
  }

  @ApiExcludeEndpoint()
  @Patch('reorder')
  @MemberHasPermission({ permissions: { courses: ['update'] } })
  reorder(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Body() reorderDto: ReorderDto,
    @Session() session: UserSession,
  ) {
    return this.sectionsService.reorder(courseId, reorderDto.orders, session);
  }

  @ApiExcludeEndpoint()
  @Patch(':id')
  @MemberHasPermission({ permissions: { courses: ['update'] } })
  update(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Param('id', ParseIntPipe) id: number,
    @Body() updateSectionDto: UpdateSectionDto,
    @Session() session: UserSession,
  ) {
    return this.sectionsService.update(id, courseId, updateSectionDto, session);
  }

  @ApiExcludeEndpoint()
  @Delete(':id')
  @MemberHasPermission({ permissions: { courses: ['delete'] } })
  remove(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.sectionsService.remove(id, courseId, session);
  }
}
