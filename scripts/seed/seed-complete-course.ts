import { randomUUID } from 'node:crypto';

import 'dotenv/config';
import { and, eq, inArray } from 'drizzle-orm';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';

import { schema } from '../../src/common/database/schema';

type Database = NodePgDatabase<typeof schema>;

const INSTRUCTOR_ID =
  process.env.SEED_INSTRUCTOR_ID ?? 'jR4JL9s0r6pOC601ZEauQnsuTD85anJd';

const CATEGORY_SLUG = 'data-science';
const COURSE_SLUG = 'python-for-data-science-and-machine-learning';

const unsplash = (photoId: string) =>
  `https://images.unsplash.com/photo-${photoId}?auto=format&fit=crop&w=1200&q=80`;
const youtube = (id: string) => `https://www.youtube.com/watch?v=${id}`;

const now = () => new Date();
const daysFromNow = (offset: number) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return d;
};

interface ModuleSeed {
  title: string;
  description: string;
  offsetDays: number;
  videoId: string;
  reference: { title: string; url: string; type: 'pdf' | 'link' };
  officialDocs: { title: string; url: string };
  note: { title: string; content: string };
  assignment: { title: string; description: string; maxScore: number };
  announcement: { title: string; content: string };
  image?: { title: string; photoId: string };
}

const tutorialspoint = (path: string) =>
  `https://www.tutorialspoint.com/${path}`;

