import { randomUUID } from 'node:crypto';

import 'dotenv/config';
import '../../src/config/timezone';
import { and, eq, inArray } from 'drizzle-orm';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';

import { schema } from '../../src/common/database/schema';
import type { DocumentFile } from '../../src/common/database/schema/learning-content';
import { buildCredentialAccount } from './seed-helpers';

type Database = NodePgDatabase<typeof schema>;
type DocumentOwnerType =
  (typeof schema.documentOwnerTypeEnum.enumValues)[number];
type ModuleType = (typeof schema.moduleTypeEnum.enumValues)[number];
type ModuleStatus = (typeof schema.moduleStatusEnum.enumValues)[number];
type OfferData = NonNullable<
  (typeof schema.courseModules.$inferSelect)['offerData']
>;

const INSTRUCTOR_ID =
  process.env.SEED_INSTRUCTOR_ID ?? 'jR4JL9s0r6pOC601ZEauQnsuTD85anJd';

const CATEGORY_SLUG = 'graphic-design';
const COURSE_SLUG = 'graphic-design-masterclass-live-cohort';
const STUDENT_PASSWORD = 'Student@123';

const CLASS_START_HOUR = '20:00:00';
const CLASS_END_HOUR = '21:30:00';
const CLASS_MINUTES = 90;

const COURSE_PRICE = '24000.00';
const COURSE_DISCOUNTED_PRICE = '18000.00';
const EFFECTIVE_PRICE = 18000;

const DAY_MS = 24 * 60 * 60 * 1000;

const unsplashCard = (photoId: string) =>
  `https://images.unsplash.com/photo-${photoId}?auto=format&fit=crop&crop=entropy&w=1200&h=675&q=80`;
const unsplashPhoto = (photoId: string) =>
  `https://images.unsplash.com/photo-${photoId}?auto=format&fit=max&w=1600&q=80`;
const youtube = (id: string) => `https://www.youtube.com/watch?v=${id}`;
const avatar = (seed: string) =>
  `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(seed)}`;

function startOfToday(): Date {
  const day = new Date();
  day.setHours(0, 0, 0, 0);
  return day;
}

function atHour(date: Date, hour: string): Date {
  const [h = 0, m = 0, s = 0] = hour.split(':').map(Number);
  const next = new Date(date);
  next.setHours(h, m, s, 0);
  return next;
}

function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * DAY_MS);
}

function classWindow(dayOffset: number): { start: Date; end: Date } {
  const start = atHour(addDays(startOfToday(), dayOffset), CLASS_START_HOUR);
  return { start, end: new Date(start.getTime() + CLASS_MINUTES * 60 * 1000) };
}

function minutesFromNow(minutes: number): Date {
  return new Date(Date.now() + minutes * 60 * 1000);
}

interface ModuleSeed {
  key: string;
  title: string;
  description?: string;
  type: ModuleType;
  dayOffset?: number;
  liveStartedAt?: Date;
  liveEndedAt?: Date;
  isPublished?: boolean;
  forcedStatus?: ModuleStatus;
  cancellationReason?: string;
  videoId?: string;
  offerData?: OfferData;
  note?: { title: string; content: string };
  resources?: {
    type: 'pdf' | 'link' | 'image' | 'video' | 'text';
    title: string;
    url?: string;
    description?: string;
    asDocument?: boolean;
  }[];
  assignment?: { title: string; description: string; maxScore: number };
  announcement?: { title: string; content: string; url?: string };
}

const OFFER_PICK_TRACK: OfferData = {
  layout: 'choices',
  image: unsplashCard('1561070791-2526d30994b5'),
  choices: [
    {
      id: 'brand',
      label: 'Brand & Identity elective',
      description:
        'Four extra Saturday sessions on logo systems, brand guidelines and client hand-off. 10% off with the code applied at checkout.',
    },
    {
      id: 'motion',
      label: 'Motion & Social elective',
      description:
        'Four extra Saturday sessions on After Effects basics, reels and social kits. 10% off with the code applied at checkout.',
    },
    {
      id: 'undecided',
      label: 'Decide later',
      description:
        'Stay on the core track for now, you can pick an elective any time before Class 10.',
    },
  ],
};

const OFFER_ADVANCED_COHORT: OfferData = {
  layout: 'cta',
  image: unsplashCard('1732032506091-6fd57cc3113e'),
  ctaUrl: 'https://linkingdreams.com.np/courses/advanced-motion-design',
};

const OFFER_CERTIFICATE_INFO: OfferData = {
  layout: 'info',
};

const SLOT_PAYMENT: OfferData = {
  layout: 'cta',
  ctaUrl: 'https://linkingdreams.com.np/pay/graphic-design/instalment-2',
};

const SLOT_NOTIFICATION: OfferData = {
  layout: 'info',
  image: unsplashCard('1695373690315-6cd4c33a545d'),
};

const SLOT_AD: OfferData = {
  layout: 'cta',
  image: unsplashCard('1522202176988-66273c2fd55f'),
  ctaUrl: 'https://linkingdreams.com.np/refer',
};

