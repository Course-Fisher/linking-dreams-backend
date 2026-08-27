import { BadRequestException, ForbiddenException } from '@nestjs/common';

export const PRICING_LOCKED_MESSAGE =
  'Pricing cannot be changed once the course is published. Unpublish the course first.';

const toNumber = (value: unknown): number => {
  if (value == null) return 0;
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
};

export interface CoursePricingFields {
  isFree?: boolean | null;
  price?: number | string | null;
  discountedPrice?: number | string | null;
  discountStartsAt?: Date | string | null;
  discountEndsAt?: Date | string | null;
}

export interface NormalizedCoursePricing {
  isFree: boolean;
  price: number;
  discountedPrice: number;
}

export function normalizeCoursePricing(
  effectiveIsFree: boolean,
  price: number | string | null | undefined,
  discountedPrice: number | string | null | undefined,
): NormalizedCoursePricing {
  if (effectiveIsFree) {
    return { isFree: true, price: 0, discountedPrice: 0 };
  }

  const finalPrice = price == null ? NaN : Number(price);
  if (!Number.isFinite(finalPrice) || finalPrice <= 0) {
    throw new BadRequestException(
      'A paid course must have a price greater than 0.',
    );
  }

  const finalDiscount = discountedPrice == null ? 0 : Number(discountedPrice);
  if (!Number.isFinite(finalDiscount) || finalDiscount < 0) {
    throw new BadRequestException('Discounted price must be 0 or more.');
  }
  if (finalDiscount > 0 && finalDiscount >= finalPrice) {
    throw new BadRequestException(
      'Discounted price must be less than the price.',
    );
  }

  return { isFree: false, price: finalPrice, discountedPrice: finalDiscount };
}

export function assertCoursePricingUnlocked(
  isPublished: boolean,
  existing: CoursePricingFields,
  patch: CoursePricingFields,
): void {
  if (!isPublished) return;

  const time = (value: Date | string | null | undefined): number | null => {
    if (value == null || value === '') return null;
    const date = value instanceof Date ? value : new Date(value);
    return Number.isNaN(date.getTime()) ? null : date.getTime();
  };

  const changed =
    (patch.isFree !== undefined &&
      patch.isFree !== null &&
      patch.isFree !== existing.isFree) ||
    (patch.price !== undefined &&
      toNumber(patch.price) !== toNumber(existing.price)) ||
    (patch.discountedPrice !== undefined &&
      toNumber(patch.discountedPrice) !== toNumber(existing.discountedPrice)) ||
    (patch.discountStartsAt !== undefined &&
      time(patch.discountStartsAt) !== time(existing.discountStartsAt)) ||
    (patch.discountEndsAt !== undefined &&
      time(patch.discountEndsAt) !== time(existing.discountEndsAt));

  if (changed) throw new ForbiddenException(PRICING_LOCKED_MESSAGE);
}

export function normalizeSectionPricing(
  courseIsFree: boolean,
  price: number | null | undefined,
): { isFree?: boolean; price: number | null } {
  if (courseIsFree) {
    if (price != null && Number(price) > 0) {
      throw new BadRequestException(
        'Sections of a free course cannot be priced.',
      );
    }
    return { isFree: true, price: null };
  }

  return { price: price == null ? null : Number(price) };
}

export function assertSectionPricingUnlocked(
  courseIsPublished: boolean,
  existingPrice: number | string | null | undefined,
  price: number | null | undefined,
): void {
  if (!courseIsPublished) return;
  if (price !== undefined && toNumber(price) !== toNumber(existingPrice)) {
    throw new ForbiddenException(PRICING_LOCKED_MESSAGE);
  }
}

export interface NormalizedDiscountWindow {
  discountStartsAt: Date | null;
  discountEndsAt: Date | null;
}

const toDate = (value: Date | string | null | undefined): Date | null => {
  if (value == null || value === '') return null;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new BadRequestException('Discount dates must be valid dates.');
  }
  return date;
};

export function normalizeDiscountWindow(
  discountedPrice: number,
  startsAt: Date | string | null | undefined,
  endsAt: Date | string | null | undefined,
): NormalizedDiscountWindow {
  const discountStartsAt = toDate(startsAt);
  const discountEndsAt = toDate(endsAt);

  if (discountedPrice <= 0) {
    if (discountStartsAt || discountEndsAt) {
      throw new BadRequestException(
        'Set a discounted price before scheduling a discount.',
      );
    }
    return { discountStartsAt: null, discountEndsAt: null };
  }

  if (
    discountStartsAt &&
    discountEndsAt &&
    discountEndsAt.getTime() <= discountStartsAt.getTime()
  ) {
    throw new BadRequestException('The discount must end after it starts.');
  }

  return { discountStartsAt, discountEndsAt };
}

export function isDiscountActive(
  startsAt: Date | string | null | undefined,
  endsAt: Date | string | null | undefined,
  now: Date = new Date(),
): boolean {
  const start = startsAt ? new Date(startsAt) : null;
  const end = endsAt ? new Date(endsAt) : null;
  if (start && start.getTime() > now.getTime()) return false;
  if (end && end.getTime() <= now.getTime()) return false;
  return true;
}
