import { Module } from '@nestjs/common';

import { CourseChatController } from './course-chat.controller';
import { CourseChatService } from './course-chat.service';

@Module({
  controllers: [CourseChatController],
  providers: [CourseChatService],
  exports: [CourseChatService],
})
export class CourseChatModule {}