const MODULES: ModuleSeed[] = [
  {
    key: 'class-01',
    title: 'Class 01, Design Foundations & Reading a Brief',
    description:
      '<p>What design actually solves, how to read a client brief without guessing, and the five principles every later class leans on: contrast, repetition, alignment, proximity and balance.</p>',
    type: 'regular',
    dayOffset: -42,
    videoId: 'YqQx75OPRa0',
    note: {
      title: 'Class 01 notes, principles cheat sheet',
      content:
        '<p>One page per principle with a good and a bad example. Print it and keep it next to your monitor for the first month.</p>',
    },
    resources: [
      {
        type: 'pdf',
        title: 'Design principles cheat sheet (PDF)',
        url: 'https://www.tutorialspoint.com/graphic_design/graphic_design_tutorial.pdf',
        asDocument: true,
      },
      {
        type: 'link',
        title: 'Adobe, What is graphic design?',
        url: 'https://www.adobe.com/creativecloud/design/discover/graphic-design.html',
      },
    ],
    assignment: {
      title: 'Rewrite a bad brief',
      description:
        '<p>Take the sample brief shared in class and rewrite it so a designer could start work without asking a single clarifying question. One page maximum.</p>',
      maxScore: 20,
    },
    announcement: {
      title: 'Welcome to the cohort',
      content:
        '<p>Classes run 8:00-9:30 PM. Recordings go up within 12 hours. Bring a notebook, the first three classes are mostly analogue.</p>',
    },
  },
  {
    key: 'class-02',
    title: 'Class 02, Typography That Works',
    description:
      '<p>Type anatomy, pairing without a mood board, measure and leading, and why Devanagari and Latin rarely share a baseline comfortably.</p>',
    type: 'regular',
    dayOffset: -39,
    videoId: 'sByzHoiYFX0',
    note: {
      title: 'Class 02 notes, pairing rules that hold up',
      content:
        '<p>Three safe pairings, one contrast rule, and the Devanagari fonts that actually ship with a usable weight range.</p>',
    },
    resources: [
      {
        type: 'link',
        title: 'Google Fonts, Devanagari',
        url: 'https://fonts.google.com/?subset=devanagari',
      },
      {
        type: 'image',
        title: 'Letterpress type specimen, anatomy poster',
        url: unsplashPhoto('1533226458520-6f71cffeaa6a'),
        asDocument: true,
      },
    ],
    assignment: {
      title: 'Bilingual poster, Nepali and English',
      description:
        '<p>Set the same event poster twice, once Devanagari-first and once Latin-first. Hand in both with a short note on what you changed and why.</p>',
      maxScore: 25,
    },
    announcement: {
      title: 'Install these fonts before class',
      content:
        '<p>Mukta, Noto Sans Devanagari and Inter. Links are in the resources tab.</p>',
    },
  },
  {
    key: 'slot-holiday',
    title: 'Dashain & Tihar break, revised schedule',
    type: 'notification',
    offerData: SLOT_NOTIFICATION,
    description:
      '<p>No classes during the festival fortnight. Class 03 resumes the Sunday after Bhai Tika, and the two missed sessions are added to the end of the cohort rather than compressed into the remaining weeks.</p>',
  },
  {
    key: 'class-03',
    title: 'Class 03, Colour Theory in Practice',
    description:
      '<p>Building a palette from a single brand colour, checking contrast against WCAG, and the difference between what looks right on screen and what survives offset printing.</p>',
    type: 'regular',
    dayOffset: -35,
    videoId: '_2LLXnUdUIc',
    note: {
      title: 'Class 03 notes, palette recipes',
      content:
        '<p>Monochrome, analogous and complementary recipes, plus the two contrast ratios you must hit before anything ships.</p>',
    },
    resources: [
      {
        type: 'link',
        title: 'WebAIM contrast checker',
        url: 'https://webaim.org/resources/contrastchecker/',
      },
      {
        type: 'text',
        title: 'Palette hand-off checklist',
        description:
          'HEX for web, CMYK for print, one neutral ramp of five steps, and a documented failure case for every accent.',
      },
    ],
    assignment: {
      title: 'Palette from one colour',
      description:
        '<p>Pick any Nepali brand you like, take one colour from it, and build a full palette around it. Include contrast checks for text on every surface.</p>',
      maxScore: 20,
    },
    announcement: {
      title: 'Recording is up',
      content:
        '<p>The colour-blindness simulation section starts at 42:10 if you want to jump straight to it.</p>',
    },
  },
  {
    key: 'class-04',
    title: 'Class 04, Grids, Layout & Visual Hierarchy',
    description:
      '<p>Column and baseline grids, optical alignment against mathematical alignment, and laying out a two-page spread that still works when the copy grows 30%.</p>',
    type: 'regular',
    dayOffset: -32,
    videoId: 'gBOTqMY_760',
    note: {
      title: 'Class 04 notes, grid starting points',
      content:
        '<p>12-column for web, 6-column for A4 print, 4-column for mobile. Gutters and margins for each, and when to break out of them.</p>',
    },
    resources: [
      {
        type: 'link',
        title: 'Material Design, Layout grid',
        url: 'https://m3.material.io/foundations/layout/understanding-layout/overview',
      },
    ],
    assignment: {
      title: 'Two-page editorial spread',
      description:
        '<p>Lay out a two-page magazine spread on a 6-column grid. Submit a version with the grid visible and one without.</p>',
      maxScore: 30,
    },
    announcement: {
      title: 'Bring your Class 02 poster',
      content:
        '<p>We are re-laying it on a real grid in class. Have the source file open, not an export.</p>',
    },
  },
  {
    key: 'slot-elective',
    title: 'Pick your elective track',
    type: 'offer',
    offerData: OFFER_PICK_TRACK,
    description:
      '<p>From Class 07 the cohort splits for four optional Saturday sessions. Choose the track you want and your discount code is applied automatically at checkout.</p>',
  },
  {
    key: 'class-05',
    title: 'Class 05, Illustrator: The Pen Tool',
    description:
      '<p>Bezier curves without fighting them: anchor placement, handle discipline, tracing a logotype, and the keyboard shortcuts that make the tool bearable.</p>',
    type: 'regular',
    dayOffset: -28,
    videoId: 'j4wxsF8Kbn8',
    note: {
      title: 'Class 05 notes, pen tool drills',
      content:
        '<p>Five shapes to trace, in order of difficulty. Do them daily for a week and the tool stops being the bottleneck.</p>',
    },
    resources: [
      {
        type: 'link',
        title: 'Adobe, Draw with the Pen tool',
        url: 'https://helpx.adobe.com/illustrator/using/drawing-pen-curvature-or-pencil.html',
      },
      {
        type: 'pdf',
        title: 'Pen tool practice sheet (PDF)',
        url: 'https://www.tutorialspoint.com/adobe_illustrator/adobe_illustrator_tutorial.pdf',
        asDocument: true,
      },
    ],
    assignment: {
      title: 'Trace three logotypes',
      description:
        '<p>Trace three existing logotypes as clean vectors. Anchor count matters, fewer, better-placed points score higher than a perfect but bloated trace.</p>',
      maxScore: 30,
    },
    announcement: {
      title: 'Illustrator version',
      content:
        '<p>Anything from CC 2021 onward is fine. If you are on CS6 the curvature tool is missing, tell me before class and I will show the workaround.</p>',
    },
  },
  {
    key: 'class-06',
    title: 'Class 06, Illustrator: Building a Vector Logo',
    description:
      '<p>From thumbnail sketches to a responsive logo system: full lockup, compact mark and favicon, all from one set of curves.</p>',
    type: 'regular',
    dayOffset: -25,
    isPublished: true,
    forcedStatus: 'cancelled',
    cancellationReason:
      'Instructor unwell, this session is rescheduled as the make-up class later in the cohort.',
    note: {
      title: 'Class 06 notes, read ahead',
      content:
        '<p>Since the live session moved, read the responsive-logo article in the resources and sketch twenty thumbnails before the make-up class.</p>',
    },
    resources: [
      {
        type: 'link',
        title: 'Responsive logos, the case for a logo system',
        url: 'https://responsivelogos.co.uk/',
      },
    ],
    announcement: {
      title: 'Class 06 cancelled, make-up scheduled',
      content:
        '<p>Sorry for the short notice. The full session runs as the make-up class; nothing is dropped from the syllabus.</p>',
    },
  },
  {
    key: 'class-07',
    title: 'Class 07, Photoshop: Retouching Fundamentals',
    description:
      '<p>Non-destructive retouching: frequency separation in plain language, dodge and burn on a neutral layer, and knowing when to stop.</p>',
    type: 'regular',
    dayOffset: -21,
    videoId: 'IyR_uYsRdPs',
    note: {
      title: 'Class 07 notes, retouching order of operations',
      content:
        '<p>Clean up, then tone, then colour, then sharpen. Doing it in any other order costs you an hour.</p>',
    },
    resources: [
      {
        type: 'link',
        title: 'Adobe, Retouching and repairing photos',
        url: 'https://helpx.adobe.com/photoshop/using/retouching-repairing-images.html',
      },
      {
        type: 'image',
        title: 'Portrait reference plate, before/after',
        url: unsplashPhoto('1638344851063-dea173672b34'),
        asDocument: true,
      },
    ],
    assignment: {
      title: 'Retouch a product shot',
      description:
        '<p>Retouch the supplied product photograph non-destructively. Submit the layered PSD, not a flattened export.</p>',
      maxScore: 30,
    },
    announcement: {
      title: 'Sample files uploaded',
      content:
        '<p>Two RAW files and one JPEG. Use the RAW if your machine can handle it.</p>',
    },
  },
  {
    key: 'slot-instalment',
    title: 'Second instalment due, NPR 9,000',
    type: 'payment',
    offerData: SLOT_PAYMENT,
    description:
      '<p>The second of two instalments covers Classes 07 to 13 and the certificate. Pay via eSewa, Khalti or bank transfer, access continues uninterrupted once it clears.</p>',
  },
  {
    key: 'class-08',
    title: 'Class 08, Photoshop: Compositing & Masking',
    description:
      '<p>Selections that survive scrutiny, matching light and grain between plates, and building a poster composite from three unrelated photographs.</p>',
    type: 'regular',
    dayOffset: -18,
    videoId: 'IyR_uYsRdPs',
    note: {
      title: 'Class 08 notes, mask hygiene',
      content:
        '<p>Refine edge, decontaminate colour, then a 0.3px feather. Anything more and the cut-out reads as a cut-out.</p>',
    },
    resources: [
      {
        type: 'link',
        title: 'Adobe, Layer masks',
        url: 'https://helpx.adobe.com/photoshop/using/masking-layers.html',
      },
    ],
    assignment: {
      title: 'Three-plate poster composite',
      description:
        '<p>Composite three photographs into one poster. Grain and colour temperature must match across all three.</p>',
      maxScore: 35,
    },
    announcement: {
      title: 'Peer review next class',
      content:
        '<p>Upload your composite by Friday, we review six of them live, chosen at random.</p>',
    },
  },
  {
    key: 'slot-referral',
    title: 'Refer a friend, you both get 15% off',
    type: 'ad',
    offerData: SLOT_AD,
    description:
      '<p>Share your referral link. When someone enrols with it they get 15% off, and your next cohort or elective is discounted by the same amount.</p>',
  },
  {
    key: 'class-09',
    title: 'Class 09, Brand Systems & Style Guides',
    description:
      '<p>Turning a logo into a system: colour roles, type scale, spacing tokens, imagery direction, and a hand-off document a developer can actually build from.</p>',
    type: 'regular',
    dayOffset: -14,
    videoId: 'DAKm0dEuLQY',
    note: {
      title: 'Class 09 notes, style guide skeleton',
      content:
        '<p>Twelve sections, in the order clients read them. Skip any of the first four and you will be answering emails for months.</p>',
    },
    resources: [
      {
        type: 'link',
        title: 'Brand guideline examples',
        url: 'https://www.behance.net/search/projects?search=brand%20guidelines',
      },
      {
        type: 'text',
        title: 'Hand-off checklist',
        description:
          'Logo files in SVG/PNG/PDF, colour in HEX/RGB/CMYK, type licences named, spacing scale documented, misuse examples included.',
      },
    ],
    assignment: {
      title: 'Ten-page style guide',
      description:
        '<p>Produce a ten-page style guide for the brand you have been building since Class 06. PDF, print-ready.</p>',
      maxScore: 40,
    },
    announcement: {
      title: 'Template shared',
      content:
        '<p>An InDesign and a Figma version of the style-guide template are in the resources tab. Use either.</p>',
    },
  },
  {
    key: 'class-makeup',
    title: 'Make-up class, Illustrator: Building a Vector Logo',
    description:
      '<p>The rescheduled Class 06, run at a later hour so working students can attend. Full session, nothing trimmed.</p>',
    type: 'regular',
    liveStartedAt: minutesFromNow(-20),
    liveEndedAt: minutesFromNow(70),
    note: {
      title: 'Make-up class notes',
      content:
        '<p>Same material as the cancelled Class 06, thumbnail sketches through to a three-size responsive logo system.</p>',
    },
    resources: [
      {
        type: 'link',
        title: 'Live class link',
        url: 'https://meet.google.com/gdm-live-cohort',
      },
    ],
    announcement: {
      title: 'Make-up class is running now',
      content:
        '<p>Join from the class link. The recording goes up tonight for anyone who cannot make this slot.</p>',
    },
  },
  {
    key: 'class-10',
    title: 'Class 10, Packaging & Print Production',
    description:
      '<p>Dielines, bleed and trim, spot colours and the questions to ask a Nepali printer before you send artwork, including what actually happens to your file at the press.</p>',
    type: 'regular',
    dayOffset: 3,
    note: {
      title: 'Class 10 prep, print checklist',
      content:
        '<p>3mm bleed, outlines on all type, images at 300 DPI, CMYK only, and a separate PDF/X-1a export for the printer.</p>',
    },
    resources: [
      {
        type: 'link',
        title: 'Adobe, Print production basics',
        url: 'https://helpx.adobe.com/indesign/using/printing-documents.html',
      },
      {
        type: 'image',
        title: 'CMYK calibration chart with a linen tester',
        url: unsplashPhoto('1715154470884-1c2be0b0129f'),
        asDocument: true,
      },
    ],
    assignment: {
      title: 'Tea packaging dieline',
      description:
        '<p>Design a 100g tea carton on a supplied dieline. Submit the flat artwork and a mock-up render.</p>',
      maxScore: 35,
    },
    announcement: {
      title: 'Printer visit',
      content:
        '<p>Optional field trip to a press in Balaju on Saturday morning. Reply in the class query thread if you want a seat.</p>',
    },
  },
  {
    key: 'slot-advanced',
    title: 'Early bird, Advanced Motion Design cohort',
    type: 'offer',
    offerData: OFFER_ADVANCED_COHORT,
    description:
      '<p>The next Advanced Motion Design cohort opens two weeks after this one ends. Current students get NPR 3,000 off with the code ADVANCED-EARLY until Demo Day.</p>',
  },
  {
    key: 'class-11',
    title: 'Class 11, Portfolio: Writing the Case Study',
    description:
      '<p>Why a grid of pretty images does not get you hired: problem, constraint, process, decision, result, written so a non-designer can follow it.</p>',
    type: 'regular',
    dayOffset: 7,
    note: {
      title: 'Class 11 prep, case study skeleton',
      content:
        '<p>Five headings, roughly 150 words each. Bring one finished project you want to write up.</p>',
    },
    resources: [
      {
        type: 'link',
        title: 'Behance, case study examples',
        url: 'https://www.behance.net/galleries/graphic-design',
      },
    ],
    assignment: {
      title: 'One written case study',
      description:
        '<p>Write up one project as a full case study. Images support the writing, not the other way round.</p>',
      maxScore: 30,
    },
    announcement: {
      title: 'Portfolio slots',
      content:
        '<p>Demo Day has twelve review slots. They are allocated in the order case studies are submitted.</p>',
    },
  },
  {
    key: 'slot-certificate',
    title: 'Your certificate, what it covers',
    type: 'offer',
    offerData: OFFER_CERTIFICATE_INFO,
    description:
      '<p>Certificates are issued after Demo Day to students with at least 80% attendance and all six graded assignments submitted. It names the cohort dates, the syllabus covered and the instructor, verifiable from a link on the certificate itself.</p>',
  },
  {
    key: 'class-12',
    title: 'Class 12, Final Portfolio Review & Demo Day',
    description:
      '<p>Twelve live portfolio reviews in front of the cohort, plus two guest reviewers from Kathmandu studios. Certificates issued at the end.</p>',
    type: 'regular',
    dayOffset: 10,
    note: {
      title: 'Demo Day running order',
      content:
        '<p>Ten minutes per student: six presenting, four for questions. Slides due 24 hours ahead.</p>',
    },
    resources: [
      {
        type: 'link',
        title: 'Demo Day slide template',
        url: 'https://docs.google.com/presentation/d/example-demo-day-template',
      },
    ],
    announcement: {
      title: 'Guest reviewers confirmed',
      content:
        '<p>Two art directors are joining. Treat it as a real review, bring printed work if you have it.</p>',
    },
  },
  {
    key: 'class-13',
    title: 'Bonus, Freelance Pricing & Client Contracts',
    description:
      '<p>Unscheduled bonus session on quoting, deposits, scope creep and a contract template that holds up locally. Date to be confirmed with the cohort.</p>',
    type: 'regular',
    isPublished: false,
    forcedStatus: 'draft',
  },
];

