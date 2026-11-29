export const AD_TYPES = ['banner', 'popup', 'inline', 'announcement'] as const;
export const AD_PLACEMENTS = ['top', 'bottom', 'center', 'course'] as const;
export const AD_SCREENS = [
  'home',
  'course-detail',
  'checkout',
  'dashboard',
  'search',
] as const;
export const AD_FREQUENCIES = ['every_open', 'once_per_day', 'once'] as const;

export type AdFrequency = (typeof AD_FREQUENCIES)[number];
