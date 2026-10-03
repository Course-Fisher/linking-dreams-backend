import { Text } from '@react-email/components';
import { EmailLayout } from './layout';

export function InvoiceEmail({
  studentName,
  courseTitle,
  invoiceNumber,
  amount,
}: {
  studentName: string;
  courseTitle: string;
  invoiceNumber: string;
  amount: string;
}) {
  return (
    <EmailLayout preview={`Invoice ${invoiceNumber} for ${courseTitle}`}>
      <Text style={text}>Hi {studentName},</Text>
      <Text style={text}>
        Your payment of NPR {amount} for &ldquo;{courseTitle}&rdquo; was
        confirmed. Your invoice {invoiceNumber} is attached as a PDF.
      </Text>
    </EmailLayout>
  );
}

const text = { fontSize: '14px', color: '#27272a', lineHeight: '22px' };