interface BundleSeed {
  title: string;
  price: string;
  moduleKeys: string[];
}

const BUNDLES: BundleSeed[] = [
  {
    title: 'Foundations Track',
    price: '5000.00',
    moduleKeys: [
      'class-01',
      'class-02',
      'slot-holiday',
      'class-03',
      'class-04',
      'slot-elective',
    ],
  },
  {
    title: 'Software Skills Track',
    price: '6000.00',
    moduleKeys: [
      'class-05',
      'class-06',
      'class-07',
      'slot-instalment',
      'class-08',
      'slot-referral',
    ],
  },
  {
    title: 'Brand & Portfolio Track',
    price: '7000.00',
    moduleKeys: [
      'class-09',
      'class-makeup',
      'class-10',
      'slot-advanced',
      'class-11',
      'slot-certificate',
      'class-12',
      'class-13',
    ],
  },
];

interface LessonSeed {
  title: string;
  videoId: string;
  durationMinutes: number;
  isFreePreview?: boolean;
}

interface SectionSeed {
  slug: string;
  title: string;
  description: string;
  isFree: boolean;
  lessons: LessonSeed[];
  resource: { title: string; url: string; type: 'link' | 'pdf' };
  announcement: { title: string; content: string };
  assignment: { title: string; description: string; maxScore: number };
}

