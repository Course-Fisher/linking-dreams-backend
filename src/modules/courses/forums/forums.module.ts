import { Module } from '@nestjs/common';

import { AdminForumModerationController } from './admin-forum-moderation.controller';
import { InstructorForumModerationController } from './instructor-forum-moderation.controller';
import { ForumModerationService } from './forum-moderation.service';
import { ForumsController } from './forums.controller';
import { ForumsService } from './forums.service';

@Module({
  controllers: [
    ForumsController,
    AdminForumModerationController,
    InstructorForumModerationController,
  ],
  providers: [ForumsService, ForumModerationService],
  exports: [ForumsService, ForumModerationService],
})
export class ForumsModule {}
