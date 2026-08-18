export const FONT_SCALES = ['sm', 'md', 'lg', 'xl'] as const;
export const DENSITIES = ['compact', 'comfortable', 'spacious'] as const;
export const RADII = ['none', 'sm', 'md', 'lg', 'full'] as const;
export const CONTENT_WIDTHS = ['compact', 'default', 'wide', 'full'] as const;

export const ACCENTS = [
  'default',
  'teal',
  'blue',
  'violet',
  'rose',
  'amber',
  'emerald',
  'slate',
] as const;

export type FontScale = (typeof FONT_SCALES)[number];
export type Density = (typeof DENSITIES)[number];
export type Radius = (typeof RADII)[number];
export type ContentWidth = (typeof CONTENT_WIDTHS)[number];
export type Accent = (typeof ACCENTS)[number];

export const UI_PREFERENCE_DEFAULTS = {
  fontScale: 'md',
  density: 'comfortable',
  radius: 'md',
  accent: 'default',
  contentWidth: 'default',
  reducedMotion: false,
} satisfies {
  fontScale: FontScale;
  density: Density;
  radius: Radius;
  accent: Accent;
  contentWidth: ContentWidth;
  reducedMotion: boolean;
};
