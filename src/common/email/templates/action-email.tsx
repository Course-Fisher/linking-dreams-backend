import { Button, Text } from '@react-email/components';
import { EmailLayout } from './layout';

export function ActionEmail({
  preview,
  intro,
  buttonLabel,
  url,
  note,
}: {
  preview: string;
  intro: string;
  buttonLabel: string;
  url: string;
  note?: string;
}) {
  return (
    <EmailLayout preview={preview}>
      <Text style={text}>{intro}</Text>
      <Button href={url} style={button}>
        {buttonLabel}
      </Button>
      {note && <Text style={muted}>{note}</Text>}
    </EmailLayout>
  );
}

const text = { fontSize: '14px', color: '#27272a', lineHeight: '22px' };
const muted = { fontSize: '12px', color: '#71717a', marginTop: '20px' };
const button = {
  backgroundColor: '#0f172a',
  color: '#ffffff',
  borderRadius: '8px',
  padding: '12px 20px',
  fontSize: '14px',
  fontWeight: 600,
  textDecoration: 'none',
  display: 'inline-block',
  marginTop: '8px',
};
