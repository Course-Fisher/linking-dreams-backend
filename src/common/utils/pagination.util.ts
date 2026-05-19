import { Page } from '../dto/cursor-page.dto';

export function paginate<T>(data: T[], limit: number, page: number): Page<T> {
  const hasMore = data.length > limit;
  const items = hasMore ? data.slice(0, limit) : data;
  return { data: items, page, limit, hasMore };
}
