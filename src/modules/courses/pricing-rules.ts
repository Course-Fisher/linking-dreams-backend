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

  const changed =
    (patch.isFree !== undefined &&
      patch.isFree !== null &&
      patch.isFree !== existing.isFree) ||
    (patch.price !== undefined &&
      toNumber(patch.price) !== toNumber(existing.price)) ||
    (patch.discountedPrice !== undefined &&
      toNumber(patch.discountedPrice) !== toNumber(existing.discountedPrice));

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
