export type CsvValue = string | number | boolean | Date | null | undefined;

export function toCsv(
  rows: Record<string, CsvValue>[],
  columns: string[],
): string {
  const escape = (value: CsvValue) => {
    if (value === null || value === undefined) return '';
    let text = value instanceof Date ? value.toISOString() : String(value);
    if (
      typeof value === 'string' &&
      /^(?:[=@\t\r]|[+-](?![\d\s()-]*$))/.test(text)
    ) {
      text = `'${text}`;
    }
    return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  const lines = [columns.join(',')];
  for (const row of rows) {
    lines.push(columns.map((column) => escape(row[column])).join(','));
  }
  return lines.join('\n');
}

export const INSTRUCTOR_EXPORT_COLUMNS = [
  'occurredAt',
  'type',
  'direction',
  'courseTitle',
  'moduleTitle',
  'studentName',
  'grossAmount',
  'splitPercentage',
  'amount',
  'runningBalance',
  'isSettled',
  'note',
];

export const ADMIN_EXPORT_COLUMNS = [
  'occurredAt',
  'type',
  'direction',
  'instructorName',
  'courseTitle',
  'moduleTitle',
  'studentName',
  'grossAmount',
  'splitPercentage',
  'amount',
  'settlementId',
  'transactionId',
  'note',
];

export const ENROLLMENT_EXPORT_COLUMNS = [
  'name',
  'email',
  'phoneNumber',
  'whatsappNumber',
  'dateOfBirth',
  'currentAddress',
  'homeAddress',
  'occupation',
  'academic',
  'course',
  'crn',
  'status',
  'type',
  'totalPaid',
  'enrolledAt',
  'completedAt',
];
