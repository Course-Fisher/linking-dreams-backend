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

import { MemberScopeService } from '@shared/member-scope.service';
import { CategoriesService } from './categories.service';
import { CategoriesQueryDto } from './dto/categories-query.dto';
import { CreateCategoryDto } from './dto/create-category.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';

@ApiExcludeController()
@Controller('admin/categories')
export class AdminCategoriesController {
  constructor(
    private readonly categoriesService: CategoriesService,
    private readonly memberScope: MemberScopeService,
  ) {}

  @Post()
  @MemberHasPermission({ permissions: { categories: ['create'] } })
  async create(@Body() createCategoryDto: CreateCategoryDto) {
    return this.categoriesService.create(createCategoryDto);
  }

  @Get()
  @MemberHasPermission({ permissions: { categories: ['read'] } })
  async findAll(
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

  @Patch(':id')
  @MemberHasPermission({ permissions: { categories: ['update'] } })
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() updateCategoryDto: UpdateCategoryDto,
  ) {
    return this.categoriesService.update(id, updateCategoryDto);
  }

  @Delete(':id')
  @MemberHasPermission({ permissions: { categories: ['delete'] } })
  async remove(@Param('id', ParseIntPipe) id: number) {
    return this.categoriesService.remove(id);
  }
}