const CURRICULUM: SectionSeed[] = [
  {
    slug: 'design-foundations',
    title: 'Design Foundations',
    description:
      'The self-paced companion to Classes 01-04, principles, type and colour you can rewatch before each live session.',
    isFree: true,
    lessons: [
      {
        title: 'The five principles, with examples',
        videoId: 'YqQx75OPRa0',
        durationMinutes: 18,
        isFreePreview: true,
      },
      {
        title: 'Type anatomy and pairing',
        videoId: 'sByzHoiYFX0',
        durationMinutes: 24,
      },
      {
        title: 'Building a palette from one colour',
        videoId: '_2LLXnUdUIc',
        durationMinutes: 21,
      },
    ],
    resource: {
      title: 'Foundations reading list',
      url: 'https://www.adobe.com/creativecloud/design/discover/graphic-design.html',
      type: 'link',
    },
    announcement: {
      title: 'Watch before Class 01',
      content:
        '<p>The first lesson in this section is free to preview, watch it before the live session and the class will make far more sense.</p>',
    },
    assignment: {
      title: 'Principles audit',
      description:
        '<p>Find three designs in Kathmandu, a shopfront, a menu, a poster, and audit each against the five principles.</p>',
      maxScore: 15,
    },
  },
  {
    slug: 'adobe-illustrator',
    title: 'Adobe Illustrator',
    description:
      'Vector work for Classes 05-06 and the make-up session: pen tool drills through to a responsive logo system.',
    isFree: false,
    lessons: [
      {
        title: 'Pen tool: anchors and handles',
        videoId: 'j4wxsF8Kbn8',
        durationMinutes: 32,
      },
      {
        title: 'Tracing a logotype cleanly',
        videoId: 'j4wxsF8Kbn8',
        durationMinutes: 27,
      },
      {
        title: 'Responsive logo systems',
        videoId: 'DAKm0dEuLQY',
        durationMinutes: 29,
      },
    ],
    resource: {
      title: 'Illustrator tutorial (PDF)',
      url: 'https://www.tutorialspoint.com/adobe_illustrator/adobe_illustrator_tutorial.pdf',
      type: 'pdf',
    },
    announcement: {
      title: 'Practice files',
      content:
        '<p>The pen-tool drill file is attached to the first lesson. Twenty minutes a day beats a three-hour session at the weekend.</p>',
    },
    assignment: {
      title: 'Pen tool drill set',
      description:
        '<p>Complete all five traces in the drill file. Anchor count is graded alongside accuracy.</p>',
      maxScore: 20,
    },
  },
  {
    slug: 'adobe-photoshop',
    title: 'Adobe Photoshop',
    description:
      'Raster work for Classes 07-08: non-destructive retouching, masking and multi-plate compositing.',
    isFree: false,
    lessons: [
      {
        title: 'Non-destructive retouching',
        videoId: 'IyR_uYsRdPs',
        durationMinutes: 35,
      },
      {
        title: 'Masks that survive scrutiny',
        videoId: 'IyR_uYsRdPs',
        durationMinutes: 26,
      },
    ],
    resource: {
      title: 'Adobe, Photoshop user guide',
      url: 'https://helpx.adobe.com/photoshop/user-guide.html',
      type: 'link',
    },
    announcement: {
      title: 'Sample RAW files',
      content:
        '<p>Three RAW files are attached to the retouching lesson. They are large, download over wifi.</p>',
    },
    assignment: {
      title: 'Retouch and composite',
      description:
        '<p>Retouch the supplied portrait, then place it into the supplied background so the light matches.</p>',
      maxScore: 25,
    },
  },
  {
    slug: 'brand-systems-and-portfolio',
    title: 'Brand Systems & Portfolio',
    description:
      'The final stretch behind Classes 09-12: style guides, print production and a portfolio that reads as work, not decoration.',
    isFree: false,
    lessons: [
      {
        title: 'From logo to system',
        videoId: 'DAKm0dEuLQY',
        durationMinutes: 31,
      },
      {
        title: 'Print production without surprises',
        videoId: 'gBOTqMY_760',
        durationMinutes: 23,
      },
      {
        title: 'Writing a case study',
        videoId: 'YqQx75OPRa0',
        durationMinutes: 19,
      },
    ],
    resource: {
      title: 'Style guide template pack',
      url: 'https://www.behance.net/search/projects?search=brand%20guidelines',
      type: 'link',
    },
    announcement: {
      title: 'Demo Day slides',
      content:
        '<p>The slide template is attached to the case-study lesson. Slides are due 24 hours before Demo Day.</p>',
    },
    assignment: {
      title: 'Portfolio case study',
      description:
        '<p>Write and lay out one full case study for your portfolio. This is the assignment Demo Day reviewers read first.</p>',
      maxScore: 40,
    },
  },
];

interface CouponSeed {
  code: string;
  type: 'percentage' | 'fixed';
  value: string;
  maxRedemptions?: number;
  minAmount?: string;
  validDays: number;
}

const COUPONS: CouponSeed[] = [
  { code: 'DASHAIN15', type: 'percentage', value: '15.00', validDays: 60 },
  {
    code: 'TRACK-BRAND',
    type: 'percentage',
    value: '10.00',
    maxRedemptions: 40,
    validDays: 45,
  },
  {
    code: 'TRACK-MOTION',
    type: 'percentage',
    value: '10.00',
    maxRedemptions: 40,
    validDays: 45,
  },
  {
    code: 'ADVANCED-EARLY',
    type: 'fixed',
    value: '3000.00',
    maxRedemptions: 25,
    minAmount: '12000.00',
    validDays: 30,
  },
];

type EnrollmentKind = 'full' | 'bundle' | 'free';

interface StudentSeed {
  key: string;
  name: string;
  email: string;
  phoneNumber: string;
  kind: EnrollmentKind;
  status: 'active' | 'completed' | 'refunded';
  pricePaid: string;
  couponCode?: string;
  bundleTitle?: string;
  enrolledDayOffset: number;
  attendance: 'strong' | 'patchy' | 'poor' | 'none';
  electiveChoice?: string;
  review?: { rating: number; comment: string };
}

