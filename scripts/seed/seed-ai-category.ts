import { randomUUID } from 'node:crypto';

import 'dotenv/config';
import { and, eq, inArray } from 'drizzle-orm';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';

import { schema } from '../../src/common/database/schema';
import { buildCredentialAccount } from './seed-helpers';

type Database = NodePgDatabase<typeof schema>;

const INSTRUCTOR_EMAIL = 'ai-instructor@linkingdreams.dev';
const INSTRUCTOR_PASSWORD = 'AiInstructor@123';
const STUDENT_PASSWORD = 'Student@123';
const CATEGORY_SLUG = 'artificial-intelligence';

const STUDENTS = [
  { name: 'Alex Kim', email: 'alex.kim@example.com' },
  { name: 'Priya Sharma', email: 'priya.sharma@example.com' },
  { name: 'Jordan Lee', email: 'jordan.lee@example.com' },
  { name: 'Sofia Garcia', email: 'sofia.garcia@example.com' },
  { name: 'Ethan Brooks', email: 'ethan.brooks@example.com' },
  { name: 'Maria Nguyen', email: 'maria.nguyen@example.com' },
];

const unsplash = (photoId: string) =>
  `https://images.unsplash.com/photo-${photoId}?auto=format&fit=crop&w=1200&q=80`;

const youtube = (id: string) => `https://www.youtube.com/watch?v=${id}`;

interface LessonSeed {
  title: string;
  type: 'video' | 'article';
  videoId?: string;
  videoDuration?: number;
  content?: string;
  isFreePreview?: boolean;
}

interface SectionSeed {
  title: string;
  description: string;
  lessons: LessonSeed[];
}

interface CourseSeed {
  slug: string;
  title: string;
  description: string;
  level: 'beginner' | 'intermediate' | 'advanced';
  thumbnail: string;
  price: string;
  discountedPrice: string | null;
  splitPercentage: string;
  sections: SectionSeed[];
  linkResource: { title: string; url: string };
  pdfResource: { title: string; url: string };
  textResource: { title: string; body: string };
  sectionResource: { title: string; url: string };
  assignment: {
    title: string;
    description: string;
    dueInDays: number;
    maxScore: number;
  };
  quiz: {
    title: string;
    passingScore: number;
    questions: { prompt: string; options: string[]; correctIndex: number }[];
  };
  sessions: { title: string; offsetDays: number; durationMinutes: number }[];
}

