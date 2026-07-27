import { Injectable, Logger } from '@nestjs/common';
import { Document, ImageRun, PageOrientation, Packer, Paragraph } from 'docx';
import PDFDocument from 'pdfkit';
import sharp from 'sharp';

export type CertificateFormat = 'pdf' | 'png' | 'svg' | 'docx';

export interface CertificateTemplateData {
  title: string;
  body: string;
  signatureName?: string | null;
  signatureTitle?: string | null;
  signatureImageUrl?: string | null;
  logoImageUrl?: string | null;
  accentColor: string;
}

export interface CertificateRenderData {
  studentName: string;
  courseTitle: string;
  issuedAt: Date;
  uid: string;
  verifyUrl: string;
  template: CertificateTemplateData;
}

const WIDTH = 2000;
const HEIGHT = 1414;

@Injectable()
export class CertificatesRenderService {
  private readonly logger = new Logger(CertificatesRenderService.name);

  static readonly FORMATS: Record<
    CertificateFormat,
    { contentType: string; ext: string }
  > = {
    pdf: { contentType: 'application/pdf', ext: 'pdf' },
    png: { contentType: 'image/png', ext: 'png' },
    svg: { contentType: 'image/svg+xml', ext: 'svg' },
    docx: {
      contentType:
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      ext: 'docx',
    },
  };

  async render(
    data: CertificateRenderData,
    format: CertificateFormat,
  ): Promise<Buffer> {
    const svg = await this.buildSvg(data);
    if (format === 'svg') return Buffer.from(svg, 'utf8');

    const png = await sharp(Buffer.from(svg)).png().toBuffer();
    if (format === 'png') return png;
    if (format === 'pdf') return this.pngToPdf(png);
    return this.pngToDocx(png);
  }

