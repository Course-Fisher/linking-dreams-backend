import { Module } from '@nestjs/common';
import { CertificatesController } from './certificates.controller';
import { CertificatesListener } from './certificates.listener';
import { CertificatesService } from './certificates.service';

@Module({
  controllers: [CertificatesController],
  providers: [CertificatesService, CertificatesListener],
  exports: [CertificatesService],
})
export class CertificatesModule {}