const COURSES: CourseSeed[] = [
  {
    slug: 'machine-learning-fundamentals',
    title: 'Machine Learning Fundamentals',
    description:
      'A beginner-friendly introduction to machine learning: core concepts, the standard Python toolchain, and your first end-to-end models, capped off with a hands-on look at reinforcement learning.',
    level: 'beginner',
    thumbnail: unsplash('1555255707-c07966088b7b'),
    price: '49.99',
    discountedPrice: '39.99',
    splitPercentage: '70',
    sections: [
      {
        title: 'Introduction to Machine Learning',
        description:
          'What machine learning is, and the landscape of model types.',
        lessons: [
          {
            title: 'Machine Learning Explained in 100 Seconds',
            type: 'video',
            videoId: 'PeMlggyqz0Y',
            videoDuration: 100,
            isFreePreview: true,
          },
          {
            title: 'All Machine Learning Models Explained in 5 Minutes',
            type: 'video',
            videoId: 'yN7ypxC7838',
            videoDuration: 320,
          },
        ],
      },
      {
        title: 'Hands-on with Python & Data',
        description: 'Applying scikit-learn and pandas to real datasets.',
        lessons: [
          {
            title: 'Python Machine Learning Tutorial (Data Science)',
            type: 'video',
            videoId: '7eh4d6sabA0',
            videoDuration: 8460,
          },
          {
            title:
              'Machine Learning Full Course, Learn Machine Learning 10 Hours',
            type: 'video',
            videoId: 'GwIo3gDZCVQ',
            videoDuration: 36000,
          },
        ],
      },
      {
        title: 'Reinforcement Learning & Wrap-up',
        description:
          'A different paradigm, learning from reward, plus course wrap-up.',
        lessons: [
          {
            title:
              'Reinforcement Learning in 3 Hours | Full Course using Python',
            type: 'video',
            videoId: 'Mut_u40Sqz4',
            videoDuration: 10800,
          },
          {
            title: 'Course Wrap-up & Next Steps',
            type: 'article',
            content:
              '<p>You now know the core ML workflow: framing a problem, choosing a model family, training, and evaluating. Next: pick a Kaggle dataset from the Resources tab and build something end-to-end.</p>',
          },
        ],
      },
    ],
    linkResource: {
      title: 'Scikit-learn Documentation',
      url: 'https://scikit-learn.org/stable/',
    },
    pdfResource: {
      title: 'Stanford CS229 Lecture Notes',
      url: 'https://cs229.stanford.edu/notes2022fall/main_notes.pdf',
    },
    textResource: {
      title: 'Course Syllabus',
      body: '<p>Week 1: ML foundations. Week 2: Python tooling & first models. Week 3: Reinforcement learning & capstone.</p>',
    },
    sectionResource: {
      title: 'Kaggle: Titanic Dataset',
      url: 'https://www.kaggle.com/c/titanic/data',
    },
    assignment: {
      title: 'Build a Linear Regression Model',
      description:
        'Train a linear regression model on the Titanic dataset and submit your notebook (.ipynb or PDF export) along with a short write-up of your feature choices.',
      dueInDays: 14,
      maxScore: 100,
    },
    quiz: {
      title: 'Machine Learning Fundamentals Quiz',
      passingScore: 70,
      questions: [
        {
          prompt: 'Which type of learning uses labeled input/output pairs?',
          options: [
            'Supervised learning',
            'Unsupervised learning',
            'Reinforcement learning',
            'Federated learning',
          ],
          correctIndex: 0,
        },
        {
          prompt: 'What does "overfitting" mean?',
          options: [
            'The model trains too slowly',
            'The model performs well on training data but poorly on new data',
            'The model has too few parameters',
            'The dataset is too large',
          ],
          correctIndex: 1,
        },
        {
          prompt:
            'Which library is most commonly used for classical ML in Python?',
          options: ['TensorFlow', 'React', 'scikit-learn', 'Django'],
          correctIndex: 2,
        },
        {
          prompt:
            'In reinforcement learning, what does an "agent" try to maximize?',
          options: ['Loss', 'Cumulative reward', 'Dataset size', 'Epoch count'],
          correctIndex: 1,
        },
      ],
    },
    sessions: [
      {
        title: 'Live Q&A: Getting Started with ML',
        offsetDays: -7,
        durationMinutes: 60,
      },
      { title: 'Live Q&A: Project Review', offsetDays: 7, durationMinutes: 45 },
    ],
  },
  {
    slug: 'deep-learning-neural-networks',
    title: 'Deep Learning with Neural Networks',
    description:
      'Go from "what is a neuron" to training and evaluating your own networks in TensorFlow, gradient descent, backpropagation, and a survey of where the field stands today.',
    level: 'intermediate',
    thumbnail: unsplash('1485827404703-89b55fcc595e'),
    price: '69.99',
    discountedPrice: '59.99',
    splitPercentage: '70',
    sections: [
      {
        title: 'Neural Network Foundations',
        description: 'The math and intuition behind how networks learn.',
        lessons: [
          {
            title: 'But what is a neural network? | Deep learning chapter 1',
            type: 'video',
            videoId: 'aircAruvnKk',
            videoDuration: 1140,
            isFreePreview: true,
          },
          {
            title:
              'Gradient descent, how neural networks learn | Deep Learning Chapter 2',
            type: 'video',
            videoId: 'IHZwWFHWa-w',
            videoDuration: 1260,
          },
        ],
      },
      {
        title: 'Building Networks From Scratch',
        description: 'Implementing a network by hand, then with TensorFlow.',
        lessons: [
          {
            title: 'Create a Simple Neural Network in Python from Scratch',
            type: 'video',
            videoId: 'kft1AJ9WVDk',
            videoDuration: 1800,
          },
          {
            title:
              'TensorFlow 2.0 Complete Course, Python Neural Networks for Beginners',
            type: 'video',
            videoId: 'tPYj3fFJGjk',
            videoDuration: 25200,
          },
        ],
      },
      {
        title: 'Deep Learning in Practice',
        description: 'Applied patterns and a look at the state of the art.',
        lessons: [
          {
            title: 'Deep Learning Crash Course for Beginners',
            type: 'video',
            videoId: 'VyWAvY2CF9c',
            videoDuration: 5400,
          },
          {
            title: 'Deep Learning State of the Art (2020)',
            type: 'video',
            videoId: '0VH1Lim8gL8',
            videoDuration: 5040,
          },
        ],
      },
    ],
    linkResource: {
      title: 'PyTorch Tutorials',
      url: 'https://pytorch.org/tutorials/',
    },
    pdfResource: {
      title: 'Attention Is All You Need (Transformer paper)',
      url: 'https://arxiv.org/pdf/1706.03762',
    },
    textResource: {
      title: 'Course Syllabus',
      body: '<p>Week 1: Neural network foundations. Week 2: Build from scratch, then in TensorFlow. Week 3: Applied deep learning & current state of the art.</p>',
    },
    sectionResource: {
      title: 'TensorFlow Official Tutorials',
      url: 'https://www.tensorflow.org/tutorials',
    },
    assignment: {
      title: 'Train a CNN Image Classifier',
      description:
        'Train a convolutional neural network on a small image dataset (e.g. CIFAR-10 subset) and submit your training script plus a plot of loss/accuracy over epochs.',
      dueInDays: 21,
      maxScore: 100,
    },
    quiz: {
      title: 'Deep Learning Quiz',
      passingScore: 70,
      questions: [
        {
          prompt: 'What is backpropagation used for?',
          options: [
            'Loading data faster',
            'Computing gradients to update network weights',
            'Compressing model size',
            'Visualizing neurons',
          ],
          correctIndex: 1,
        },
        {
          prompt: 'Which layer type is most associated with image recognition?',
          options: [
            'Recurrent layer',
            'Convolutional layer',
            'Embedding layer',
            'Dropout layer',
          ],
          correctIndex: 1,
        },
        {
          prompt: 'What does a learning rate that is too high typically cause?',
          options: [
            'Faster convergence always',
            'Training loss diverging or oscillating',
            'No effect',
            'Smaller model size',
          ],
          correctIndex: 1,
        },
        {
          prompt: 'Which library provides the Keras high-level API by default?',
          options: ['PyTorch', 'scikit-learn', 'TensorFlow', 'NumPy'],
          correctIndex: 2,
        },
      ],
    },
    sessions: [
      {
        title: 'Live Q&A: Backprop Deep-dive',
        offsetDays: -5,
        durationMinutes: 60,
      },
      {
        title: 'Live Q&A: CNN Project Review',
        offsetDays: 9,
        durationMinutes: 60,
      },
    ],
  },
  {
    slug: 'generative-ai-llms',
    title: 'Generative AI & Large Language Models',
    description:
      'How transformers and large language models actually work, why the field moved so fast, and a capstone project building your own AI assistant.',
    level: 'advanced',
    thumbnail: unsplash('1573164713988-8665fc963095'),
    price: '89.99',
    discountedPrice: null,
    splitPercentage: '65',
    sections: [
      {
        title: 'How LLMs Work',
        description:
          'The transformer architecture and what "large" language models actually are.',
        lessons: [
          {
            title:
              'Transformers, the tech behind LLMs | Deep Learning Chapter 5',
            type: 'video',
            videoId: 'wjZofJX0v4M',
            videoDuration: 1320,
            isFreePreview: true,
          },
          {
            title: '[1hr Talk] Intro to Large Language Models',
            type: 'video',
            videoId: 'zjkBMFhNj_g',
            videoDuration: 3600,
          },
        ],
      },
      {
        title: 'The Bigger Picture',
        description:
          'Interpretability, limitations, and the broader AI landscape.',
        lessons: [
          {
            title: "The People Who Built AI Can't Explain It",
            type: 'video',
            videoId: 'R9OHn5ZF4Uo',
            videoDuration: 1080,
          },
          {
            title:
              'Artificial Intelligence Full Course | AI Tutorial for Beginners',
            type: 'video',
            videoId: 'JMUxmLyrhSk',
            videoDuration: 36000,
          },
        ],
      },
      {
        title: 'Capstone Project',
        description:
          'Put it together: design and prompt-engineer your own assistant.',
        lessons: [
          {
            title: 'Capstone: Build Your Own AI Assistant',
            type: 'article',
            content:
              '<p>Using the OpenAI API (or an open-source model of your choice), design a system prompt and a small set of few-shot examples for a domain-specific assistant. Submit your prompt design as the course assignment.</p>',
          },
        ],
      },
    ],
    linkResource: {
      title: 'Hugging Face Transformers Docs',
      url: 'https://huggingface.co/docs/transformers/index',
    },
    pdfResource: {
      title: 'Attention Is All You Need (Transformer paper)',
      url: 'https://arxiv.org/pdf/1706.03762',
    },
    textResource: {
      title: 'Course Syllabus',
      body: '<p>Week 1: Transformer architecture & LLM basics. Week 2: Interpretability & the wider AI landscape. Week 3: Capstone, build your own assistant.</p>',
    },
    sectionResource: {
      title: 'OpenAI Prompt Engineering Guide',
      url: 'https://platform.openai.com/docs/guides/prompt-engineering',
    },
    assignment: {
      title: 'Prompt-Engineer a Mini Chatbot',
      description:
        'Design a system prompt and few-shot examples for a domain-specific assistant (e.g. a study buddy or recipe helper). Submit your prompt design document.',
      dueInDays: 21,
      maxScore: 100,
    },
    quiz: {
      title: 'Generative AI & LLMs Quiz',
      passingScore: 70,
      questions: [
        {
          prompt:
            'What architecture underlies most modern large language models?',
          options: [
            'Convolutional networks',
            'Transformers',
            'Decision trees',
            'Support vector machines',
          ],
          correctIndex: 1,
        },
        {
          prompt: 'What is "few-shot prompting"?',
          options: [
            'Training a model from scratch with few examples',
            'Giving the model a handful of examples in the prompt itself',
            'Reducing the model size',
            'Running inference on a small GPU',
          ],
          correctIndex: 1,
        },
        {
          prompt:
            'What mechanism lets transformers weigh relationships between all tokens in a sequence?',
          options: [
            'Self-attention',
            'Max pooling',
            'Batch normalization',
            'Dropout',
          ],
          correctIndex: 0,
        },
        {
          prompt:
            'What is a common risk of large language models mentioned in interpretability discussions?',
          options: [
            'They are too slow to ever be useful',
            'Their internal reasoning is often not fully understood, even by their creators',
            'They cannot process text',
            'They require no training data',
          ],
          correctIndex: 1,
        },
      ],
    },
    sessions: [
      {
        title: 'Live Q&A: Transformers Explained',
        offsetDays: -3,
        durationMinutes: 60,
      },
      {
        title: 'Live Q&A: Capstone Showcase',
        offsetDays: 12,
        durationMinutes: 90,
      },
    ],
  },
];

