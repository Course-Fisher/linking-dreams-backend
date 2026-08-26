export type CsvValue = string | number | boolean | Date | null | undefined;

export function toCsv(
  rows: Record<string, CsvValue>[],
  columns: string[],
): string {
  const escape = (value: CsvValue) => {
    if (value === null || value === undefined) return '';
    const text = value instanceof Date ? value.toISOString() : String(value);
    return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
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
