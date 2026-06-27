import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { CertificatesService } from './certificates.service';

@Injectable()
export class CertificatesListener {
  private readonly logger = new Logger(CertificatesListener.name);

  constructor(private readonly certificatesService: CertificatesService) {}

  @OnEvent('course.completed')
  async handleCourseCompleted(payload: {
    studentId: string;
    courseId: number;
  }) {
    try {
      await this.certificatesService.issueForCompletion(
        payload.studentId,
        payload.courseId,
      );
    } catch (error) {
      this.logger.error(
        'Failed to issue certificate on course.completed',
        error,
      );
    }
  }
}