const now = () => new Date();
const daysFromNow = (offset: number) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return d;
};

async function cleanupPrevious(db: Database): Promise<void> {
  console.log('Cleaning up any previously seeded AI-category data...');

  const emails = [INSTRUCTOR_EMAIL, ...STUDENTS.map((s) => s.email)];
  const users = await db.query.user.findMany({
    where: inArray(schema.user.email, emails),
    columns: { id: true, email: true },
  });
  if (users.length === 0) return;

  const instructor = users.find((u) => u.email === INSTRUCTOR_EMAIL);

  if (instructor) {
    const courses = await db.query.courses.findMany({
      where: eq(schema.courses.teacherId, instructor.id),
      columns: { id: true },
    });
    const courseIds = courses.map((c) => c.id);
    if (courseIds.length > 0) {
      const resources = await db.query.courseResources.findMany({
        where: inArray(schema.courseResources.courseId, courseIds),
        columns: { id: true },
      });
      const resourceIds = resources.map((r) => r.id);
      if (resourceIds.length > 0) {
        const submissions = await db.query.resourceSubmissions.findMany({
          where: inArray(schema.resourceSubmissions.resourceId, resourceIds),
          columns: { id: true },
        });
        const submissionIds = submissions.map((s) => s.id);
        if (submissionIds.length > 0) {
          await db
            .delete(schema.documents)
            .where(
              and(
                eq(schema.documents.ownerType, 'submission'),
                inArray(schema.documents.ownerId, submissionIds),
              ),
            );
        }
        await db
          .delete(schema.documents)
          .where(
            and(
              eq(schema.documents.ownerType, 'resource'),
              inArray(schema.documents.ownerId, resourceIds),
            ),
          );
      }

      const assignments = await db.query.assignments.findMany({
        where: inArray(schema.assignments.courseId, courseIds),
        columns: { id: true },
      });
      const assignmentIds = assignments.map((a) => a.id);
      if (assignmentIds.length > 0) {
        const assignmentSubmissions =
          await db.query.assignmentSubmissions.findMany({
            where: inArray(
              schema.assignmentSubmissions.assignmentId,
              assignmentIds,
            ),
            columns: { id: true },
          });
        const assignmentSubmissionIds = assignmentSubmissions.map((s) => s.id);
        if (assignmentSubmissionIds.length > 0) {
          await db
            .delete(schema.documents)
            .where(
              and(
                eq(schema.documents.ownerType, 'submission'),
                inArray(schema.documents.ownerId, assignmentSubmissionIds),
              ),
            );
        }
        await db
          .delete(schema.documents)
          .where(
            and(
              eq(schema.documents.ownerType, 'assignment'),
              inArray(schema.documents.ownerId, assignmentIds),
            ),
          );
      }
    }
  }

  let orgIdToDelete: string | undefined;
  if (instructor) {
    const membership = await db.query.member.findFirst({
      where: eq(schema.member.userId, instructor.id),
      columns: { organizationId: true },
    });
    orgIdToDelete = membership?.organizationId;
  }

  await db.delete(schema.user).where(
    inArray(
      schema.user.id,
      users.map((u) => u.id),
    ),
  );

  if (orgIdToDelete) {
    await db
      .delete(schema.organization)
      .where(eq(schema.organization.id, orgIdToDelete));
  }

  await db
    .delete(schema.categories)
    .where(eq(schema.categories.slug, CATEGORY_SLUG));
}

