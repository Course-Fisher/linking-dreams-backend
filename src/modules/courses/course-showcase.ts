import { sql, type SQL } from 'drizzle-orm';

import { schema } from '@db/schema';

export const BEST_SELLER_MIN_SALES = 5;
export const HOT_NEW_BRAND_NEW_DAYS = 14;
export const HOT_NEW_MAX_AGE_DAYS = 45;
export const HOT_NEW_MIN_RECENT_SALES = 1;

export type CourseLabel = 'best_seller' | 'hot_new' | 'value_for_money';

const toNumber = (value: unknown): number => {
  if (value == null) return 0;
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
};

export function seatsTakenSql(): SQL<number> {
  return sql<number>`(SELECT COUNT(*) FROM ${schema.enrollments} WHERE ${schema.enrollments.courseId} = ${schema.courses.id} AND ${schema.enrollments.status} IN ('active', 'completed'))`;
}

export const ACTIVE_ENROLLMENT_STATUSES = ['active', 'completed'] as const;

export function publicVisibilityCondition(): SQL {
  return sql`(${schema.courses.isPublished} = true AND ${schema.courses.isHiddenFromApp} = false AND (${schema.courses.totalSeats} IS NULL OR ${seatsTakenSql()} < ${schema.courses.totalSeats}))`;
}

export function resolvePublicPrice(course: {
  isFree: boolean;
  price: string | null;
  discountedPrice: string | null;
  discountStartsAt?: Date | null;
  discountEndsAt?: Date | null;
}) {
  if (course.isFree) {
    return {
      effectivePrice: 0,
      originalPrice: 0,
      discountedPrice: null,
      hasDiscount: false,
    };
  }
  const price = toNumber(course.price);
  const discounted = toNumber(course.discountedPrice);
  const now = Date.now();
  const started =
    !course.discountStartsAt || course.discountStartsAt.getTime() <= now;
  const notEnded =
    !course.discountEndsAt || course.discountEndsAt.getTime() >= now;
  const hasDiscount =
    discounted > 0 && discounted < price && started && notEnded;
  return {
    effectivePrice: hasDiscount ? discounted : price,
    originalPrice: price,
    discountedPrice: hasDiscount ? discounted : null,
    hasDiscount,
  };
}

export function publicPriceFields(
  course: Parameters<typeof resolvePublicPrice>[0],
) {
  const pricing = resolvePublicPrice(course);
  return {
    effectivePrice: pricing.effectivePrice,
    originalPrice: pricing.originalPrice,
    hasDiscount: pricing.hasDiscount,
  };
}

export function promotionalVideoKind(
  url: string | null | undefined,
): 'youtube' | 'vimeo' | 'file' | null {
  if (!url?.trim()) return null;
  if (/(^|\/\/|\.)(youtube\.com|youtu\.be)\//i.test(url)) return 'youtube';
  if (/(^|\/\/|\.)vimeo\.com\//i.test(url)) return 'vimeo';
  return 'file';
}

export function computeLabels(input: {
  labelOverride: 'best_seller' | 'hot_new' | 'value_for_money' | 'none' | null;
  isValueForMoney: boolean;
  createdAt: Date;
  paidSales: number;
  recentPaidSales: number;
}): CourseLabel[] {
  if (input.labelOverride === 'none') return [];
  if (input.labelOverride) return [input.labelOverride];

  const labels: CourseLabel[] = [];
  if (input.paidSales >= BEST_SELLER_MIN_SALES) labels.push('best_seller');
  const ageDays = (Date.now() - input.createdAt.getTime()) / 86_400_000;
  if (
    ageDays <= HOT_NEW_BRAND_NEW_DAYS ||
    (ageDays <= HOT_NEW_MAX_AGE_DAYS &&
      input.recentPaidSales >= HOT_NEW_MIN_RECENT_SALES)
  )
    labels.push('hot_new');
  if (input.isValueForMoney) labels.push('value_for_money');
  return labels;
}
