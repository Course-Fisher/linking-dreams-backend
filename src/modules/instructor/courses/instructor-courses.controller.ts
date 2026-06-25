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
} from '@nestjs/common';
import {
  MemberHasPermission,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';

import { CourseOwnershipService } from '../../../common/shared/course-ownership.service';
import { PaginationQueryDto } from '../../../common/dto/pagination.dto';
import { ReorderDto } from '../../../common/dto/reorder.dto';
import { AnnouncementsService } from '../../content/courses/announcements/announcements.service';
import { CoursesService } from '../../content/courses/courses.service';
import { CoursesQueryDto } from '../../content/courses/dto/courses-query.dto';
import { CreateCourseDto } from '../../content/courses/dto/create-course.dto';
import { UpdateCourseDto } from '../../content/courses/dto/update-course.dto';
import { EnrollmentsService } from '../../content/enrollments/enrollments.service';
import { CreateResourceDto } from '../../content/courses/resources/dto/create-resource.dto';
import { ResourcesQueryDto } from '../../content/courses/resources/dto/resources-query.dto';
import { ResourcesService } from '../../content/courses/resources/resources.service';
import { AnnouncementsQueryDto } from '../../content/courses/announcements/dto/announcements-query.dto';
import { ReviewsService } from '../../content/courses/reviews/reviews.service';
import { ReviewsQueryDto } from '../../content/courses/reviews/dto/reviews-query.dto';
import { SectionsService } from '../../content/courses/sections/sections.service';
import { StudentsService } from '../../content/students/students.service';
import { WishlistsService } from '../../content/wishlists/wishlists.service';

@Controller('instructor/courses')
export class InstructorCoursesController {
  constructor(
    private readonly coursesService: CoursesService,
    private readonly enrollmentsService: EnrollmentsService,
    private readonly announcementsService: AnnouncementsService,
    private readonly reviewsService: ReviewsService,
    private readonly sectionsService: SectionsService,
    private readonly studentsService: StudentsService,
    private readonly wishlistsService: WishlistsService,
    private readonly resourcesService: ResourcesService,
    private readonly courseOwnership: CourseOwnershipService,
  ) {}

  @Post()
  @MemberHasPermission({ permissions: { courses: ['create'] } })
  create(
    @Body() createCourseDto: CreateCourseDto,
    @Session() session: UserSession,
  ) {
    return this.coursesService.create(createCourseDto, session);
  }

  @Get()
  @MemberHasPermission({ permissions: { courses: ['read'] } })
  findAll(@Session() session: UserSession, @Query() query: CoursesQueryDto) {
    return this.coursesService.findAllForInstructor(session, {
      search: query.search,
      isPublished: query.isPublished,
      page: query.page ?? 1,
      limit: query.limit,
      categoryId: query.categoryId,
      isFeatured: query.isFeatured,
      level: query.level,
      sortBy: query.sortBy,
    });
  }

  @Get(':id')
  @MemberHasPermission({ permissions: { courses: ['read'] } })
  findOne(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.coursesService.findOneForInstructor(id, session);
  }

  @Patch(':id')
  @MemberHasPermission({ permissions: { courses: ['update'] } })
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() updateCourseDto: UpdateCourseDto,
    @Session() session: UserSession,
  ) {
    return this.coursesService.update(id, updateCourseDto, session);
  }

  @Delete(':id')
  @MemberHasPermission({ permissions: { courses: ['delete'] } })
  remove(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.coursesService.remove(id, session);
  }

  @Get(':id/enrollments')
  @MemberHasPermission({ permissions: { courses: ['read'] } })
  findEnrollments(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
    @Query() query: PaginationQueryDto,
  ) {
    return this.enrollmentsService.findAllForInstructor(session, {
      courseId: id,
      page: query.page ?? 1,
      limit: query.limit,
    });
  }

  @Get(':id/wishlists')
  @MemberHasPermission({ permissions: { courses: ['read'] } })
  findWishlists(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
    @Query() query: PaginationQueryDto,
  ) {
    return this.wishlistsService.findByCourseForInstructor(id, session, {
      page: query.page ?? 1,
      limit: query.limit,
    });
  }

  @Get(':id/students')
  @MemberHasPermission({ permissions: { courses: ['read'] } })
  findStudents(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
    @Query() query: PaginationQueryDto,
  ) {
    return this.studentsService.findByCourseForInstructor(id, session, {
      page: query.page ?? 1,
      limit: query.limit,
    });
  }

  @Get(':id/resources')
  @MemberHasPermission({ permissions: { courses: ['read'] } })
  findResources(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
    @Query() query: ResourcesQueryDto,
  ) {
    return this.resourcesService.findByCourseForInstructor(id, session, {
      page: query.page ?? 1,
      limit: query.limit,
    });
  }

  @Post(':id/resources')
  @MemberHasPermission({ permissions: { courses: ['create'] } })
  createResource(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CreateResourceDto,
    @Session() session: UserSession,
  ) {
    return this.resourcesService.create(id, dto, session);
  }

  @Patch(':id/resources/reorder')
  @MemberHasPermission({ permissions: { courses: ['update'] } })
  reorderResources(
    @Param('id', ParseIntPipe) id: number,
    @Body() reorderDto: ReorderDto,
    @Session() session: UserSession,
  ) {
    return this.resourcesService.reorder(id, reorderDto.orders, session);
  }

  @Get(':id/sections')
  @MemberHasPermission({ permissions: { courses: ['read'] } })
  async findSections(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
    @Query() query: PaginationQueryDto,
  ) {
    await this.courseOwnership.assertCourseOwnership(id, session);
    return this.sectionsService.findAllByCourse(id, {
      page: query.page ?? 1,
      limit: query.limit,
    });
  }

  @Get(':id/announcements')
  @MemberHasPermission({ permissions: { announcements: ['read'] } })
  async findAnnouncements(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
    @Query() query: AnnouncementsQueryDto,
  ) {
    await this.courseOwnership.assertCourseOwnership(id, session);
    return this.announcementsService.findAllByCourse(id, {
      type: query.type,
      page: query.page ?? 1,
      limit: query.limit,
    });
  }

  @Get(':id/reviews')
  @MemberHasPermission({ permissions: { courses: ['read'] } })
  async findReviews(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
    @Query() query: ReviewsQueryDto,
  ) {
    await this.courseOwnership.assertCourseOwnership(id, session);
    return this.reviewsService.findAllByCourse(id, {
      studentId: String(query.studentId),
      rating: query.rating,
      isPublished: query.isPublished,
      page: query.page ?? 1,
      limit: query.limit,
    });
  }
}
