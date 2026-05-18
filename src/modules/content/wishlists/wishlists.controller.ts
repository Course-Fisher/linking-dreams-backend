import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Query,
} from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { AuthorizationService } from '../common/authorization.service';
import { WishlistsQueryDto } from './dto/wishlists-query.dto';
import { WishlistsService } from './wishlists.service';

@Controller('courses/:courseId/wishlists')
export class WishlistsController {
  constructor(
    private readonly wishlistsService: WishlistsService,
    private readonly authorizationService: AuthorizationService,
  ) {}

  @Post()
  async create(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Session() session: UserSession,
  ) {
    return this.wishlistsService.create(courseId, session);
  }

  @Get()
  async findAll(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Session() session: UserSession,
    @Query() query: WishlistsQueryDto,
  ) {
    if (this.authorizationService.isAdmin(session)) {
      return this.wishlistsService.findAllForAdmin({
        ...query,
        studentId: query.studentId ? String(query.studentId) : undefined,
        courseId,
      });
    }
    return this.wishlistsService.findAllForUser(session, {
      cursor: query.cursor,
      limit: query.limit,
    });
  }

  @Delete(':id')
  async remove(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.wishlistsService.remove(courseId, id, session);
  }
}