const STUDENTS: StudentSeed[] = [
  {
    key: 'aayush',
    name: 'Aayush Shrestha',
    email: 'aayush.shrestha@example.com',
    phoneNumber: '+9779801000001',
    kind: 'full',
    status: 'active',
    pricePaid: '18000.00',
    enrolledDayOffset: -44,
    attendance: 'strong',
    electiveChoice: 'brand',
    review: {
      rating: 5,
      comment:
        'The live format is what makes it work, you get corrected the same evening instead of three days later on a forum. The pen-tool drills alone were worth the fee.',
    },
  },
  {
    key: 'sneha',
    name: 'Sneha Maharjan',
    email: 'sneha.maharjan@example.com',
    phoneNumber: '+9779801000002',
    kind: 'full',
    status: 'active',
    pricePaid: '15300.00',
    couponCode: 'DASHAIN15',
    enrolledDayOffset: -43,
    attendance: 'strong',
    electiveChoice: 'motion',
    review: {
      rating: 4,
      comment:
        'Excellent teaching. Only complaint is that the Photoshop classes move fast if you have never opened it before, watch the self-paced lessons first.',
    },
  },
  {
    key: 'bibek',
    name: 'Bibek Gurung',
    email: 'bibek.gurung@example.com',
    phoneNumber: '+9779801000003',
    kind: 'full',
    status: 'completed',
    pricePaid: '18000.00',
    enrolledDayOffset: -45,
    attendance: 'strong',
    electiveChoice: 'undecided',
    review: {
      rating: 5,
      comment:
        'Finished with a portfolio I am not embarrassed to send out. The case-study class changed how I present work more than any of the software classes did.',
    },
  },
  {
    key: 'prakriti',
    name: 'Prakriti Tamang',
    email: 'prakriti.tamang@example.com',
    phoneNumber: '+9779801000004',
    kind: 'bundle',
    status: 'active',
    pricePaid: '5000.00',
    bundleTitle: 'Foundations Track',
    enrolledDayOffset: -40,
    attendance: 'patchy',
  },
  {
    key: 'nirajan',
    name: 'Nirajan Thapa',
    email: 'nirajan.thapa@example.com',
    phoneNumber: '+9779801000005',
    kind: 'free',
    status: 'active',
    pricePaid: '0.00',
    enrolledDayOffset: -12,
    attendance: 'none',
  },
  {
    key: 'manisha',
    name: 'Manisha Rai',
    email: 'manisha.rai@example.com',
    phoneNumber: '+9779801000006',
    kind: 'full',
    status: 'refunded',
    pricePaid: '18000.00',
    enrolledDayOffset: -41,
    attendance: 'poor',
  },
];

const QUERIES: {
  studentKey: string;
  moduleKey: string;
  isResolved: boolean;
  messages: { from: 'student' | 'instructor'; body: string }[];
}[] = [
  {
    studentKey: 'aayush',
    moduleKey: 'class-05',
    isResolved: true,
    messages: [
      {
        from: 'student',
        body: 'My handles keep snapping back to a straight line when I click the next anchor. Am I holding the wrong modifier?',
      },
      {
        from: 'instructor',
        body: 'You are releasing the mouse before dragging. Click, then drag in the same gesture. If you have already placed the anchor, Alt-drag the handle to break it out again.',
      },
      {
        from: 'student',
        body: 'That was it. Redid the third trace and the anchor count dropped from 61 to 22.',
      },
    ],
  },
  {
    studentKey: 'prakriti',
    moduleKey: 'class-03',
    isResolved: false,
    messages: [
      {
        from: 'student',
        body: 'My palette passes contrast on white but fails badly on the dark surface. Do I need a second accent colour for dark mode, or should I lighten the one I have?',
      },
      {
        from: 'instructor',
        body: 'Lighten it, a second accent doubles the maintenance for no benefit. Build a five-step ramp from your accent and pick a different step per surface.',
      },
    ],
  },
];

async function assertInstructorExists(db: Database): Promise<void> {
  const instructor = await db.query.user.findFirst({
    where: eq(schema.user.id, INSTRUCTOR_ID),
    columns: { id: true, name: true },
  });
  if (!instructor) {
    throw new Error(
      `No user found with id "${INSTRUCTOR_ID}". This script seeds a course under an existing instructor account, set SEED_INSTRUCTOR_ID or update INSTRUCTOR_ID in the script.`,
    );
  }
  console.log(
    `Seeding under instructor: ${instructor.name} (${instructor.id})`,
  );
}

async function getOrCreateCategory(db: Database): Promise<number> {
  const existing = await db.query.categories.findFirst({
    where: eq(schema.categories.slug, CATEGORY_SLUG),
    columns: { id: true },
  });
  if (existing) return existing.id;

  const [category] = await db
    .insert(schema.categories)
    .values({
      slug: CATEGORY_SLUG,
      title: 'Graphic Design',
      description:
        'Typography, layout, brand systems and the Adobe toolchain, taught as live cohorts with portfolio reviews.',
      thumbnail: unsplashCard('1716471330463-f475b00f0506'),
    })
    .returning();
  return category.id;
}

async function deleteDocumentsFor(
  db: Database,
  ownerType: DocumentOwnerType,
  ownerIds: number[],
): Promise<void> {
  if (ownerIds.length === 0) return;
  await db
    .delete(schema.documents)
    .where(
      and(
        eq(schema.documents.ownerType, ownerType),
        inArray(schema.documents.ownerId, ownerIds),
      ),
    );
}

async function cleanupPrevious(db: Database): Promise<void> {
  const existing = await db.query.courses.findFirst({
    where: eq(schema.courses.slug, COURSE_SLUG),
    columns: { id: true },
  });

  if (existing) {
    console.log(`Removing previously seeded course (id ${existing.id})...`);

    const [moduleRows, sectionRows] = await Promise.all([
      db.query.courseModules.findMany({
        where: eq(schema.courseModules.courseId, existing.id),
        columns: { id: true },
      }),
      db.query.sections.findMany({
        where: eq(schema.sections.courseId, existing.id),
        columns: { id: true },
      }),
    ]);
    const moduleIds = moduleRows.map((row) => row.id);
    const sectionIds = sectionRows.map((row) => row.id);

    if (moduleIds.length > 0) {
      const [notes, resources, assignments, queries] = await Promise.all([
        db.query.moduleNotes.findMany({
          where: inArray(schema.moduleNotes.moduleId, moduleIds),
          columns: { id: true },
        }),
        db.query.moduleResources.findMany({
          where: inArray(schema.moduleResources.moduleId, moduleIds),
          columns: { id: true },
        }),
        db.query.moduleAssignments.findMany({
          where: inArray(schema.moduleAssignments.moduleId, moduleIds),
          columns: { id: true },
        }),
        db.query.moduleQueries.findMany({
          where: inArray(schema.moduleQueries.moduleId, moduleIds),
          columns: { id: true },
        }),
      ]);

      const queryIds = queries.map((row) => row.id);
      const messages =
        queryIds.length === 0
          ? []
          : await db.query.moduleQueryMessages.findMany({
              where: inArray(schema.moduleQueryMessages.queryId, queryIds),
              columns: { id: true },
            });

      await Promise.all([
        deleteDocumentsFor(
          db,
          'module_note',
          notes.map((row) => row.id),
        ),
        deleteDocumentsFor(
          db,
          'module_resource',
          resources.map((row) => row.id),
        ),
        deleteDocumentsFor(
          db,
          'module_assignment',
          assignments.map((row) => row.id),
        ),
        deleteDocumentsFor(
          db,
          'module_query_message',
          messages.map((row) => row.id),
        ),
      ]);
    }

    if (sectionIds.length > 0) {
      const lessons = await db.query.lessons.findMany({
        where: inArray(schema.lessons.sectionId, sectionIds),
        columns: { id: true },
      });
      const lessonIds = lessons.map((row) => row.id);

      if (lessonIds.length > 0) {
        const [resources, assignments] = await Promise.all([
          db.query.courseResources.findMany({
            where: inArray(schema.courseResources.lessonId, lessonIds),
            columns: { id: true },
          }),
          db.query.assignments.findMany({
            where: inArray(schema.assignments.lessonId, lessonIds),
            columns: { id: true },
          }),
        ]);
        await Promise.all([
          deleteDocumentsFor(
            db,
            'resource',
            resources.map((row) => row.id),
          ),
          deleteDocumentsFor(
            db,
            'assignment',
            assignments.map((row) => row.id),
          ),
        ]);
      }
    }

    await db.delete(schema.courses).where(eq(schema.courses.id, existing.id));
  }

  const emails = STUDENTS.map((student) => student.email);
  const previousStudents = await db.query.user.findMany({
    where: inArray(schema.user.email, emails),
    columns: { id: true },
  });
  if (previousStudents.length > 0) {
    console.log(
      `Removing ${previousStudents.length} previously seeded student(s)...`,
    );
    await db.delete(schema.user).where(inArray(schema.user.email, emails));
  }

  await db.delete(schema.coupons).where(
    inArray(
      schema.coupons.code,
      COUPONS.map((coupon) => coupon.code),
    ),
  );
}