const MODULES: ModuleSeed[] = [
  {
    title: 'Python Programming Fundamentals',
    description:
      'Variables, data types, control flow, functions and the standard-library essentials, the Python foundation everything else in this course builds on.',
    offsetDays: -70,
    videoId: 'rfscVS0vtbw',
    reference: {
      title: 'Python Tutorial (TutorialsPoint PDF)',
      url: tutorialspoint('python/python_tutorial.pdf'),
      type: 'pdf',
    },
    officialDocs: {
      title: 'Python Docs: The Tutorial',
      url: 'https://docs.python.org/3/tutorial/',
    },
    note: {
      title: 'Comprehensions over loops',
      content:
        "<p>A comprehension like <code>[x**2 for x in nums if x % 2 == 0]</code> isn't just shorter than the equivalent <code>for</code> loop, it also runs faster, since the loop executes in C rather than bytecode-by-bytecode. Reach for one whenever you're building a new list, dict or set from an existing iterable.</p>",
    },
    assignment: {
      title: 'Build a Command-Line Grade Calculator',
      description:
        'Write a script that reads student scores from a file, computes mean/median/highest/lowest, and prints a formatted report. Submit the .py file plus a sample input/output pair.',
      maxScore: 100,
    },
    announcement: {
      title: 'Recording is up',
      content:
        "This week's recording and the Python reference PDF are both posted below. The grade-calculator assignment is due before next week's class.",
    },
    image: {
      title: 'Python code on screen (reference photo)',
      photoId: 'ieic5Tq8YMk',
    },
  },
  {
    title: 'SQL for Data Analysis',
    description:
      'Relational thinking, SELECT/JOIN/GROUP BY, and writing queries that answer a real business question instead of just returning rows.',
    offsetDays: -63,
    videoId: '7mz73uXD9DA',
    reference: {
      title: 'SQL Tutorial (TutorialsPoint PDF)',
      url: tutorialspoint('sql/sql_tutorial.pdf'),
      type: 'pdf',
    },
    officialDocs: {
      title: 'PostgreSQL Tutorial',
      url: 'https://www.postgresql.org/docs/current/tutorial-sql.html',
    },
    note: {
      title: 'JOIN before WHERE, mentally',
      content:
        '<p>Read a query as: build the joined table first, then filter with <code>WHERE</code>, then <code>GROUP BY</code>, then <code>HAVING</code> on the aggregates. Most "my JOIN is duplicating rows" bugs disappear once you trace the intermediate table that order produces, before any filtering happens.</p>',
    },
    assignment: {
      title: 'Query an E-Commerce Dataset',
      description:
        'Given orders/customers/products tables, write 10 queries answering questions like "top 5 customers by spend" and "products never ordered together". Submit the .sql file.',
      maxScore: 100,
    },
    announcement: {
      title: 'Dataset link posted',
      content:
        "The e-commerce dataset (schema + seed data) for this week's assignment is linked below, alongside the recording.",
    },
  },
  {
    title: 'NumPy, Pandas & Data Visualization',
    description:
      'Vectorized arrays with NumPy, DataFrames with Pandas, and turning both into charts that actually communicate, with Matplotlib and Seaborn.',
    offsetDays: -56,
    videoId: 'r-uOLxNrNk8',
    reference: {
      title: 'NumPy Tutorial (TutorialsPoint PDF)',
      url: tutorialspoint('numpy/numpy_tutorial.pdf'),
      type: 'pdf',
    },
    officialDocs: {
      title: 'Pandas User Guide',
      url: 'https://pandas.pydata.org/docs/user_guide/index.html',
    },
    note: {
      title: 'Vectorize before you loop',
      content:
        "<p>A Python <code>for</code> loop over a Pandas column is almost always the wrong tool, <code>df['col'].apply(fn)</code> is fine for a quick one-off, but a vectorized expression like <code>df['a'] + df['b']</code> or <code>np.where(cond, x, y)</code> runs in compiled C and scales to millions of rows the loop never will.</p>",
    },
    assignment: {
      title: 'Analyze a Retail Sales Dataset',
      description:
        'Load a CSV of retail transactions with Pandas, compute monthly revenue and top categories, and produce three charts (a line, a bar and a heatmap) with Matplotlib/Seaborn. Submit the notebook.',
      maxScore: 100,
    },
    announcement: {
      title: 'Notebook + dataset posted',
      content:
        "This week's starter notebook and the sales dataset are linked below, the assignment builds directly on top of both.",
    },
  },
  {
    title: 'Data Cleaning & Exploratory Data Analysis',
    description:
      'Messy real-world data, missing values, duplicates, inconsistent types, and the systematic EDA process that turns a raw CSV into a dataset you can trust.',
    offsetDays: -49,
    videoId: 'gtjxAH8uaP0',
    reference: {
      title: 'Pandas Tutorial (TutorialsPoint PDF)',
      url: tutorialspoint('python_pandas/python_pandas_tutorial.pdf'),
      type: 'pdf',
    },
    officialDocs: {
      title: 'Pandas: Working with missing data',
      url: 'https://pandas.pydata.org/docs/user_guide/missing_data.html',
    },
    note: {
      title: "Missing isn't always missing at random",
      content:
        "<p>Before dropping or imputing a null, ask why it's null. A survey skip-question and a sensor that failed to report both show up as <code>NaN</code>, but the right fix is completely different, one might be a legitimate zero, the other a row you should exclude entirely.</p>",
    },
    assignment: {
      title: 'Clean and Profile a Messy Dataset',
      description:
        'Given a deliberately messy CSV (missing values, mixed types, duplicate rows), clean it and write a short EDA report: distributions, correlations, and anything suspicious you found. Submit the notebook and report.',
      maxScore: 100,
    },
    announcement: {
      title: 'Messy dataset released',
      content:
        "This week's dataset was intentionally broken in several places, see if you can find all of them before checking the model answer posted after the deadline.",
    },
  },
  {
    title: 'Statistics & Probability for Data Science',
    description:
      'Descriptive statistics, probability distributions, hypothesis testing, and the confidence-interval reasoning behind every "is this difference real" question.',
    offsetDays: -42,
    videoId: 'xxpc-HPKN28',
    reference: {
      title: 'Statistics & Probability (Khan Academy)',
      url: 'https://www.khanacademy.org/math/statistics-probability',
      type: 'link',
    },
    officialDocs: {
      title: 'SciPy Stats Reference',
      url: 'https://docs.scipy.org/doc/scipy/reference/stats.html',
    },
    note: {
      title: 'p < 0.05 answers a narrow question',
      content:
        '<p>A significant p-value tells you the observed difference is unlikely under the null hypothesis, it says nothing about how <em>large</em> or practically important that difference is. Always report an effect size or confidence interval alongside it, not the p-value alone.</p>',
    },
    assignment: {
      title: 'A/B Test a Pricing Experiment',
      description:
        'Given conversion data from a two-variant pricing test, run the appropriate hypothesis test, report the p-value and confidence interval, and write a one-paragraph recommendation. Submit your notebook and write-up.',
      maxScore: 100,
    },
    announcement: {
      title: 'Recording + dataset up',
      content:
        "This week's recording and the A/B test dataset are posted below.",
    },
  },
  {
    title: 'Machine Learning Fundamentals with Scikit-learn',
    description:
      'Supervised learning end to end, train/test splits, regression and classification models, and the evaluation metrics that tell you whether a model is actually good.',
    offsetDays: -35,
    videoId: 'i_LwzRVP7bg',
    reference: {
      title: 'Machine Learning with Python (TutorialsPoint PDF)',
      url: tutorialspoint(
        'machine_learning_with_python/machine_learning_with_python_tutorial.pdf',
      ),
      type: 'pdf',
    },
    officialDocs: {
      title: 'Scikit-learn User Guide',
      url: 'https://scikit-learn.org/stable/user_guide.html',
    },
    note: {
      title: 'Accuracy lies on imbalanced data',
      content:
        '<p>A model that always predicts "no fraud" scores 99% accuracy on a dataset that\'s 99% legitimate transactions, and is completely useless. Reach for precision, recall and F1 (or the confusion matrix directly) the moment your classes aren\'t roughly balanced.</p>',
    },
    assignment: {
      title: 'Predict Customer Churn',
      description:
        "Train and compare at least two classifiers (e.g. logistic regression and a random forest) on a churn dataset, report precision/recall/F1 for each, and justify which one you'd ship. Submit your notebook.",
      maxScore: 100,
    },
    announcement: {
      title: 'Model answer notebook posted',
      content:
        "Alongside this week's recording, a fully worked reference notebook is posted below for comparison against your own approach.",
    },
  },
  {
    title: 'Deep Learning with TensorFlow & Keras',
    description:
      'Neural networks from the ground up, layers, activation functions, backpropagation intuition, then building and training one with TensorFlow/Keras.',
    offsetDays: -28,
    videoId: 'tPYj3fFJGjk',
    reference: {
      title: 'TensorFlow Tutorial (TutorialsPoint PDF)',
      url: tutorialspoint('tensorflow/tensorflow_tutorial.pdf'),
      type: 'pdf',
    },
    officialDocs: {
      title: 'TensorFlow Tutorials',
      url: 'https://www.tensorflow.org/tutorials',
    },
    note: {
      title: 'Watch the validation loss, not the training loss',
      content:
        '<p>A training loss that keeps falling while validation loss climbs is the model memorizing the training set, not learning, that gap <em>is</em> overfitting. Early stopping on validation loss, not a fixed epoch count, is what actually decides when to stop.</p>',
    },
    assignment: {
      title: 'Build an Image Classifier',
      description:
        'Train a small convolutional network on an image dataset (e.g. Fashion-MNIST), plot training vs. validation loss/accuracy, and tune at least one hyperparameter to reduce overfitting. Submit your notebook.',
      maxScore: 100,
    },
    announcement: {
      title: 'GPU runtime tips posted',
      content:
        "If your local machine is slow to train, the notes below link a free Colab GPU runtime, use it to cut this week's training time from hours to minutes.",
    },
  },
  {
    title: 'Capstone: Deploying a Machine Learning Model',
    description:
      'The last mile most tutorials skip: wrapping a trained model in a Flask API and shipping it somewhere a real user can hit it.',
    offsetDays: -21,
    videoId: '1Z7nt0Fyits',
    reference: {
      title: 'Flask Tutorial (TutorialsPoint PDF)',
      url: tutorialspoint('flask/flask_tutorial.pdf'),
      type: 'pdf',
    },
    officialDocs: {
      title: 'Flask: Deploying to Production',
      url: 'https://flask.palletsprojects.com/en/stable/tutorial/deploy/',
    },
    note: {
      title: 'Pickle the pipeline, not just the model',
      content:
        "<p>If preprocessing (scaling, encoding) happens as separate code before you call <code>model.predict</code>, it's guaranteed to drift from what you trained on. Wrap preprocessing and the model together in a single <code>sklearn.pipeline.Pipeline</code> and serialize that, one artifact, no train/serve skew.</p>",
    },
    assignment: {
      title: 'Capstone: Ship a Prediction API',
      description:
        'Take any model trained earlier in the course, wrap it in a Flask endpoint that accepts JSON and returns a prediction, and deploy it somewhere public. Submit the repo, the live URL, and a short README.',
      maxScore: 100,
    },
    announcement: {
      title: 'Course wrap-up, certificates issued',
      content:
        "That's a wrap! Completion certificates have been issued to everyone who submitted all eight assignments. Thanks for a great cohort, the full recording archive stays available below.",
    },
  },
];

