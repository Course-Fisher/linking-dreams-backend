import { Text } from '@react-email/components';
import { EmailLayout } from './layout';

export function OtpEmail({
  preview,
  intro,
  otp,
}: {
  preview: string;
  intro: string;
  otp: string;
}) {
  return (
    <EmailLayout preview={preview}>
      <Text style={text}>{intro}</Text>
      <Text style={code}>{otp}</Text>
      <Text style={muted}>
        This code expires in 10 minutes. If you didn't request it, you can
        safely ignore this email.
      </Text>
    </EmailLayout>
  );
}

const text = { fontSize: '14px', color: '#27272a', lineHeight: '22px' };
const code = {
  fontSize: '28px',
  fontWeight: 700,
  letterSpacing: '6px',
  color: '#0f172a',
  margin: '16px 0',
};
const muted = { fontSize: '12px', color: '#71717a', marginTop: '20px' };
