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
import { CreateWishlistDto } from './dto/create-wishlist.dto';
import { WishlistsQueryDto } from './dto/wishlists-query.dto';
import { WishlistsService } from './wishlists.service';

@Controller('wishlists')
export class WishlistsController {
  constructor(
    private readonly wishlistsService: WishlistsService,
    private readonly authorizationService: AuthorizationService,
  ) {}

  @Post()
  async create(
    @Body() dto: CreateWishlistDto,
    @Session() session: UserSession,
  ) {
    return this.wishlistsService.create(dto.courseId, session);
  }

  @Get()
  async findAll(
    @Session() session: UserSession,
    @Query() query: WishlistsQueryDto,
  ) {
    if (this.authorizationService.isAdmin(session)) {
      return this.wishlistsService.findAllForAdmin({
        cursor: query.cursor,
        limit: query.limit,
        studentId: query.studentId ? String(query.studentId) : undefined,
      });
    }
    return this.wishlistsService.findAllForUser(session, {
      cursor: query.cursor,
      limit: query.limit,
    });
  }

  @Delete(':id')
  async remove(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.wishlistsService.remove(id, session);
  }
}
