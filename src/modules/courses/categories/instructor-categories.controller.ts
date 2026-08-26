import {
  Body,
  Controller,
  Get,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { ApiExcludeController } from '@nestjs/swagger';

import { RequirePermission } from '@decorators/require-permission.decorator';
import { MemberScopeService } from '@shared/member-scope.service';
import { PermissionGuard } from '@shared/permission.guard';
import { CategoriesService } from './categories.service';
import { CategoriesQueryDto } from './dto/categories-query.dto';
import { CreateCategoryDto } from './dto/create-category.dto';

@ApiExcludeController()
@Controller('instructor/categories')
@UseGuards(PermissionGuard)
export class InstructorCategoriesController {
  constructor(
    private readonly categoriesService: CategoriesService,
    private readonly memberScope: MemberScopeService,
  ) {}

  @Post()
  @RequirePermission({ categories: ['create'] })
  async create(@Body() createCategoryDto: CreateCategoryDto) {
    return this.categoriesService.create(createCategoryDto);
  }

  @Get()
  @RequirePermission({ categories: ['read'] })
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
}