async function attachDocument(
  db: Database,
  ownerType: DocumentOwnerType,
  ownerId: number,
  name: string,
  url: string,
): Promise<void> {
  const file: DocumentFile = {
    id: randomUUID(),
    name,
    url,
    cloudinaryPublicId: null,
  };
  await db
    .insert(schema.documents)
    .values({ ownerType, ownerId, name, files: [file] });
}

function resolveCourseWindow(): { startTime: Date; endTime: Date } {
  const offsets = MODULES.map((m) => m.dayOffset).filter(
    (offset): offset is number => offset !== undefined,
  );
  const first = Math.min(...offsets);
  const last = Math.max(...offsets);
  return {
    startTime: atHour(addDays(startOfToday(), first), CLASS_START_HOUR),
    endTime: atHour(addDays(startOfToday(), last), CLASS_END_HOUR),
  };
}

async function seedCourse(db: Database, categoryId: number): Promise<number> {
  console.log(
    'Seeding course: Graphic Design Masterclass, Live Evening Cohort',
  );

  const { startTime, endTime } = resolveCourseWindow();

  const [course] = await db
    .insert(schema.courses)
    .values({
      slug: COURSE_SLUG,
      title: 'Graphic Design Masterclass, Live Evening Cohort',
      subtitle:
        'Twelve live evening classes from design principles to a portfolio that gets you hired, taught in Kathmandu time, recorded for everyone else.',
      description:
        '<p>A live, cohort-based graphic design course built around the work rather than the software. You start with the principles that survive every trend, move through Illustrator and Photoshop only as far as the work demands, and finish with a brand system and a written case study you can send to a studio.</p><p>Classes run <strong>8:00-9:30 PM Nepal time</strong>, twice a week. Every session is recorded and stays available for the life of the cohort. Assignments are reviewed live, not marked in silence.</p>',
      thumbnail: unsplashCard('1744686909434-fd158fca1c35'),
      whatYouWillLearn:
        '<ul><li>Read a client brief and turn it into a design direction you can defend</li><li>Set type that works in both Devanagari and Latin</li><li>Build accessible colour palettes that survive print and screen</li><li>Draw clean vectors in Illustrator without fighting the pen tool</li><li>Retouch and composite non-destructively in Photoshop</li><li>Turn a logo into a documented brand system a developer can build from</li><li>Prepare print-ready artwork for a Nepali press without surprises</li><li>Write a portfolio case study that reads as work, not decoration</li></ul>',
      requirements:
        '<ul><li>A laptop that can run Adobe Illustrator and Photoshop (CC 2021 or newer)</li><li>A stable connection for the 8:00-9:30 PM live sessions, recordings cover missed classes</li><li>No prior design experience; Class 01 starts from the principles</li><li>A notebook and pencil for the first three classes</li></ul>',
      isFree: false,
      isPublished: true,
      status: 'reviewed',
      splitPercentage: '70.00',
      price: COURSE_PRICE,
      discountedPrice: COURSE_DISCOUNTED_PRICE,
      categoryId,
      isFeatured: true,
      level: 'beginner',
      type: 'online',
      promotionalVideo: youtube('YqQx75OPRa0'),
      language: 'English',
      captions: ['English', 'Nepali'],
      hasCertificate: true,
      discountEndsAt: addDays(startOfToday(), 14),
      startTime,
      endTime,
      startHour: CLASS_START_HOUR,
      endHour: CLASS_END_HOUR,
      teacherId: INSTRUCTOR_ID,
    })
    .returning();

  return course.id;
}

async function seedCurriculum(db: Database, courseId: number): Promise<void> {
  for (const [sectionIndex, section] of CURRICULUM.entries()) {
    const [sectionRow] = await db
      .insert(schema.sections)
      .values({
        courseId,
        slug: section.slug,
        title: section.title,
        description: section.description,
        order: sectionIndex + 1,
        isFree: section.isFree,
        isPublished: true,
        price: null,
        createdBy: INSTRUCTOR_ID,
        isAdminCreated: false,
      })
      .returning();

    const lessonIds: number[] = [];
    for (const [lessonIndex, lesson] of section.lessons.entries()) {
      const [lessonRow] = await db
        .insert(schema.lessons)
        .values({
          sectionId: sectionRow.id,
          slug: `${section.slug}-lesson-${lessonIndex + 1}`,
          title: lesson.title,
          description: `<p>${lesson.title}, ${lesson.durationMinutes} minutes.</p>`,
          type: 'video',
          videoUrl: youtube(lesson.videoId),
          videoDuration: lesson.durationMinutes * 60,
          order: lessonIndex + 1,
          isFreePreview: lesson.isFreePreview ?? false,
          isPublished: true,
          createdBy: INSTRUCTOR_ID,
          isAdminCreated: false,
        })
        .returning();
      lessonIds.push(lessonRow.id);
    }

    const firstLessonId = lessonIds[0];

    const [resource] = await db
      .insert(schema.courseResources)
      .values({
        courseId,
        sectionId: sectionRow.id,
        lessonId: firstLessonId,
        scope: 'lesson',
        type: section.resource.type,
        title: section.resource.title,
        url: section.resource.type === 'link' ? section.resource.url : null,
        order: 1,
        isFree: section.isFree,
      })
      .returning();
    if (section.resource.type === 'pdf') {
      await attachDocument(
        db,
        'resource',
        resource.id,
        section.resource.title,
        section.resource.url,
      );
    }

    await db.insert(schema.announcements).values({
      courseId,
      sectionId: sectionRow.id,
      lessonId: firstLessonId,
      scope: 'lesson',
      title: section.announcement.title,
      content: section.announcement.content,
      isPublished: true,
      publishedAt: addDays(startOfToday(), -30),
    });

    const [assignment] = await db
      .insert(schema.assignments)
      .values({
        lessonId: lessonIds[lessonIds.length - 1],
        courseId,
        sectionId: sectionRow.id,
        title: section.assignment.title,
        description: section.assignment.description,
        dueAt: addDays(startOfToday(), 7 * (sectionIndex + 1) - 21),
        maxScore: section.assignment.maxScore,
        order: 1,
      })
      .returning();
    await attachDocument(
      db,
      'assignment',
      assignment.id,
      `${section.assignment.title}, brief`,
      section.resource.url,
    );
  }
}

function deriveStatus(
  seed: ModuleSeed,
  window: { start: Date; end: Date } | null,
  now: Date,
  nextUpTaken: { value: boolean },
): ModuleStatus {
  if (seed.forcedStatus) return seed.forcedStatus;
  if (seed.type !== 'regular') return 'live';
  if (!window) return 'draft';
  if (window.end <= now) return 'completed';
  if (window.start <= now) return 'live';
  if (!nextUpTaken.value) {
    nextUpTaken.value = true;
    return 'scheduled';
  }
  return 'upcoming';
}