  private async buildSvg(data: CertificateRenderData): Promise<string> {
    const { template } = data;
    const accent = sanitizeColor(template.accentColor);
    const issuedDate = data.issuedAt.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });

    const body = substitutePlaceholders(template.body, {
      studentName: data.studentName,
      courseName: data.courseTitle,
      date: issuedDate,
      uid: data.uid,
    });

    const [logo, signature] = await Promise.all([
      this.imageToDataUri(template.logoImageUrl),
      this.imageToDataUri(template.signatureImageUrl),
    ]);

    const bodyLines = wrapText(body, 64)
      .slice(0, 4)
      .map(
        (line, i) =>
          `<tspan x="${WIDTH / 2}" dy="${i === 0 ? 0 : 58}">${escapeXml(line)}</tspan>`,
      )
      .join('');

    const logoBlock = logo
      ? `<image href="${logo}" x="${WIDTH / 2 - 90}" y="150" width="180" height="180" preserveAspectRatio="xMidYMid meet" />`
      : '';

    const signatureImage = signature
      ? `<image href="${signature}" x="${WIDTH / 2 - 150}" y="1050" width="300" height="110" preserveAspectRatio="xMidYMid meet" />`
      : '';

    const signatureName = template.signatureName
      ? `<text x="${WIDTH / 2}" y="1200" text-anchor="middle" font-family="serif" font-size="34" fill="#1f2937">${escapeXml(template.signatureName)}</text>`
      : '';
    const signatureTitle = template.signatureTitle
      ? `<text x="${WIDTH / 2}" y="1240" text-anchor="middle" font-family="sans-serif" font-size="24" fill="#6b7280">${escapeXml(template.signatureTitle)}</text>`
      : '';
    const signatureRule =
      template.signatureName || template.signatureImageUrl
        ? `<line x1="${WIDTH / 2 - 200}" y1="1170" x2="${WIDTH / 2 + 200}" y2="1170" stroke="#9ca3af" stroke-width="2" />`
        : '';

    return `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}">
  <rect width="${WIDTH}" height="${HEIGHT}" fill="#ffffff" />
  <rect x="40" y="40" width="${WIDTH - 80}" height="${HEIGHT - 80}" fill="none" stroke="${accent}" stroke-width="16" />
  <rect x="72" y="72" width="${WIDTH - 144}" height="${HEIGHT - 144}" fill="none" stroke="${accent}" stroke-width="3" opacity="0.5" />
  ${logoBlock}
  <text x="${WIDTH / 2}" y="420" text-anchor="middle" font-family="serif" font-size="76" font-weight="bold" fill="${accent}" letter-spacing="2">${escapeXml(template.title)}</text>
  <text x="${WIDTH / 2}" y="510" text-anchor="middle" font-family="sans-serif" font-size="30" fill="#6b7280" letter-spacing="6">THIS CERTIFICATE IS PROUDLY PRESENTED TO</text>
  <text x="${WIDTH / 2}" y="640" text-anchor="middle" font-family="serif" font-size="88" font-style="italic" fill="#111827">${escapeXml(data.studentName)}</text>
  <line x1="${WIDTH / 2 - 320}" y1="680" x2="${WIDTH / 2 + 320}" y2="680" stroke="${accent}" stroke-width="2" />
  <text x="${WIDTH / 2}" y="770" text-anchor="middle" font-family="sans-serif" font-size="40" fill="#374151">${bodyLines}</text>
  <text x="${WIDTH / 2}" y="980" text-anchor="middle" font-family="sans-serif" font-size="28" fill="#6b7280">Issued on ${escapeXml(issuedDate)}</text>
  ${signatureImage}
  ${signatureRule}
  ${signatureName}
  ${signatureTitle}
  <text x="${WIDTH / 2}" y="${HEIGHT - 90}" text-anchor="middle" font-family="monospace" font-size="22" fill="#9ca3af">Certificate ID: ${escapeXml(data.uid)}</text>
  <text x="${WIDTH / 2}" y="${HEIGHT - 58}" text-anchor="middle" font-family="sans-serif" font-size="20" fill="#9ca3af">Verify at ${escapeXml(data.verifyUrl)}</text>
</svg>`;
  }

  private pngToPdf(png: Buffer): Promise<Buffer> {
    return new Promise((resolve, reject) => {
      const doc = new PDFDocument({
        size: 'A4',
        layout: 'landscape',
        margin: 0,
      });
      const chunks: Buffer[] = [];
      doc.on('data', (chunk: Buffer) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);
      doc.image(png, 0, 0, { width: 841.89, height: 595.28 });
      doc.end();
    });
  }

  private async pngToDocx(png: Buffer): Promise<Buffer> {
    const doc = new Document({
      sections: [
        {
          properties: {
            page: {
              size: { orientation: PageOrientation.LANDSCAPE },
              margin: { top: 0, right: 0, bottom: 0, left: 0 },
            },
          },
          children: [
            new Paragraph({
              children: [
                new ImageRun({
                  type: 'png',
                  data: png,
                  transformation: { width: 940, height: 665 },
                }),
              ],
            }),
          ],
        },
      ],
    });
    return Packer.toBuffer(doc);
  }

  private async imageToDataUri(url?: string | null): Promise<string | null> {
    if (!url) return null;
    try {
      const response = await fetch(url);
      if (!response.ok) return null;
      const contentType = response.headers.get('content-type') ?? 'image/png';
      const buffer = Buffer.from(await response.arrayBuffer());
      return `data:${contentType};base64,${buffer.toString('base64')}`;
    } catch (error) {
      this.logger.warn(`Failed to inline certificate image ${url}`, error);
      return null;
    }
  }
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function sanitizeColor(value: string): string {
  return /^#[0-9a-fA-F]{3,8}$/.test(value) ? value : '#4f46e5';
}

function substitutePlaceholders(
  template: string,
  values: Record<string, string>,
): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) =>
    key in values ? values[key] : match,
  );
}

function wrapText(text: string, maxChars: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length > maxChars && current) {
      lines.push(current);
      current = word;
    } else {
      current = candidate;
    }
  }
  if (current) lines.push(current);
  return lines;
}
