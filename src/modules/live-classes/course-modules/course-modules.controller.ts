import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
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

import { CourseOwnershipGuard } from '@shared/course-ownership.guard';
import { CourseOwnershipService } from '@shared/course-ownership.service';
import { AuthorizationService } from '@shared/authorization.service';
import { PaginationQueryDto } from '@dto/pagination.dto';
import { ReorderDto } from '@dto/reorder.dto';
import { CourseModulesService } from './course-modules.service';
import { CreateCourseModuleDto } from './dto/create-course-module.dto';
import { UpdateCourseModuleDto } from './dto/update-course-module.dto';
import { PriceSplitDto } from './dto/price-split.dto';
import { SetModuleBundlesDto } from './dto/set-module-bundles.dto';
import { UpdateModuleOfferDto } from './dto/update-module-offer.dto';
import { RespondToOfferDto } from './dto/respond-to-offer.dto';

@ApiTags('Course Modules')
@ApiBearerAuth()
@Controller('courses/:courseId/modules')
@UseGuards(CourseOwnershipGuard)
export class CourseModulesController {
  constructor(
    private readonly courseModulesService: CourseModulesService,
    private readonly authorizationService: AuthorizationService,
    private readonly courseOwnership: CourseOwnershipService,
  ) {}

  @ApiExcludeEndpoint()
  @Post()
  @MemberHasPermission({ permissions: { courses: ['create'] } })
  create(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Body() dto: CreateCourseModuleDto,
    @Session() session: UserSession,
  ) {
    return this.courseModulesService.create(courseId, dto, session);
  }

  @Get()
  async findAll(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Query() query: PaginationQueryDto,
    @Session() session: UserSession,
  ) {
    if (await this.courseOwnership.validateCourseOwnership(courseId, session)) {
      return this.courseModulesService.findAllForInstructor(courseId, session, {
        page: query.page ?? 1,
        limit: query.limit,
      });
    }
    return this.courseModulesService.findAllForStudent(courseId, session);
  }

  @ApiExcludeEndpoint()
  @Get('matrix')
  @MemberHasPermission({ permissions: { courses: ['read'] } })
  getMatrix(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Session() session: UserSession,
  ) {
    return this.courseModulesService.getMatrix(courseId, session);
  }

  @ApiExcludeEndpoint()
  @Patch('price-split')
  @MemberHasPermission({ permissions: { courses: ['update'] } })
  setPriceSplit(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Body() dto: PriceSplitDto,
    @Session() session: UserSession,
  ) {
    if (!this.authorizationService.isAdmin(session)) {
      throw new ForbiddenException('Only platform admins can set price splits');
    }
    return this.courseModulesService.setPriceSplit(courseId, dto, session);
  }

  @ApiExcludeEndpoint()
  @Get('bundles')
  async getBundles(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Session() session: UserSession,
  ) {
    if (await this.courseOwnership.validateCourseOwnership(courseId, session)) {
      return this.courseModulesService.getBundles(courseId, session);
    }
    return this.courseModulesService.findBundlesForStudent(courseId);
  }

  @ApiExcludeEndpoint()
  @Patch('bundles')
  @MemberHasPermission({ permissions: { courses: ['update'] } })
  setBundles(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Body() dto: SetModuleBundlesDto,
    @Session() session: UserSession,
  ) {
    if (!this.authorizationService.isAdmin(session)) {
      throw new ForbiddenException('Only platform admins can set price splits');
    }
    return this.courseModulesService.setBundles(courseId, dto, session);
  }

  @ApiExcludeEndpoint()
  @Patch('reorder')
  @MemberHasPermission({ permissions: { courses: ['update'] } })
  reorder(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Body() reorderDto: ReorderDto,
    @Session() session: UserSession,
  ) {
    return this.courseModulesService.reorder(
      courseId,
      reorderDto.orders,
      session,
    );
  }

  @ApiExcludeEndpoint()
  @Post('offers')
  @MemberHasPermission({ permissions: { module_offers: ['create'] } })
  createOffer(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Body() dto: CreateCourseModuleDto,
    @Session() session: UserSession,
  ) {
    return this.courseModulesService.create(courseId, dto, session, 'offer');
  }

  @Get(':id')
  async findOne(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    if (await this.courseOwnership.validateCourseOwnership(courseId, session)) {
      return this.courseModulesService.findOneForInstructor(id, session);
    }
    return this.courseModulesService.findOneForStudent(id, session);
  }

  @ApiExcludeEndpoint()
  @Patch(':id')
  @MemberHasPermission({ permissions: { courses: ['update'] } })
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateCourseModuleDto,
    @Session() session: UserSession,
  ) {
    return this.courseModulesService.update(id, dto, session);
  }

  @ApiExcludeEndpoint()
  @Patch(':id/offers')
  @MemberHasPermission({ permissions: { module_offers: ['update'] } })
  updateOffer(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateModuleOfferDto,
    @Session() session: UserSession,
  ) {
    return this.courseModulesService.updateOfferData(id, dto, session);
  }

  @ApiExcludeEndpoint()
  @Get(':id/responses')
  @MemberHasPermission({ permissions: { module_offers: ['read'] } })
  getOfferResponses(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.courseModulesService.getOfferResponses(id, session);
  }

  @Post(':id/respond')
  async respond(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: RespondToOfferDto,
    @Session() session: UserSession,
  ) {
    return this.courseModulesService.respondToOffer(id, session.user.id, dto);
  }

  @ApiExcludeEndpoint()
  @Delete(':id')
  @MemberHasPermission({ permissions: { courses: ['delete'] } })
  async remove(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    const courseModule = await this.courseModulesService.getModuleOrThrow(id);
    if (courseModule.type === 'offer') {
      if (!this.authorizationService.isAdmin(session)) {
        throw new ForbiddenException(
          'Only platform admins can delete offer modules',
        );
      }
    }
    return this.courseModulesService.remove(id, session);
  }
}
