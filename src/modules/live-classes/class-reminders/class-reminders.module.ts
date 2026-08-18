import { Module } from '@nestjs/common';
import { ClassRemindersService } from './class-reminders.service';

@Module({
  providers: [ClassRemindersService],
})
export class ClassRemindersModule {}
