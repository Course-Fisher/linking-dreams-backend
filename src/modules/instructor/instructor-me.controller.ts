import { Controller, Get } from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { ApiExcludeController } from '@nestjs/swagger';

import { InstructorMeService } from './instructor-me.service';

@ApiExcludeController()
@Controller('instructor')
export class InstructorMeController {
  constructor(private readonly instructorMeService: InstructorMeService) {}

  @Get('me')
  getMe(@Session() session: UserSession) {
    return this.instructorMeService.getMe(session.user.id);
  }
}
