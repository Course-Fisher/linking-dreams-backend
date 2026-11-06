import { Injectable } from '@nestjs/common';
import { EmailService } from './email.service';
import { RefundEmail } from './templates/refund-email';

@Injectable()
export class RefundEmailService {
  constructor(private readonly email: EmailService) {}

  sendRequested(
    to: string,
    opts: { studentName: string; courseTitle: string; amount: string },
  ) {
    return this.email.send(
      to,
      `Refund request received, ${opts.courseTitle}`,
      <RefundEmail {...opts} status="requested" />,
    );
  }

  sendDecision(
    to: string,
    opts: {
      studentName: string;
      courseTitle: string;
      amount: string;
      status: 'approved' | 'rejected';
      remarks?: string | null;
    },
  ) {
    return this.email.send(
      to,
      opts.status === 'approved'
        ? `Refund approved, ${opts.courseTitle}`
        : `Refund request not approved, ${opts.courseTitle}`,
      <RefundEmail {...opts} />,
    );
  }
}
