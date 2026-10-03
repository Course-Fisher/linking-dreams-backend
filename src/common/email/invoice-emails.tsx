import { Injectable } from '@nestjs/common';
import { EmailService } from './email.service';
import { InvoiceEmail } from './templates/invoice-email';

@Injectable()
export class InvoiceEmailService {
  constructor(private readonly email: EmailService) {}

  sendInvoice(
    to: string,
    opts: {
      studentName: string;
      courseTitle: string;
      invoiceNumber: string;
      amount: string;
    },
    pdf: Buffer,
  ) {
    return this.email.send(
      to,
      `Invoice ${opts.invoiceNumber}, ${opts.courseTitle}`,
      <InvoiceEmail {...opts} />,
      [{ filename: `${opts.invoiceNumber}.pdf`, content: pdf }],
    );
  }
}