const BUNDLES: { title: string; price: string; moduleIndexes: number[] }[] = [
  {
    title: 'Python & Data Fundamentals Track',
    price: '109.99',
    moduleIndexes: [0, 1, 2, 3],
  },
  {
    title: 'Statistics, ML & Deployment Track',
    price: '150.00',
    moduleIndexes: [4, 5, 6, 7],
  },
];

const COURSE_PRICE = '259.99';
const COURSE_DISCOUNTED_PRICE = '219.99';

async function assertInstructorExists(db: Database): Promise<void> {
  const instructor = await db.query.user.findFirst({
    where: eq(schema.user.id, INSTRUCTOR_ID),
    columns: { id: true, name: true, accountType: true },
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
      title: 'Data Science',
      description:
        'Python, statistics, machine learning and deep learning, turning raw data into models you can actually ship.',
      thumbnail: unsplash('bf9sZBcGQl4'),
    })
    .returning();
  return category.id;
}

async function cleanupPrevious(db: Database): Promise<void> {
  const existing = await db.query.courses.findFirst({
    where: eq(schema.courses.slug, COURSE_SLUG),
    columns: { id: true },
  });
  if (!existing) return;

  console.log(`Removing previously seeded course (id ${existing.id})...`);

  const modules = await db.query.courseModules.findMany({
    where: eq(schema.courseModules.courseId, existing.id),
    columns: { id: true },
  });
  const moduleIds = modules.map((m) => m.id);

  if (moduleIds.length > 0) {
    const [resources, notes, assignments, announcements] = await Promise.all([
      db.query.moduleResources.findMany({
        where: inArray(schema.moduleResources.moduleId, moduleIds),
        columns: { id: true },
      }),
      db.query.moduleNotes.findMany({
        where: inArray(schema.moduleNotes.moduleId, moduleIds),
        columns: { id: true },
      }),
      db.query.moduleAssignments.findMany({
        where: inArray(schema.moduleAssignments.moduleId, moduleIds),
        columns: { id: true },
      }),
      db.query.moduleAnnouncements.findMany({
        where: inArray(schema.moduleAnnouncements.moduleId, moduleIds),
        columns: { id: true },
      }),
    ]);

    const deleteDocsFor = (
      ownerType: (typeof schema.documentOwnerTypeEnum.enumValues)[number],
      ids: number[],
    ) =>
      ids.length > 0
        ? db
            .delete(schema.documents)
            .where(
              and(
                eq(schema.documents.ownerType, ownerType),
                inArray(schema.documents.ownerId, ids),
              ),
            )
        : Promise.resolve();

    await Promise.all([
      deleteDocsFor(
        'module_resource',
        resources.map((r) => r.id),
      ),
      deleteDocsFor(
        'module_note',
        notes.map((n) => n.id),
      ),
      deleteDocsFor(
        'module_assignment',
        assignments.map((a) => a.id),
      ),
      deleteDocsFor(
        'module_announcement',
        announcements.map((a) => a.id),
      ),
    ]);
  }

  await db.delete(schema.courses).where(eq(schema.courses.id, existing.id));
}

