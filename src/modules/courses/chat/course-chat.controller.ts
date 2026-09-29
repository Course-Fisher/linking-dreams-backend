import {
  Body,
  Controller,
  Delete,
  Get,
  MessageEvent,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Sse,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { DOCUMENT_UPLOAD_OPTIONS } from '@utils/upload.util';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { Observable } from 'rxjs';

import { CourseChatService } from './course-chat.service';
import { MarkReadDto } from './dto/mark-read.dto';
import { MessagesQueryDto } from './dto/messages-query.dto';
import { SendMessageDto } from './dto/send-message.dto';
import { UpdateMessageDto } from './dto/update-message.dto';

@ApiTags('Course chat')
@ApiBearerAuth()
@Controller()
export class CourseChatController {
  constructor(private readonly courseChatService: CourseChatService) {}

  @Get('courses/:courseId/chat/messages')
  findMessages(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Query() query: MessagesQueryDto,
    @Session() session: UserSession,
  ) {
    return this.courseChatService.findMessages(courseId, query, session);
  }

  @Post('courses/:courseId/chat/messages')
  @UseInterceptors(FilesInterceptor('files', 10, DOCUMENT_UPLOAD_OPTIONS))
  sendMessage(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Body() dto: SendMessageDto,
    @UploadedFiles() files: Express.Multer.File[],
    @Session() session: UserSession,
  ) {
    return this.courseChatService.sendMessage(courseId, dto, session, files);
  }

  @Patch('courses/:courseId/chat/messages/:id')
  updateMessage(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateMessageDto,
    @Session() session: UserSession,
  ) {
    return this.courseChatService.updateMessage(courseId, id, dto, session);
  }

  @Delete('courses/:courseId/chat/messages/:id')
  removeMessage(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.courseChatService.removeMessage(courseId, id, session);
  }

  @SkipThrottle()
  @Sse('courses/:courseId/chat/stream')
  stream(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Session() session: UserSession,
  ): Promise<Observable<MessageEvent>> {
    return this.courseChatService.getSseStream(courseId, session);
  }

  @Post('courses/:courseId/chat/read')
  markRead(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Body() dto: MarkReadDto,
    @Session() session: UserSession,
  ) {
    return this.courseChatService.markRead(courseId, dto, session);
  }

  @Get('courses/:courseId/chat/unread')
  unreadForCourse(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Session() session: UserSession,
  ) {
    return this.courseChatService.getUnreadForCourse(courseId, session);
  }

  @Get('chat/unread')
  unreadAcrossCourses(@Session() session: UserSession) {
    return this.courseChatService.getUnreadAcrossCourses(session);
  }

  @Get('courses/:courseId/chat/members')
  findMembers(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Query() query: MessagesQueryDto,
    @Session() session: UserSession,
  ) {
    return this.courseChatService.findMembers(courseId, query, session);
  }
}
