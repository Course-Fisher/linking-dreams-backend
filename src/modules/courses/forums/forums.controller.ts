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
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { DOCUMENT_UPLOAD_OPTIONS } from '@utils/upload.util';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';

import { CreatePostDto } from './dto/create-post.dto';
import { CreateReportDto } from './dto/create-report.dto';
import { CreateThreadDto } from './dto/create-thread.dto';
import { ThreadsQueryDto } from './dto/threads-query.dto';
import { UpdatePostDto } from './dto/update-post.dto';
import { UpdateThreadDto } from './dto/update-thread.dto';
import { ForumsService } from './forums.service';

@ApiTags('Course forums')
@ApiBearerAuth()
@Controller()
export class ForumsController {
  constructor(private readonly forumsService: ForumsService) {}

  @Post('courses/:courseId/forum/threads')
  @UseInterceptors(FilesInterceptor('files', 10, DOCUMENT_UPLOAD_OPTIONS))
  createThread(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Body() dto: CreateThreadDto,
    @UploadedFiles() files: Express.Multer.File[],
    @Session() session: UserSession,
  ) {
    return this.forumsService.createThread(courseId, dto, session, files);
  }

  @Get('courses/:courseId/forum/threads')
  findThreads(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Query() query: ThreadsQueryDto,
    @Session() session: UserSession,
  ) {
    return this.forumsService.findThreadsForCourse(courseId, query, session);
  }

  @Get('forum/threads/:id')
  findThread(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.forumsService.findThread(id, session);
  }

  @Patch('forum/threads/:id')
  updateThread(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateThreadDto,
    @Session() session: UserSession,
  ) {
    return this.forumsService.updateThread(id, dto, session);
  }

  @Delete('forum/threads/:id')
  removeThread(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.forumsService.removeThread(id, session);
  }

  @Post('forum/threads/:id/vote')
  upvoteThread(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.forumsService.setVote('thread', id, true, session);
  }

  @Delete('forum/threads/:id/vote')
  removeThreadVote(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.forumsService.setVote('thread', id, false, session);
  }

  @Post('forum/threads/:id/report')
  reportThread(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CreateReportDto,
    @Session() session: UserSession,
  ) {
    return this.forumsService.report('thread', id, dto, session);
  }

  @Post('forum/threads/:id/posts')
  @UseInterceptors(FilesInterceptor('files', 10, DOCUMENT_UPLOAD_OPTIONS))
  createPost(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CreatePostDto,
    @UploadedFiles() files: Express.Multer.File[],
    @Session() session: UserSession,
  ) {
    return this.forumsService.createPost(id, dto, session, files);
  }

  @Patch('forum/posts/:id')
  updatePost(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdatePostDto,
    @Session() session: UserSession,
  ) {
    return this.forumsService.updatePost(id, dto, session);
  }

  @Delete('forum/posts/:id')
  removePost(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.forumsService.removePost(id, session);
  }

  @Post('forum/posts/:id/vote')
  upvotePost(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.forumsService.setVote('post', id, true, session);
  }

  @Delete('forum/posts/:id/vote')
  removePostVote(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.forumsService.setVote('post', id, false, session);
  }

  @Post('forum/posts/:id/report')
  reportPost(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CreateReportDto,
    @Session() session: UserSession,
  ) {
    return this.forumsService.report('post', id, dto, session);
  }
}
