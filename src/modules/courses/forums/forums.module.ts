import { Module } from '@nestjs/common';

import { ForumModerationController } from './forum-moderation.controller';
import { ForumModerationService } from './forum-moderation.service';
import { ForumsController } from './forums.controller';
import { ForumsService } from './forums.service';

@Module({
  controllers: [ForumsController, ForumModerationController],
  providers: [ForumsService, ForumModerationService],
  exports: [ForumsService, ForumModerationService],
})
export class ForumsModule {}