async function seedCategory(db: Database): Promise<number> {
  const [category] = await db
    .insert(schema.categories)
    .values({
      slug: CATEGORY_SLUG,
      title: 'Artificial Intelligence',
      description:
        'Machine learning, deep learning, and generative AI courses, from first principles to building your own models.',
      thumbnail: unsplash('1518770660439-4636190af475'),
    })
    .returning();
  return category.id;
}

async function seedInstructor(db: Database): Promise<string> {
  const userId = randomUUID();
  const timestamp = now();

  await db.insert(schema.user).values({
    id: userId,
    name: 'Dr. Maya Chen',
    email: INSTRUCTOR_EMAIL,
    emailVerified: true,
    role: 'instructor',
    accountType: 'instructor',
    bio: 'AI researcher and educator with 10+ years building and teaching machine learning systems.',
    phoneNumber: '+1-555-0142',
    createdAt: timestamp,
    updatedAt: timestamp,
  });
  await db
    .insert(schema.account)
    .values(await buildCredentialAccount(userId, INSTRUCTOR_PASSWORD));

  await db.insert(schema.instructorProfiles).values({
    userId,
    bio: 'AI researcher and educator with 10+ years building and teaching machine learning systems.',
    qualifications:
      'PhD in Computer Science (Machine Learning), Stanford University',
    expertiseAreas:
      'Machine Learning, Deep Learning, Natural Language Processing',
    yearsOfExperience: 10,
    phoneNumber: '+1-555-0142',
    verificationStatus: 'approved',
    verifiedAt: timestamp,
  });

  return userId;
}

