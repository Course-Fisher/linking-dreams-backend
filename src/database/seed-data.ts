export type CourseLevel = 'beginner' | 'intermediate' | 'advanced';
export type LessonKind = 'video' | 'article';

export interface CategorySeed {
  slug: string;
  title: string;
  description: string;
}

export const CATEGORIES: CategorySeed[] = [
  {
    slug: 'web-development',
    title: 'Web Development',
    description: 'Build modern websites and web applications.',
  },
  {
    slug: 'design',
    title: 'Design',
    description: 'UI/UX and graphic design fundamentals.',
  },
  {
    slug: 'business',
    title: 'Business',
    description: 'Entrepreneurship, management, and marketing strategy.',
  },
  {
    slug: 'data-science',
    title: 'Data Science',
    description: 'Data analysis, statistics, and machine learning.',
  },
  {
    slug: 'marketing',
    title: 'Marketing',
    description: 'Digital marketing, SEO, and growth strategy.',
  },
];

export interface PersonSeed {
  name: string;
  email: string;
}

export const INSTRUCTORS: PersonSeed[] = [
  { name: 'Ava Thompson', email: 'instructor1@example.com' },
  { name: 'Liam Carter', email: 'instructor2@example.com' },
  { name: 'Maya Patel', email: 'instructor3@example.com' },
];

export const STUDENTS: PersonSeed[] = [
  { name: 'Noah Wilson', email: 'student1@example.com' },
  { name: 'Olivia Brown', email: 'student2@example.com' },
  { name: 'Ethan Davis', email: 'student3@example.com' },
  { name: 'Sophia Martinez', email: 'student4@example.com' },
  { name: 'Lucas Garcia', email: 'student5@example.com' },
];

export interface LessonSeed {
  slug: string;
  title: string;
  type: LessonKind;
  videoUrl: string | null;
  videoDuration: number | null;
  content: string | null;
  isFreePreview: boolean;
}

export interface SectionSeed {
  slug: string;
  title: string;
  lessons: LessonSeed[];
}

export interface ResourceSeed {
  title: string;
  url: string;
  description: string;
}

export interface AnnouncementSeed {
  title: string;
  content: string;
}

export interface CourseSeed {
  slug: string;
  title: string;
  description: string;
  categorySlug: string;
  instructorEmail: string;
  isFree: boolean;
  price: string | null;
  discountedPrice: string | null;
  level: CourseLevel;
  sections: SectionSeed[];
  resources: ResourceSeed[];
  announcements: AnnouncementSeed[];
}

function buildLesson(
  slug: string,
  title: string,
  options: { type?: LessonKind; isFreePreview?: boolean } = {},
): LessonSeed {
  const type = options.type ?? 'video';
  return {
    slug,
    title,
    type,
    videoUrl:
      type === 'video' ? `https://cdn.example.com/lessons/${slug}.mp4` : null,
    videoDuration: type === 'video' ? 600 : null,
    content:
      type === 'article'
        ? `${title} walks through the key concepts with examples and exercises.`
        : null,
    isFreePreview: options.isFreePreview ?? false,
  };
}

function buildSection(
  slug: string,
  title: string,
  lessonTitles: [string, string][],
): SectionSeed {
  return {
    slug,
    title,
    lessons: lessonTitles.map(([lessonSlug, lessonTitle], index) =>
      buildLesson(lessonSlug, lessonTitle, {
        type: index === lessonTitles.length - 1 ? 'article' : 'video',
        isFreePreview: index === 0,
      }),
    ),
  };
}

function buildResources(courseSlug: string): ResourceSeed[] {
  return [
    {
      title: 'Course Slides',
      url: `https://cdn.example.com/resources/${courseSlug}-slides.pdf`,
      description: 'Slide deck covering all lessons.',
    },
    {
      title: 'Resource Pack',
      url: `https://cdn.example.com/resources/${courseSlug}-pack.zip`,
      description: 'Supplementary exercises and source files.',
    },
  ];
}

function buildAnnouncements(): AnnouncementSeed[] {
  return [
    {
      title: 'Welcome to the course!',
      content:
        'Glad to have you here, check the first section to get started.',
    },
    {
      title: 'New content added',
      content: 'We added bonus material to the final section.',
    },
  ];
}

