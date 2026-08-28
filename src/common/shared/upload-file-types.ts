export const IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/heic',
  'image/heif',
  'image/tiff',
  'image/bmp',
] as const;

export const IMAGE_EXTENSIONS = [
  'jpg',
  'jpeg',
  'png',
  'webp',
  'gif',
  'heic',
  'heif',
  'tif',
  'tiff',
  'bmp',
] as const;

export const MAX_IMAGE_SIZE_BYTES = 10 * 1024 * 1024;

export const DOCUMENT_MIME_TYPES = [
  'application/pdf',
  ...IMAGE_MIME_TYPES,
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/csv',
  'application/csv',
  'text/comma-separated-values',
] as const;

export const DOCUMENT_EXTENSIONS = [
  'pdf',
  ...IMAGE_EXTENSIONS,
  'doc',
  'docx',
  'xls',
  'xlsx',
  'csv',
] as const;

export const MAX_DOCUMENT_SIZE_BYTES = 10 * 1024 * 1024;

function extensionOf(filename: string): string {
  const dot = filename.lastIndexOf('.');
  return dot === -1 ? '' : filename.slice(dot + 1).toLowerCase();
}

export function isAcceptedDocument(file: {
  mimetype?: string;
  originalname?: string;
}): boolean {
  const mime = (file.mimetype ?? '').toLowerCase();
  if ((DOCUMENT_MIME_TYPES as readonly string[]).includes(mime)) return true;
  if (mime.startsWith('image/')) return true;
  return (DOCUMENT_EXTENSIONS as readonly string[]).includes(
    extensionOf(file.originalname ?? ''),
  );
}

export function isAcceptedImage(file: {
  mimetype?: string;
  originalname?: string;
}): boolean {
  const mime = (file.mimetype ?? '').toLowerCase();
  if ((IMAGE_MIME_TYPES as readonly string[]).includes(mime)) return true;
  return (IMAGE_EXTENSIONS as readonly string[]).includes(
    extensionOf(file.originalname ?? ''),
  );
}
