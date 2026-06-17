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
  Roles,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';

import { AuthorizationService } from '../common/authorization.service';
import { PaginationQueryDto } from '../../../common/dto/pagination.dto';
import { AnnouncementsService } from './announcements/announcements.service';
import { EnrollmentsService } from '../enrollments/enrollments.service';
import { ReviewsService } from './reviews/reviews.service';
import { SectionsService } from './sections/sections.service';
import { StudentsService } from '../students/students.service';
import { WishlistsService } from '../wishlists/wishlists.service';
import { ResourcesService } from './resources/resources.service';
import { CoursesService } from './courses.service';
import { CoursesQueryDto } from './dto/courses-query.dto';
import { CreateCourseDto } from './dto/create-course.dto';
import { UpdateCourseDto } from './dto/update-course.dto';
import { CreateResourceDto } from './resources/dto/create-resource.dto';
import { ResourcesQueryDto } from './resources/dto/resources-query.dto';
import { ReorderDto } from '../../../common/dto/reorder.dto';

@Controller('courses')
export class CoursesController {
  constructor(
    private readonly coursesService: CoursesService,
    private readonly enrollmentsService: EnrollmentsService,
    private readonly announcementsService: AnnouncementsService,
    private readonly reviewsService: ReviewsService,
    private readonly sectionsService: SectionsService,
    private readonly studentsService: StudentsService,
    private readonly wishlistsService: WishlistsService,
    private readonly authorizationService: AuthorizationService,
    private readonly resourcesService: ResourcesService,
  ) {}

  @Post()
  @Roles(['instructor'])
  async create(
    @Body() createCourseDto: CreateCourseDto,
    @Session() session: UserSession,
  ) {
    return this.coursesService.create(createCourseDto, session);
  }

  @Get()
  async findAll(
    @Session() session: UserSession,
    @Query() query: CoursesQueryDto,
  ) {
    if (this.authorizationService.isAdmin(session))
      return this.coursesService.findAllForAdmin({
        search: query.search,
        isPublished: query.isPublished,
        page: query.page ?? 1,
        limit: query.limit,
        categoryId: query.categoryId,
        isFeatured: query.isFeatured,
        level: query.level,
        sortBy: query.sortBy,
      });
    if (this.authorizationService.isInstructor(session))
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
    return this.coursesService.findAllForStudent({
      search: query.search,
      page: query.page ?? 1,
      limit: query.limit,
      categoryId: query.categoryId,
      isFeatured: query.isFeatured,
      level: query.level,
      sortBy: query.sortBy,
    });
  }

  @Get(':id')
  async findOne(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    if (this.authorizationService.isAdmin(session))
      return this.coursesService.findOneForAdmin(id);
    if (this.authorizationService.isInstructor(session))
      return this.coursesService.findOneForInstructor(id, session);
    return this.coursesService.findOneForStudent(id);
  }

  @Patch(':id')
  @MemberHasPermission({ permissions: { courses: ['update'] } })
  @Roles(['admin', 'instructor'])
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() updateCourseDto: UpdateCourseDto,
    @Session() session: UserSession,
  ) {
    return this.coursesService.update(id, updateCourseDto, session);
  }

  @Delete(':id')
  @MemberHasPermission({ permissions: { courses: ['delete'] } })
  @Roles(['admin', 'instructor'])
  async remove(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.coursesService.remove(id, session);
  }

  @Get(':id/enrollments')
  @MemberHasPermission({ permissions: { courses: ['read'] } })
  @Roles(['admin', 'instructor'])
  async findEnrollments(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
    @Query() query: PaginationQueryDto,
  ) {
    if (this.authorizationService.isAdmin(session))
      return this.enrollmentsService.findAllForAdmin({
        courseId: id,
        page: query.page ?? 1,
        limit: query.limit,
      });
    return this.enrollmentsService.findAllForInstructor(session, {
      courseId: id,
      page: query.page ?? 1,
      limit: query.limit,
    });
  }

  @Get(':id/wishlists')
  @MemberHasPermission({ permissions: { courses: ['read'] } })
  @Roles(['admin', 'instructor'])
  async findWishlists(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
    @Query() query: PaginationQueryDto,
  ) {
    if (this.authorizationService.isAdmin(session))
      return this.wishlistsService.findByCourseForAdmin(id, {
        page: query.page ?? 1,
        limit: query.limit,
      });
    return this.wishlistsService.findByCourseForInstructor(id, session, {
      page: query.page ?? 1,
      limit: query.limit,
    });
  }

  @Get(':id/announcements')
  async findAnnouncements(
    @Param('id', ParseIntPipe) id: number,
    @Query() query: PaginationQueryDto,
  ) {
    return this.announcementsService.findAllByCourse(id, {
      page: query.page ?? 1,
      limit: query.limit,
    });
  }

  @Get(':id/reviews')
  async findReviews(
    @Param('id', ParseIntPipe) id: number,
    @Query() query: PaginationQueryDto,
  ) {
    return this.reviewsService.findAllByCourse(id, {
      page: query.page ?? 1,
      limit: query.limit,
    });
  }

  @Get(':id/sections')
  async findSections(
    @Param('id', ParseIntPipe) id: number,
    @Query() query: PaginationQueryDto,
  ) {
    return this.sectionsService.findAllByCourse(id, {
      page: query.page ?? 1,
      limit: query.limit,
    });
  }

  @Get(':id/students')
  @MemberHasPermission({ permissions: { courses: ['read'] } })
  @Roles(['admin', 'instructor'])
  async findStudents(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
    @Query() query: PaginationQueryDto,
  ) {
    if (this.authorizationService.isAdmin(session))
      return this.studentsService.findByCourseForAdmin(id, {
        page: query.page ?? 1,
        limit: query.limit,
      });
    return this.studentsService.findByCourseForInstructor(id, session, {
      page: query.page ?? 1,
      limit: query.limit,
    });
  }

  @Get(':id/resources')
  async findResources(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
    @Query() query: ResourcesQueryDto,
  ) {
    if (this.authorizationService.isAdmin(session))
      return this.resourcesService.findByCourseForAdmin(id, {
        page: query.page ?? 1,
        limit: query.limit,
      });
    if (this.authorizationService.isInstructor(session))
      return this.resourcesService.findByCourseForInstructor(id, session, {
        page: query.page ?? 1,
        limit: query.limit,
      });
    return this.resourcesService.findByCourseForStudent(id, session, {
      page: query.page ?? 1,
      limit: query.limit,
    });
  }

  @Post(':id/resources')
  @MemberHasPermission({ permissions: { courses: ['create'] } })
  @Roles(['admin', 'instructor'])
  async createResource(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CreateResourceDto,
    @Session() session: UserSession,
  ) {
    return this.resourcesService.create(id, dto, session);
  }

  @Patch(':id/resources/reorder')
  @MemberHasPermission({ permissions: { courses: ['update'] } })
  @Roles(['admin', 'instructor'])
  async reorderResources(
    @Param('id', ParseIntPipe) id: number,
    @Body() reorderDto: ReorderDto,
    @Session() session: UserSession,
  ) {
    return this.resourcesService.reorder(id, reorderDto.orders, session);
  }
}
