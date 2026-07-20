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
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthorizationService } from '@shared/authorization.service';
import { CreateWishlistDto } from './dto/create-wishlist.dto';
import { WishlistsQueryDto } from './dto/wishlists-query.dto';
import { WishlistsService } from './wishlists.service';

@ApiTags('Wishlists')
@ApiBearerAuth()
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
        page: query.page ?? 1,
        limit: query.limit,
        studentId: query.studentId ? String(query.studentId) : undefined,
      });
    }
    return this.wishlistsService.findAllForUser(session, {
      page: query.page ?? 1,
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