async function seedCourse(db: Database, categoryId: number): Promise<number> {
  console.log(`Seeding course: Python for Data Science & Machine Learning`);

  const [course] = await db
    .insert(schema.courses)
    .values({
      slug: COURSE_SLUG,
      title: 'Python for Data Science & Machine Learning',
      subtitle:
        'From Python fundamentals to a deployed ML model, a completed cohort covering the entire data science pipeline, start to finish.',
      description:
        '<p>A live, cohort-based course that took students from their first Python script to a deployed machine learning model. Each of the 8 modules below builds on the last, the same skills grow from querying a database and cleaning a spreadsheet into training and shipping a neural network. This cohort has fully wrapped: every module is recorded and the full archive is available on demand.</p>',
      thumbnail: unsplash('ieic5Tq8YMk'),
      whatYouWillLearn:
        '<ul><li>Write idiomatic Python, data types, control flow, functions and the standard library</li><li>Query relational data confidently with SQL (SELECT/JOIN/GROUP BY and beyond)</li><li>Analyze and visualize data with NumPy, Pandas, Matplotlib and Seaborn</li><li>Clean messy real-world datasets and run a systematic EDA</li><li>Apply statistics and hypothesis testing to decide whether a result is real</li><li>Train and evaluate supervised ML models with Scikit-learn</li><li>Build and train a neural network with TensorFlow/Keras</li><li>Deploy a trained model behind a Flask API</li></ul>',
      requirements:
        '<ul><li>A laptop capable of running Python 3, Jupyter/Colab and a local web server</li><li>No prior programming experience required, Module 1 starts from zero</li><li>Basic comfort with spreadsheets is helpful but not required</li></ul>',
      isFree: false,
      isPublished: true,
      status: 'reviewed',
      splitPercentage: '70',
      price: COURSE_PRICE,
      discountedPrice: COURSE_DISCOUNTED_PRICE,
      categoryId,
      isFeatured: false,
      level: 'beginner',
      type: 'online',
      promotionalVideo: youtube(MODULES[0].videoId),
      language: 'English',
      hasCertificate: true,
      teacherId: INSTRUCTOR_ID,
    })
    .returning();

  await seedCurriculum(db, course.id);
  await seedModules(db, course.id);

  return course.id;
}

