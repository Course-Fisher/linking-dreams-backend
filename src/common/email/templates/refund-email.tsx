import { Text } from '@react-email/components';
import { EmailLayout } from './layout';

export function RefundEmail({
  studentName,
  courseTitle,
  amount,
  status,
  remarks,
}: {
  studentName: string;
  courseTitle: string;
  amount: string;
  status: 'approved' | 'rejected';
  remarks?: string | null;
}) {
  const approved = status === 'approved';
  return (
    <EmailLayout
      preview={
        approved
          ? `Your refund for ${courseTitle} was approved`
          : `Your refund request for ${courseTitle} was not approved`
      }
    >
      <Text style={text}>Hi {studentName},</Text>
      {approved ? (
        <Text style={text}>
          Your refund of NPR {amount} for &ldquo;{courseTitle}&rdquo; has been
          approved. Your access to the paid classes of this course has ended.
          You can enrol again at any time.
        </Text>
      ) : (
        <Text style={text}>
          Your refund request of NPR {amount} for &ldquo;{courseTitle}&rdquo;
          was not approved. Your access to the course is unchanged.
        </Text>
      )}
      {remarks && <Text style={text}>Remarks: {remarks}</Text>}
    </EmailLayout>
  );
}

const text = { fontSize: '14px', color: '#27272a', lineHeight: '22px' };
