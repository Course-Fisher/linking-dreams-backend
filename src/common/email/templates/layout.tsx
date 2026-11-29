import {
  Body,
  Container,
  Head,
  Html,
  Img,
  Preview,
  Section,
  Text,
} from '@react-email/components';
import type { ReactNode } from 'react';

import { EMAIL_BRAND_NAME, EMAIL_LOGO_URL } from '@config/email';

export function EmailLayout({
  preview,
  children,
}: {
  preview: string;
  children: ReactNode;
}) {
  return (
    <Html>
      <Head />
      <Preview>{preview}</Preview>
      <Body style={body}>
        <Container style={container}>
          <Section style={header}>
            {EMAIL_LOGO_URL ? (
              <Img
                src={EMAIL_LOGO_URL}
                alt={EMAIL_BRAND_NAME}
                width="40"
                height="40"
                style={logo}
              />
            ) : null}
            <Text style={brand}>{EMAIL_BRAND_NAME}</Text>
          </Section>
          {children}
        </Container>
      </Body>
    </Html>
  );
}

const body = {
  backgroundColor: '#f4f4f5',
  fontFamily: 'Helvetica, Arial, sans-serif',
};

const container = {
  backgroundColor: '#ffffff',
  margin: '40px auto',
  padding: '32px',
  borderRadius: '12px',
  maxWidth: '480px',
};

const header = {
  margin: '0 0 24px',
};

const logo = {
  display: 'inline-block',
  verticalAlign: 'middle',
  borderRadius: '10px',
  marginRight: '10px',
};

const brand = {
  display: 'inline-block',
  verticalAlign: 'middle',
  fontSize: '18px',
  fontWeight: 700,
  color: '#0f172a',
  margin: 0,
};
