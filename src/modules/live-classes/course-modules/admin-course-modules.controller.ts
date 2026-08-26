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
import { ApiExcludeController } from '@nestjs/swagger';

import { PaginationQueryDto } from '@dto/pagination.dto';
import { ReorderDto } from '@dto/reorder.dto';
import { CourseModulesService } from './course-modules.service';
import { CreateCourseModuleDto } from './dto/create-course-module.dto';
import { UpdateCourseModuleDto } from './dto/update-course-module.dto';
import { PriceSplitDto } from './dto/price-split.dto';
import { SetModuleBundlesDto } from './dto/set-module-bundles.dto';
import { UpdateModuleOfferDto } from './dto/update-module-offer.dto';
import { isSlotType } from './module-type.util';

@ApiExcludeController()
@Controller('admin/courses/:courseId/manage-modules')
export class AdminCourseModulesController {
  constructor(private readonly courseModulesService: CourseModulesService) {}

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
  @MemberHasPermission({ permissions: { courses: ['read'] } })
  findAll(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Query() query: PaginationQueryDto,
    @Session() session: UserSession,
  ) {
    return this.courseModulesService.findAllForInstructor(courseId, session, {
      page: query.page ?? 1,
      limit: query.limit,
    });
  }

  @Get('matrix')
  @MemberHasPermission({ permissions: { courses: ['read'] } })
  getMatrix(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Session() session: UserSession,
  ) {
    return this.courseModulesService.getMatrix(courseId, session);
  }

  @Patch('price-split')
  @MemberHasPermission({ permissions: { courses: ['update'] } })
  setPriceSplit(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Body() dto: PriceSplitDto,
    @Session() session: UserSession,
  ) {
    return this.courseModulesService.setPriceSplit(courseId, dto, session);
  }

  @Get('bundles')
  @MemberHasPermission({ permissions: { courses: ['read'] } })
  getBundles(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Session() session: UserSession,
  ) {
    return this.courseModulesService.getBundles(courseId, session);
  }

  @Patch('bundles')
  @MemberHasPermission({ permissions: { courses: ['update'] } })
  setBundles(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Body() dto: SetModuleBundlesDto,
    @Session() session: UserSession,
  ) {
    return this.courseModulesService.setBundles(courseId, dto, session);
  }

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

  @Post('offers')
  @MemberHasPermission({ permissions: { module_offers: ['create'] } })
  createOffer(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Body() dto: CreateCourseModuleDto,
    @Session() session: UserSession,
  ) {
    const type = dto.type && isSlotType(dto.type) ? dto.type : 'offer';
    return this.courseModulesService.create(courseId, dto, session, type);
  }

  @Get(':id')
  @MemberHasPermission({ permissions: { courses: ['read'] } })
  findOne(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.courseModulesService.findOneForInstructor(id, session);
  }

  @Patch(':id')
  @MemberHasPermission({ permissions: { courses: ['update'] } })
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateCourseModuleDto,
    @Session() session: UserSession,
  ) {
    return this.courseModulesService.update(id, dto, session);
  }

  @Patch(':id/offers')
  @MemberHasPermission({ permissions: { module_offers: ['update'] } })
  updateOffer(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateModuleOfferDto,
    @Session() session: UserSession,
  ) {
    return this.courseModulesService.updateOfferData(id, dto, session);
  }

  @Get(':id/responses')
  @MemberHasPermission({ permissions: { module_offers: ['read'] } })
  getOfferResponses(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.courseModulesService.getOfferResponses(id, session);
  }

  @Delete(':id')
  @MemberHasPermission({ permissions: { courses: ['delete'] } })
  remove(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.courseModulesService.remove(id, session);
  }
}
