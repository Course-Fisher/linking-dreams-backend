import { ArrayMaxSize, ArrayNotEmpty, IsArray, IsIn } from 'class-validator';
import { NOTIFICATION_TYPES } from '../notification-categories';
import type { NotificationType } from '../notification-categories';

export class ReadByTypeDto {
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(100)
  @IsIn(NOTIFICATION_TYPES, { each: true })
  types!: NotificationType[];
}