async function seedStudents(db: Database): Promise<string[]> {
  const ids: string[] = [];
  for (const student of STUDENTS) {
    const userId = randomUUID();
    const timestamp = now();
    await db.insert(schema.user).values({
      id: userId,
      name: student.name,
      email: student.email,
      emailVerified: true,
      role: 'user',
      createdAt: timestamp,
      updatedAt: timestamp,
    });
    await db
      .insert(schema.account)
      .values(await buildCredentialAccount(userId, STUDENT_PASSWORD));
    ids.push(userId);
  }
  return ids;
}

async function seedCourse(
  db: Database,
  data: CourseSeed,
  teacherId: string,
  categoryId: number,
  students: string[],
): Promise<void> {
  console.log(`  Seeding course: ${data.title}`);

  const [course] = await db
    .insert(schema.courses)
    .values({
      slug: data.slug,
      title: data.title,
      description: data.description,
      thumbnail: data.thumbnail,
      isFree: false,
      isPublished: true,
      status: 'reviewed',
      splitPercentage: data.splitPercentage,
      price: data.price,
      discountedPrice: data.discountedPrice,
      categoryId,
      isFeatured: true,
      level: data.level,
      type: 'online',
      teacherId,
    })
    .returning();

  const sectionRows: (typeof schema.sections.$inferSelect)[] = [];
  const lessonRows: (typeof schema.lessons.$inferSelect)[] = [];
  for (let si = 0; si < data.sections.length; si++) {
    const s = data.sections[si];
    const [section] = await db
      .insert(schema.sections)
      .values({
        courseId: course.id,
        slug: `section-${si + 1}`,
        title: s.title,
        description: s.description,
        order: si,
        isFree: si === 0,
        isPublished: true,
      })
      .returning();
    sectionRows.push(section);

    for (let li = 0; li < s.lessons.length; li++) {
      const l = s.lessons[li];
      const [lesson] = await db
        .insert(schema.lessons)
        .values({
          sectionId: section.id,
          slug: `lesson-${li + 1}`,
          title: l.title,
          type: l.type,
          videoUrl: l.videoId ? youtube(l.videoId) : null,
          videoDuration: l.videoDuration,
          content: l.content,
          order: li,
          isFreePreview: l.isFreePreview ?? false,
          isPublished: true,
        })
        .returning();
      lessonRows.push(lesson);
    }
  }
  const firstLesson = lessonRows[0];
  const firstSectionLesson = lessonRows.find(
    (l) => l.sectionId === sectionRows[0].id,
  )!;

  const [linkResource] = await db
    .insert(schema.courseResources)
    .values({
      courseId: course.id,
      sectionId: firstLesson.sectionId,
      lessonId: firstLesson.id,
      scope: 'lesson',
      type: 'link',
      title: data.linkResource.title,
      url: data.linkResource.url,
      isFree: true,
      order: 0,
    })
    .returning();
  void linkResource;

  const [pdfResource] = await db
    .insert(schema.courseResources)
    .values({
      courseId: course.id,
      sectionId: firstLesson.sectionId,
      lessonId: firstLesson.id,
      scope: 'lesson',
      type: 'pdf',
      title: data.pdfResource.title,
      isFree: false,
      order: 1,
    })
    .returning();
  await db.insert(schema.documents).values({
    ownerType: 'resource',
    ownerId: pdfResource.id,
    files: [
      { id: randomUUID(), url: data.pdfResource.url, cloudinaryPublicId: null },
    ],
  });

  await db.insert(schema.courseResources).values({
    courseId: course.id,
    sectionId: firstLesson.sectionId,
    lessonId: firstLesson.id,
    scope: 'lesson',
    type: 'text',
    title: data.textResource.title,
    metadata: { body: data.textResource.body },
    isFree: true,
    order: 2,
  });

  await db.insert(schema.courseResources).values({
    courseId: course.id,
    sectionId: firstSectionLesson.sectionId,
    lessonId: firstSectionLesson.id,
    scope: 'lesson',
    type: 'link',
    title: data.sectionResource.title,
    url: data.sectionResource.url,
    isFree: false,
    order: 0,
  });

  const [assignment] = await db
    .insert(schema.assignments)
    .values({
      courseId: course.id,
      sectionId: firstLesson.sectionId,
      lessonId: firstLesson.id,
      title: data.assignment.title,
      description: data.assignment.description,
      dueAt: daysFromNow(data.assignment.dueInDays),
      maxScore: data.assignment.maxScore,
      order: 0,
    })
    .returning();

  const [quiz] = await db
    .insert(schema.quizzes)
    .values({
      courseId: course.id,
      title: data.quiz.title,
      passingScore: data.quiz.passingScore,
      isPublished: true,
    })
    .returning();

  for (let qi = 0; qi < data.quiz.questions.length; qi++) {
    const q = data.quiz.questions[qi];
    const [question] = await db
      .insert(schema.quizQuestions)
      .values({ quizId: quiz.id, prompt: q.prompt, points: 1, order: qi })
      .returning();

    for (let oi = 0; oi < q.options.length; oi++) {
      await db.insert(schema.quizOptions).values({
        questionId: question.id,
        text: q.options[oi],
        isCorrect: oi === q.correctIndex,
        order: oi,
      });
    }
  }

  const enrolledStudents = students.slice(0, 5);
  for (let i = 0; i < enrolledStudents.length; i++) {
    await db.insert(schema.enrollments).values({
      studentId: enrolledStudents[i],
      courseId: course.id,
      status: 'active',
      accessType: 'full',
      pricePaid: data.discountedPrice ?? data.price,
      crn: i + 1,
    });
  }

  if (enrolledStudents.length >= 2) {
    const [gradedDoc] = await db
      .insert(schema.documents)
      .values({
        ownerType: 'submission',
        ownerId: 0,
        files: [
          {
            id: randomUUID(),
            url: 'https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf',
            cloudinaryPublicId: null,
          },
        ],
      })
      .returning();
    const [gradedSubmission] = await db
      .insert(schema.assignmentSubmissions)
      .values({
        assignmentId: assignment.id,
        studentId: enrolledStudents[0],
        documentId: gradedDoc.id,
        status: 'graded',
        score: '92',
        gradedAt: now(),
        gradedById: teacherId,
        metadata: {
          feedback:
            'Solid work, clean feature engineering and a well-reasoned write-up.',
        },
      })
      .returning();
    await db
      .update(schema.documents)
      .set({ ownerId: gradedSubmission.id })
      .where(eq(schema.documents.id, gradedDoc.id));

    const [pendingDoc] = await db
      .insert(schema.documents)
      .values({
        ownerType: 'submission',
        ownerId: 0,
        files: [
          {
            id: randomUUID(),
            url: 'https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf',
            cloudinaryPublicId: null,
          },
        ],
      })
      .returning();
    const [pendingSubmission] = await db
      .insert(schema.assignmentSubmissions)
      .values({
        assignmentId: assignment.id,
        studentId: enrolledStudents[1],
        documentId: pendingDoc.id,
        status: 'submitted',
      })
      .returning();
    await db
      .update(schema.documents)
      .set({ ownerId: pendingSubmission.id })
      .where(eq(schema.documents.id, pendingDoc.id));
  }

  if (enrolledStudents.length > 0) {
    await db.insert(schema.courseResources).values({
      courseId: course.id,
      sectionId: firstLesson.sectionId,
      lessonId: firstLesson.id,
      studentId: enrolledStudents[0],
      scope: 'student',
      type: 'text',
      title: 'Personalized Study Note',
      metadata: {
        body: `<p>Great progress so far, focus your review time on the "${data.sections[0].title}" section before the next live session.</p>`,
      },
      isFree: true,
      order: 0,
    });
  }

  const allQuestions = await db.query.quizQuestions.findMany({
    where: eq(schema.quizQuestions.quizId, quiz.id),
    with: { options: true },
  });
  const correctAnswers: Record<string, number> = {};
  for (const q of allQuestions) {
    const correct = q.options.find((o) => o.isCorrect);
    if (correct) correctAnswers[q.id] = correct.id;
  }
  if (enrolledStudents.length > 0) {
    await db.insert(schema.quizAttempts).values({
      quizId: quiz.id,
      studentId: enrolledStudents[0],
      score: 100,
      passed: true,
      answers: correctAnswers,
    });
  }
  if (enrolledStudents.length > 1) {
    const wrongAnswers = { ...correctAnswers };
    const firstKey = Object.keys(wrongAnswers)[0];
    if (firstKey) wrongAnswers[firstKey] = -1;
    await db.insert(schema.quizAttempts).values({
      quizId: quiz.id,
      studentId: enrolledStudents[1],
      score: 75,
      passed: true,
      answers: wrongAnswers,
    });
  }

  for (let si = 0; si < data.sessions.length; si++) {
    const s = data.sessions[si];
    const [session] = await db
      .insert(schema.classSessions)
      .values({
        courseId: course.id,
        title: s.title,
        scheduledAt: daysFromNow(s.offsetDays),
        durationMinutes: s.durationMinutes,
        meetingUrl: 'https://meet.google.com/abc-defg-hij',
      })
      .returning();

    if (s.offsetDays < 0) {
      const statuses: ('present' | 'absent' | 'late')[] = [
        'present',
        'present',
        'late',
        'absent',
        'present',
      ];
      for (let i = 0; i < enrolledStudents.length; i++) {
        await db.insert(schema.attendanceRecords).values({
          sessionId: session.id,
          studentId: enrolledStudents[i],
          status: statuses[i % statuses.length],
          markedById: teacherId,
        });
      }
    }
  }
}

function printSummary(instructorId: string): void {
  console.log('\nAI category seed complete.\n');
  console.table([
    {
      role: 'instructor',
      email: INSTRUCTOR_EMAIL,
      password: INSTRUCTOR_PASSWORD,
    },
    ...STUDENTS.map((s) => ({
      role: 'student',
      email: s.email,
      password: STUDENT_PASSWORD,
    })),
  ]);
  console.log(`\nInstructor userId: ${instructorId}`);
  console.log(
    `Seeded ${COURSES.length} courses under the "Artificial Intelligence" category.\n`,
  );
}

async function main(): Promise<void> {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const db = drizzle(pool, { schema });

  try {
    await cleanupPrevious(db);

    const categoryId = await seedCategory(db);
    const instructorId = await seedInstructor(db);
    const studentIds = await seedStudents(db);

    for (const course of COURSES) {
      await seedCourse(db, course, instructorId, categoryId, studentIds);
    }

    printSummary(instructorId);
  } finally {
    await pool.end();
  }
}

main().catch((error: unknown) => {
  console.error('AI category seed failed:', error);
  process.exitCode = 1;
});
