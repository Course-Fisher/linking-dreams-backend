import { Module } from '@nestjs/common';
import { CertificatesController } from './certificates.controller';
import { CertificatesListener } from './certificates.listener';
import { CertificatesRenderService } from './certificates-render.service';
import { CertificatesService } from './certificates.service';

@Module({
  controllers: [CertificatesController],
  providers: [
    CertificatesService,
    CertificatesListener,
    CertificatesRenderService,
  ],
  exports: [CertificatesService],
})
export class CertificatesModule {}
