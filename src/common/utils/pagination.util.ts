import { CursorPage } from '../dto/cursor-page.dto';

export function cursorPage<T>(
  data: T[],
  limit: number,
  cursorKey: keyof T = 'id' as keyof T,
): CursorPage<T> {
  const hasMore = data.length > limit;
  const page = hasMore ? data.slice(0, -1) : data;

  let nextCursor: string | null = null;
  if (hasMore && page.length > 0) {
    const cursorValue = page[page.length - 1][cursorKey];
    nextCursor =
      cursorValue instanceof Date
        ? cursorValue.toISOString()
        : cursorValue != null
          ? String(cursorValue)
          : null;
  }

  return { data: page, nextCursor, hasMore };
}