async function seedCurriculum(db: Database, courseId: number): Promise<void> {
  const CURRICULUM: {
    title: string;
    lessons: { title: string; videoId: string; isFreePreview?: boolean }[];
  }[] = [
    {
      title: 'Python & Data Foundations',
      lessons: [
        {
          title: 'Python Crash Course',
          videoId: 'rfscVS0vtbw',
          isFreePreview: true,
        },
        { title: 'SQL Crash Course', videoId: '7mz73uXD9DA' },
      ],
    },
    {
      title: 'Machine Learning in Practice',
      lessons: [
        { title: 'Scikit-learn Crash Course', videoId: 'i_LwzRVP7bg' },
        { title: 'Deploying Models Crash Course', videoId: '1Z7nt0Fyits' },
      ],
    },
  ];

  for (let si = 0; si < CURRICULUM.length; si++) {
    const s = CURRICULUM[si];
    const [section] = await db
      .insert(schema.sections)
      .values({
        courseId,
        slug: `section-${si + 1}`,
        title: s.title,
        order: si,
        isFree: si === 0,
        isPublished: true,
      })
      .returning();

    for (let li = 0; li < s.lessons.length; li++) {
      const l = s.lessons[li];
      await db.insert(schema.lessons).values({
        sectionId: section.id,
        slug: `lesson-${li + 1}`,
        title: l.title,
        type: 'video',
        videoUrl: youtube(l.videoId),
        order: li,
        isFreePreview: l.isFreePreview ?? false,
        isPublished: true,
      });
    }
  }
}

async function attachDocument(
  db: Database,
  ownerType: (typeof schema.documentOwnerTypeEnum.enumValues)[number],
  ownerId: number,
  name: string,
  url: string,
): Promise<void> {
  await db.insert(schema.documents).values({
    ownerType,
    ownerId,
    name,
    files: [{ id: randomUUID(), url, cloudinaryPublicId: null }],
  });
}