export const COURSES: CourseSeed[] = [
  {
    slug: 'complete-web-development-bootcamp',
    title: 'Complete Web Development Bootcamp',
    description:
      'Go from zero to building full websites with HTML, CSS, and JavaScript.',
    categorySlug: 'web-development',
    instructorEmail: 'instructor1@example.com',
    isFree: false,
    price: '49.99',
    discountedPrice: '39.99',
    level: 'beginner',
    sections: [
      buildSection('foundations', 'Foundations', [
        ['html-basics', 'HTML Basics'],
        ['css-fundamentals', 'CSS Fundamentals'],
        ['javascript-essentials', 'JavaScript Essentials'],
        ['responsive-design', 'Responsive Design'],
      ]),
      buildSection('building-projects', 'Building Projects', [
        ['portfolio-site', 'Building a Portfolio Site'],
        ['todo-app', 'Building a To-Do App'],
        ['wrap-up', 'Course Wrap-Up'],
      ]),
    ],
    resources: buildResources('complete-web-development-bootcamp'),
    announcements: buildAnnouncements(),
  },
  {
    slug: 'advanced-react-patterns',
    title: 'Advanced React Patterns',
    description:
      'Level up your React skills with advanced composition and state patterns.',
    categorySlug: 'web-development',
    instructorEmail: 'instructor1@example.com',
    isFree: false,
    price: '59.99',
    discountedPrice: '49.99',
    level: 'advanced',
    sections: [
      buildSection('core-patterns', 'Core Patterns', [
        ['compound-components', 'Compound Components'],
        ['render-props', 'Render Props'],
        ['custom-hooks', 'Custom Hooks'],
        ['performance-tuning', 'Performance Tuning'],
      ]),
      buildSection('state-management', 'State Management', [
        ['context-api', 'Context API Deep Dive'],
        ['state-machines', 'State Machines'],
        ['wrap-up', 'Course Wrap-Up'],
      ]),
    ],
    resources: buildResources('advanced-react-patterns'),
    announcements: buildAnnouncements(),
  },
  {
    slug: 'ui-ux-design-fundamentals',
    title: 'UI/UX Design Fundamentals',
    description:
      'Learn the core principles behind usable, beautiful digital products.',
    categorySlug: 'design',
    instructorEmail: 'instructor2@example.com',
    isFree: true,
    price: null,
    discountedPrice: null,
    level: 'beginner',
    sections: [
      buildSection('design-thinking', 'Design Thinking', [
        ['intro-to-design-thinking', 'Intro to Design Thinking'],
        ['user-research', 'User Research Basics'],
        ['wireframing', 'Wireframing'],
        ['prototyping', 'Prototyping Tools'],
      ]),
      buildSection('visual-design', 'Visual Design', [
        ['color-theory', 'Color Theory'],
        ['typography', 'Typography Essentials'],
        ['wrap-up', 'Course Wrap-Up'],
      ]),
    ],
    resources: buildResources('ui-ux-design-fundamentals'),
    announcements: buildAnnouncements(),
  },
  {
    slug: 'business-strategy-for-startups',
    title: 'Business Strategy for Startups',
    description:
      'Build a defensible business model and plan for sustainable growth.',
    categorySlug: 'business',
    instructorEmail: 'instructor2@example.com',
    isFree: false,
    price: '39.99',
    discountedPrice: null,
    level: 'intermediate',
    sections: [
      buildSection('foundations', 'Foundations', [
        ['business-models', 'Business Models'],
        ['market-analysis', 'Market Analysis'],
        ['competitive-strategy', 'Competitive Strategy'],
        ['pitching-investors', 'Pitching Investors'],
      ]),
      buildSection('growth', 'Growth', [
        ['scaling-operations', 'Scaling Operations'],
        ['financial-planning', 'Financial Planning'],
        ['wrap-up', 'Course Wrap-Up'],
      ]),
    ],
    resources: buildResources('business-strategy-for-startups'),
    announcements: buildAnnouncements(),
  },
  {
    slug: 'data-science-with-python',
    title: 'Data Science with Python',
    description:
      'Analyze and visualize real-world data using the Python data stack.',
    categorySlug: 'data-science',
    instructorEmail: 'instructor3@example.com',
    isFree: false,
    price: '69.99',
    discountedPrice: '54.99',
    level: 'intermediate',
    sections: [
      buildSection('python-for-data', 'Python for Data', [
        ['python-basics', 'Python Basics for Data'],
        ['pandas-essentials', 'Pandas Essentials'],
        ['data-visualization', 'Data Visualization'],
        ['numpy-deep-dive', 'NumPy Deep Dive'],
      ]),
      buildSection('machine-learning', 'Machine Learning', [
        ['intro-to-ml', 'Intro to Machine Learning'],
        ['model-evaluation', 'Model Evaluation'],
        ['wrap-up', 'Course Wrap-Up'],
      ]),
    ],
    resources: buildResources('data-science-with-python'),
    announcements: buildAnnouncements(),
  },
  {
    slug: 'digital-marketing-mastery',
    title: 'Digital Marketing Mastery',
    description:
      'Plan, run, and measure marketing campaigns across digital channels.',
    categorySlug: 'marketing',
    instructorEmail: 'instructor3@example.com',
    isFree: true,
    price: null,
    discountedPrice: null,
    level: 'beginner',
    sections: [
      buildSection('foundations', 'Foundations', [
        ['marketing-fundamentals', 'Marketing Fundamentals'],
        ['seo-basics', 'SEO Basics'],
        ['content-strategy', 'Content Strategy'],
        ['social-media-marketing', 'Social Media Marketing'],
      ]),
      buildSection('analytics', 'Analytics', [
        ['campaign-analytics', 'Campaign Analytics'],
        ['ab-testing', 'A/B Testing'],
        ['wrap-up', 'Course Wrap-Up'],
      ]),
    ],
    resources: buildResources('digital-marketing-mastery'),
    announcements: buildAnnouncements(),
  },
];

export interface BannerSeed {
  title: string;
  imageUrl: string;
  linkUrl: string | null;
  category: string | null;
  order: number;
  isPublished: boolean;
}

export const BANNERS: BannerSeed[] = [
  {
    title: 'New Year, New Skills',
    imageUrl: 'https://cdn.example.com/banners/new-year.jpg',
    linkUrl: '/courses',
    category: 'promo',
    order: 0,
    isPublished: true,
  },
  {
    title: 'Web Development Sale',
    imageUrl: 'https://cdn.example.com/banners/web-dev-sale.jpg',
    linkUrl: '/courses?category=web-development',
    category: 'sale',
    order: 1,
    isPublished: true,
  },
  {
    title: 'Become an Instructor',
    imageUrl: 'https://cdn.example.com/banners/become-instructor.jpg',
    linkUrl: '/instructor/onboarding',
    category: 'instructor',
    order: 2,
    isPublished: true,
  },
];
