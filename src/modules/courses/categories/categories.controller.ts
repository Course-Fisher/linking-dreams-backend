import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  ParseIntPipe,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  MemberHasPermission,
  OptionalAuth,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import { ApiExcludeEndpoint, ApiTags } from '@nestjs/swagger';

import { RequirePermission } from '@decorators/require-permission.decorator';
import { MemberScopeService } from '@shared/member-scope.service';
import { PermissionGuard } from '@shared/permission.guard';
import { CoursesQueryDto } from '../dto/courses-query.dto';
import { CategoriesService } from './categories.service';
import { CategoriesQueryDto } from './dto/categories-query.dto';
import { CreateCategoryDto } from './dto/create-category.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';

@ApiTags('Categories')
@OptionalAuth()
@Controller('categories')
@UseGuards(PermissionGuard)
export class CategoriesController {
  constructor(
    private readonly categoriesService: CategoriesService,
    private readonly memberScope: MemberScopeService,
  ) {}

  @ApiExcludeEndpoint()
  @Post()
  @RequirePermission({ categories: ['create'] })
  async create(@Body() createCategoryDto: CreateCategoryDto) {
    return this.categoriesService.create(createCategoryDto);
  }

  @Get()
  async findAll() {
    return this.categoriesService.findAll();
  }

  @ApiExcludeEndpoint()
  @Get('manage')
  @RequirePermission({ categories: ['read'] })
  async findAllForAdmin(
    @Session() session: UserSession,
    @Query() query: CategoriesQueryDto,
  ) {
    return this.categoriesService.findAllForAdmin({
      ...query,
      scopedCategoryIds: this.memberScope.categoryIdsWhere(
        await this.memberScope.courseCondition(session),
      ),
    });
  }

  @Get(':id/courses')
  async findCourses(@Param('id') id: string, @Query() query: CoursesQueryDto) {
    return this.categoriesService.findCourses(id, {
      search: query.search,
      page: query.page ?? 1,
      limit: query.limit,
      isFeatured: query.isFeatured,
      level: query.level,
      type: query.type,
      sortBy: query.sortBy,
      minPrice: query.minPrice,
      maxPrice: query.maxPrice,
      minRating: query.minRating,
    });
  }

  @Get(':id')
  async findOne(@Param('id') id: string) {
    return this.categoriesService.findOne(id);
  }

  @ApiExcludeEndpoint()
  @Patch(':id')
  @MemberHasPermission({ permissions: { categories: ['update'] } })
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() updateCategoryDto: UpdateCategoryDto,
  ) {
    return this.categoriesService.update(id, updateCategoryDto);
  }

  @ApiExcludeEndpoint()
  @Delete(':id')
  @MemberHasPermission({ permissions: { categories: ['delete'] } })
  async remove(@Param('id', ParseIntPipe) id: number) {
    return this.categoriesService.remove(id);
  }
}