async function seedModules(db: Database, courseId: number): Promise<void> {
  const moduleIds: number[] = [];

  for (let mi = 0; mi < MODULES.length; mi++) {
    const m = MODULES[mi];
    const startTime = daysFromNow(m.offsetDays);
    const endTime = new Date(startTime.getTime() + 90 * 60 * 1000);

    const [courseModule] = await db
      .insert(schema.courseModules)
      .values({
        courseId,
        title: m.title,
        description: m.description,
        order: mi,
        startTime,
        endTime,
        joinClassUrl: null,
        recordedClassUrl: youtube(m.videoId),
        isPublished: true,
        status: 'completed',
        price: null,
      })
      .returning();
    moduleIds.push(courseModule.id);

    const [note] = await db
      .insert(schema.moduleNotes)
      .values({
        moduleId: courseModule.id,
        courseId,
        scope: 'module',
        title: m.note.title,
        content: m.note.content,
        isPublished: true,
      })
      .returning();
    await attachDocument(
      db,
      'module_note',
      note.id,
      m.reference.title,
      m.reference.url,
    );

    const [referenceResource] = await db
      .insert(schema.moduleResources)
      .values({
        moduleId: courseModule.id,
        courseId,
        scope: 'module',
        type: m.reference.type,
        title: m.reference.title,
        order: 0,
      })
      .returning();
    await attachDocument(
      db,
      'module_resource',
      referenceResource.id,
      m.reference.title,
      m.reference.url,
    );

    await db.insert(schema.moduleResources).values({
      moduleId: courseModule.id,
      courseId,
      scope: 'module',
      type: 'link',
      title: m.officialDocs.title,
      url: m.officialDocs.url,
      order: 1,
    });

    if (m.image) {
      const [imageResource] = await db
        .insert(schema.moduleResources)
        .values({
          moduleId: courseModule.id,
          courseId,
          scope: 'module',
          type: 'image',
          title: m.image.title,
          order: 2,
        })
        .returning();
      await attachDocument(
        db,
        'module_resource',
        imageResource.id,
        m.image.title,
        unsplash(m.image.photoId),
      );
    }

    const [assignment] = await db
      .insert(schema.moduleAssignments)
      .values({
        moduleId: courseModule.id,
        courseId,
        title: m.assignment.title,
        description: m.assignment.description,
        dueAt: daysFromNow(m.offsetDays + 7),
        maxScore: m.assignment.maxScore,
        order: 0,
      })
      .returning();
    await attachDocument(
      db,
      'module_assignment',
      assignment.id,
      `${m.assignment.title}, brief`,
      m.reference.url,
    );

    await db.insert(schema.moduleAnnouncements).values({
      moduleId: courseModule.id,
      courseId,
      scope: 'module',
      title: m.announcement.title,
      content: m.announcement.content,
      isPublished: true,
      publishedAt: now(),
    });
  }

  for (const [order, bundle] of BUNDLES.entries()) {
    const [bundleRow] = await db
      .insert(schema.moduleBundles)
      .values({
        courseId,
        title: bundle.title,
        price: bundle.price,
        order,
      })
      .returning();

    const bundledModuleIds = bundle.moduleIndexes.map((i) => moduleIds[i]);
    await db
      .update(schema.courseModules)
      .set({ bundleId: bundleRow.id })
      .where(inArray(schema.courseModules.id, bundledModuleIds));
  }
}

function printSummary(courseId: number): void {
  console.log('\nComplete course seed finished.\n');
  console.log(`Course id: ${courseId}, slug: ${COURSE_SLUG}`);
  console.log(
    `Seeded ${MODULES.length} completed modules across ${BUNDLES.length} bundles, plus a 2-section curriculum shell.`,
  );
  console.log(
    `Full course price: $${COURSE_PRICE} (discounted $${COURSE_DISCOUNTED_PRICE}), bundle prices: ${BUNDLES.map((b) => `$${b.price}`).join(', ')}.\n`,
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

    printSummary(courseId);
  } finally {
    await pool.end();
  }
}

main().catch((error: unknown) => {
  console.error('Complete course seed failed:', error);
  process.exitCode = 1;
});
