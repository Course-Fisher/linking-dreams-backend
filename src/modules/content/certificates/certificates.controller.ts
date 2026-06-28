import { Controller, Get, Param, ParseIntPipe } from '@nestjs/common';
import {
  AllowAnonymous,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';

import { CertificatesService } from './certificates.service';

@Controller('certificates')
export class CertificatesController {
  constructor(private readonly certificatesService: CertificatesService) {}

  @Get()
  findMine(@Session() session: UserSession) {
    return this.certificatesService.findMine(session);
  }

  @Get('all')
  findAll(@Session() session: UserSession) {
    return this.certificatesService.findAll(session);
  }

  @Get('course/:courseId')
  findForCourse(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Session() session: UserSession,
  ) {
    return this.certificatesService.findForCourse(courseId, session);
  }

  @AllowAnonymous()
  @Get('verify/:uid')
  verify(@Param('uid') uid: string) {
    return this.certificatesService.verify(uid);
  }
}
