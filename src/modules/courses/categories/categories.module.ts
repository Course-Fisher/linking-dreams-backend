import { Module } from '@nestjs/common';
import { CoursesModule } from '../courses.module';
import { CategoriesService } from './categories.service';
import { CategoriesController } from './categories.controller';
import { AdminCategoriesController } from './admin-categories.controller';
import { InstructorCategoriesController } from './instructor-categories.controller';

@Module({
  imports: [CoursesModule],
  controllers: [
    CategoriesController,
    AdminCategoriesController,
    InstructorCategoriesController,
  ],
  providers: [CategoriesService],
  exports: [CategoriesService],
})
export class CategoriesModule {}