async function seedModules(
  db: Database,
  courseId: number,
): Promise<Map<string, number>> {
  const now = new Date();
  const nextUpTaken = { value: false };
  const ids = new Map<string, number>();

  for (const [index, seed] of MODULES.entries()) {
    const isSlot = seed.type !== 'regular';
    const window =
      seed.liveStartedAt && seed.liveEndedAt
        ? { start: seed.liveStartedAt, end: seed.liveEndedAt }
        : seed.dayOffset !== undefined
          ? classWindow(seed.dayOffset)
          : null;
    const status = deriveStatus(seed, isSlot ? null : window, now, nextUpTaken);
    const isPast = status === 'completed';

    const [moduleRow] = await db
      .insert(schema.courseModules)
      .values({
        courseId,
        title: seed.title,
        description: seed.description ?? null,
        order: index + 1,
        type: seed.type,
        offerData: isSlot ? (seed.offerData ?? null) : null,
        joinClassUrl:
          isSlot || isPast || status === 'draft'
            ? null
            : 'https://meet.google.com/gdm-live-cohort',
        recordedClassUrl:
          !isSlot && isPast && seed.videoId ? youtube(seed.videoId) : null,
        liveStartedAt: isSlot ? null : (window?.start ?? null),
        liveEndedAt: isSlot ? null : (window?.end ?? null),
        isPublished: seed.isPublished ?? true,
        status,
        price: null,
        cancellationReason: seed.cancellationReason ?? null,
        cancelledAt: seed.cancellationReason
          ? addDays(startOfToday(), -26)
          : null,
        createdBy: INSTRUCTOR_ID,
        isAdminCreated: isSlot,
      })
      .returning();
    ids.set(seed.key, moduleRow.id);

    if (seed.note) {
      const [note] = await db
        .insert(schema.moduleNotes)
        .values({
          moduleId: moduleRow.id,
          courseId,
          scope: 'module',
          title: seed.note.title,
          content: seed.note.content,
          isPublished: true,
          createdBy: INSTRUCTOR_ID,
          isAdminCreated: false,
        })
        .returning();
      await attachDocument(
        db,
        'module_note',
        note.id,
        seed.note.title,
        'https://www.tutorialspoint.com/graphic_design/graphic_design_tutorial.pdf',
      );
    }

    for (const [resourceIndex, resource] of (seed.resources ?? []).entries()) {
      const [resourceRow] = await db
        .insert(schema.moduleResources)
        .values({
          moduleId: moduleRow.id,
          courseId,
          scope: 'module',
          type: resource.type,
          title: resource.title,
          description: resource.description ?? null,
          url: resource.asDocument ? null : (resource.url ?? null),
          order: resourceIndex + 1,
          createdBy: INSTRUCTOR_ID,
          isAdminCreated: false,
        })
        .returning();
      if (resource.asDocument && resource.url) {
        await attachDocument(
          db,
          'module_resource',
          resourceRow.id,
          resource.title,
          resource.url,
        );
      }
    }

    if (seed.assignment && window) {
      const [assignment] = await db
        .insert(schema.moduleAssignments)
        .values({
          moduleId: moduleRow.id,
          courseId,
          title: seed.assignment.title,
          description: seed.assignment.description,
          dueAt: new Date(window.start.getTime() + 7 * DAY_MS),
          maxScore: seed.assignment.maxScore,
          order: 1,
          createdBy: INSTRUCTOR_ID,
          isAdminCreated: false,
        })
        .returning();
      await attachDocument(
        db,
        'module_assignment',
        assignment.id,
        `${seed.assignment.title}, brief`,
        'https://www.tutorialspoint.com/graphic_design/graphic_design_tutorial.pdf',
      );
    }

    if (seed.announcement) {
      await db.insert(schema.moduleAnnouncements).values({
        moduleId: moduleRow.id,
        courseId,
        scope: 'module',
        title: seed.announcement.title,
        content: seed.announcement.content,
        url: seed.announcement.url ?? null,
        isPublished: true,
        publishedAt: window ? addDays(window.start, -1) : new Date(),
        createdBy: INSTRUCTOR_ID,
        isAdminCreated: isSlot,
      });
    }
  }

  return ids;
}

async function seedBundles(
  db: Database,
  courseId: number,
  moduleIds: Map<string, number>,
): Promise<Map<string, number>> {
  const bundleIds = new Map<string, number>();

  const covered = new Set(BUNDLES.flatMap((bundle) => bundle.moduleKeys));
  const uncovered = MODULES.filter((m) => !covered.has(m.key));
  if (uncovered.length > 0) {
    throw new Error(
      `Bundles must cover every module, missing: ${uncovered.map((m) => m.key).join(', ')}`,
    );
  }
  const bundleTotal = BUNDLES.reduce(
    (sum, bundle) => sum + Math.round(Number(bundle.price) * 100),
    0,
  );
  if (bundleTotal !== Math.round(EFFECTIVE_PRICE * 100)) {
    throw new Error(
      `Bundle prices must sum to the course price (${EFFECTIVE_PRICE}), got ${bundleTotal / 100}`,
    );
  }

  for (const [order, bundle] of BUNDLES.entries()) {
    const [bundleRow] = await db
      .insert(schema.moduleBundles)
      .values({ courseId, title: bundle.title, price: bundle.price, order })
      .returning();
    bundleIds.set(bundle.title, bundleRow.id);

    await db
      .update(schema.courseModules)
      .set({ bundleId: bundleRow.id })
      .where(
        inArray(
          schema.courseModules.id,
          bundle.moduleKeys.map((key) => moduleIds.get(key) as number),
        ),
      );
  }

  return bundleIds;
}

async function seedCoupons(
  db: Database,
  courseId: number,
): Promise<Map<string, number>> {
  const ids = new Map<string, number>();

  for (const coupon of COUPONS) {
    const [row] = await db
      .insert(schema.coupons)
      .values({
        code: coupon.code,
        type: coupon.type,
        value: coupon.value,
        maxRedemptions: coupon.maxRedemptions ?? null,
        perUserLimit: 1,
        minAmount: coupon.minAmount ?? null,
        validFrom: addDays(startOfToday(), -45),
        validUntil: addDays(startOfToday(), coupon.validDays),
        isActive: true,
        createdById: INSTRUCTOR_ID,
      })
      .returning();
    ids.set(coupon.code, row.id);

    await db
      .insert(schema.couponCourses)
      .values({ couponId: row.id, courseId });
  }

  return ids;
}

function attendanceFor(
  profile: StudentSeed['attendance'],
  index: number,
): 'present' | 'absent' | 'late' | null {
  if (profile === 'none') return null;
  if (profile === 'strong') return index % 7 === 5 ? 'late' : 'present';
  if (profile === 'patchy') {
    if (index % 3 === 2) return 'absent';
    return index % 4 === 1 ? 'late' : 'present';
  }
  return index % 3 === 0 ? 'present' : 'absent';
}

