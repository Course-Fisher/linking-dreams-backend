import { Controller, Get, Param } from '@nestjs/common';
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

  @AllowAnonymous()
  @Get('verify/:uid')
  verify(@Param('uid') uid: string) {
    return this.certificatesService.verify(uid);
  }
}