async function seedStudents(
  db: Database,
  courseId: number,
  moduleIds: Map<string, number>,
  bundleIds: Map<string, number>,
  couponIds: Map<string, number>,
): Promise<Map<string, string>> {
  const studentIds = new Map<string, string>();

  const completedRegularKeys = MODULES.filter(
    (m) => m.type === 'regular' && m.dayOffset !== undefined && m.dayOffset < 0,
  ).map((m) => m.key);

  for (const [index, student] of STUDENTS.entries()) {
    const userId = randomUUID();
    const createdAt = addDays(startOfToday(), student.enrolledDayOffset - 2);

    await db.insert(schema.user).values({
      id: userId,
      name: student.name,
      email: student.email,
      emailVerified: true,
      image: avatar(student.name),
      role: 'user',
      accountType: 'student',
      phoneNumber: student.phoneNumber,
      createdAt,
      updatedAt: createdAt,
    });
    await db
      .insert(schema.account)
      .values(await buildCredentialAccount(userId, STUDENT_PASSWORD));
    studentIds.set(student.key, userId);

    const enrolledAt = addDays(startOfToday(), student.enrolledDayOffset);
    const accessType =
      student.kind === 'full'
        ? 'full'
        : student.kind === 'bundle'
          ? 'partial'
          : 'free';

    await db.insert(schema.enrollments).values({
      studentId: userId,
      courseId,
      status: student.status,
      accessType,
      pricePaid: student.pricePaid,
      crn: index + 1,
      enrolledAt,
      completedAt:
        student.status === 'completed' ? addDays(startOfToday(), -1) : null,
    });

    if (student.kind !== 'free') {
      const couponId = student.couponCode
        ? (couponIds.get(student.couponCode) ?? null)
        : null;
      const original =
        student.kind === 'bundle' ? Number(student.pricePaid) : EFFECTIVE_PRICE;
      const discount = original - Number(student.pricePaid);

      const [transaction] = await db
        .insert(schema.transactions)
        .values({
          studentId: userId,
          courseId,
          amount: student.pricePaid,
          originalAmount: original.toFixed(2),
          discountAmount: discount.toFixed(2),
          couponId,
          status: student.status === 'refunded' ? 'refunded' : 'completed',
          remarks:
            student.kind === 'bundle'
              ? `Price-split purchase, ${student.bundleTitle}`
              : 'Full course purchase',
          contactPhone: student.phoneNumber,
          createdAt: enrolledAt,
        })
        .returning();

      if (student.kind === 'bundle' && student.bundleTitle) {
        const bundleId = bundleIds.get(student.bundleTitle);
        const bundle = BUNDLES.find((b) => b.title === student.bundleTitle);
        if (bundleId && bundle) {
          await db
            .insert(schema.transactionBundles)
            .values({ transactionId: transaction.id, bundleId });

          for (const key of bundle.moduleKeys) {
            const moduleId = moduleIds.get(key) as number;
            await db
              .insert(schema.transactionModules)
              .values({ transactionId: transaction.id, moduleId });
            await db.insert(schema.moduleEnrollments).values({
              studentId: userId,
              moduleId,
              courseId,
              status: 'active',
              pricePaid: '0.00',
              enrolledAt,
            });
          }
        }
      }
    }

    const ownedKeys =
      student.kind === 'bundle'
        ? (BUNDLES.find((b) => b.title === student.bundleTitle)?.moduleKeys ??
          [])
        : completedRegularKeys;

    let attendedIndex = 0;
    for (const key of completedRegularKeys) {
      if (!ownedKeys.includes(key)) continue;
      const seed = MODULES.find((m) => m.key === key);
      if (seed?.forcedStatus === 'cancelled') continue;

      const status = attendanceFor(student.attendance, attendedIndex);
      attendedIndex += 1;
      if (!status) continue;

      const moduleId = moduleIds.get(key) as number;
      const window = classWindow(seed?.dayOffset ?? 0);

      await db.insert(schema.moduleAttendance).values({
        moduleId,
        studentId: userId,
        status,
        markedById: INSTRUCTOR_ID,
        markedAt: new Date(window.start.getTime() + 15 * 60 * 1000),
      });

      if (status !== 'absent') {
        await db.insert(schema.moduleProgress).values({
          studentId: userId,
          moduleId,
          isCompleted: true,
          watchedSeconds: CLASS_MINUTES * 60,
          lastWatchedAt: window.end,
          completedAt: window.end,
        });
      }
    }

    if (student.electiveChoice) {
      await db.insert(schema.moduleOfferResponses).values({
        moduleId: moduleIds.get('slot-elective') as number,
        courseId,
        studentId: userId,
        choiceId: student.electiveChoice,
        createdAt: addDays(startOfToday(), -30),
      });
    }

    if (student.review) {
      await db.insert(schema.reviews).values({
        studentId: userId,
        courseId,
        rating: student.review.rating,
        comment: student.review.comment,
        isPublished: true,
        createdAt: addDays(startOfToday(), -5),
      });
    }
  }

  await db
    .insert(schema.crnCounters)
    .values({ courseId, nextCrn: STUDENTS.length + 1 })
    .onConflictDoUpdate({
      target: schema.crnCounters.courseId,
      set: { nextCrn: STUDENTS.length + 1 },
    });

  return studentIds;
}

async function seedQueries(
  db: Database,
  courseId: number,
  moduleIds: Map<string, number>,
  studentIds: Map<string, string>,
): Promise<void> {
  for (const thread of QUERIES) {
    const studentId = studentIds.get(thread.studentKey);
    const moduleId = moduleIds.get(thread.moduleKey);
    if (!studentId || !moduleId) continue;

    const [query] = await db
      .insert(schema.moduleQueries)
      .values({
        moduleId,
        courseId,
        studentId,
        isResolved: thread.isResolved,
        createdAt: addDays(startOfToday(), -20),
      })
      .returning();

    for (const [index, message] of thread.messages.entries()) {
      await db.insert(schema.moduleQueryMessages).values({
        queryId: query.id,
        authorId: message.from === 'student' ? studentId : INSTRUCTOR_ID,
        body: message.body,
        createdAt: new Date(
          addDays(startOfToday(), -20).getTime() + index * 3 * 60 * 60 * 1000,
        ),
      });
    }
  }
}

async function printSummary(db: Database, courseId: number): Promise<void> {
  const modules = await db.query.courseModules.findMany({
    where: eq(schema.courseModules.courseId, courseId),
    columns: {
      title: true,
      type: true,
      status: true,
      order: true,
      offerData: true,
    },
  });
  const byStatus = modules
    .filter((row) => row.type === 'regular')
    .reduce<Record<string, number>>((tally, row) => {
      tally[row.status] = (tally[row.status] ?? 0) + 1;
      return tally;
    }, {});
  const byType = modules.reduce<Record<string, number>>((tally, row) => {
    tally[row.type] = (tally[row.type] ?? 0) + 1;
    return tally;
  }, {});
  const byLayout = modules
    .filter((row) => row.offerData?.layout)
    .reduce<Record<string, number>>((tally, row) => {
      const key = `${row.type}/${row.offerData?.layout}`;
      tally[key] = (tally[key] ?? 0) + 1;
      return tally;
    }, {});

  console.log('\nLive-cohort seed complete.\n');
  console.log(`Course id: ${courseId}, slug: ${COURSE_SLUG}`);
  console.log(
    `Price NPR ${COURSE_PRICE} (discounted NPR ${COURSE_DISCOUNTED_PRICE}), classes ${CLASS_START_HOUR}-${CLASS_END_HOUR} Asia/Kathmandu.`,
  );
  console.log(
    `${modules.length} modules, by type: ${Object.entries(byType)
      .map(([type, count]) => `${type} ${count}`)
      .join(', ')}`,
  );
  console.log(
    `             live classes by status: ${Object.entries(byStatus)
      .map(([status, count]) => `${status} ${count}`)
      .join(', ')}`,
  );
  console.log(
    `             slot layouts: ${Object.entries(byLayout)
      .map(([layout, count]) => `${layout} ${count}`)
      .join(', ')}`,
  );
  console.log(
    `${BUNDLES.length} bundles covering every module: ${BUNDLES.map(
      (bundle) => `${bundle.title} NPR ${bundle.price}`,
    ).join(', ')}`,
  );
  console.log(
    `${CURRICULUM.length} sections / ${CURRICULUM.reduce(
      (sum, section) => sum + section.lessons.length,
      0,
    )} lessons, ${COUPONS.length} coupons, ${STUDENTS.length} students.`,
  );
  console.log(`\nStudent logins (password ${STUDENT_PASSWORD}):`);
  console.table(
    STUDENTS.map((student) => ({
      email: student.email,
      access: student.kind,
      status: student.status,
      paid: `NPR ${student.pricePaid}`,
    })),
  );
}

async function main(): Promise<void> {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const db = drizzle(pool, { schema });

  try {
    await assertInstructorExists(db);
    await cleanupPrevious(db);

    const categoryId = await getOrCreateCategory(db);
    const courseId = await seedCourse(db, categoryId);

    await seedCurriculum(db, courseId);
    const moduleIds = await seedModules(db, courseId);
    const bundleIds = await seedBundles(db, courseId, moduleIds);
    const couponIds = await seedCoupons(db, courseId);
    const studentIds = await seedStudents(
      db,
      courseId,
      moduleIds,
      bundleIds,
      couponIds,
    );
    await seedQueries(db, courseId, moduleIds, studentIds);

    await printSummary(db, courseId);
  } finally {
    await pool.end();
  }
}

main().catch((error: unknown) => {
  console.error('Live-cohort seed failed:', error);
  process.exitCode = 1;
});
