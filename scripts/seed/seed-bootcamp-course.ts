import { randomUUID } from 'node:crypto';

import 'dotenv/config';
import { and, eq, inArray } from 'drizzle-orm';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';

import { schema } from '../../src/common/database/schema';

type Database = NodePgDatabase<typeof schema>;

const INSTRUCTOR_ID =
  process.env.SEED_INSTRUCTOR_ID ?? 'jR4JL9s0r6pOC601ZEauQnsuTD85anJd';

const CATEGORY_SLUG = 'web-development';
const COURSE_SLUG = 'complete-full-stack-web-development-bootcamp';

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
  reference: { title: string; url: string };
  officialDocs: { title: string; url: string };
  note: { title: string; content: string };
  assignment: { title: string; description: string; maxScore: number };
  announcement: { title: string; content: string };
  image?: { title: string; photoId: string };
}

const MODULES: ModuleSeed[] = [
  {
    title: 'HTML5 & Semantic Markup',
    description:
      'Structuring a page the way browsers, screen readers and search engines all agree on, semantic elements, forms, and accessible markup.',
    offsetDays: -49,
    videoId: 'pQN-pnXPaVg',
    reference: {
      title: 'HTML Tutorial (TutorialsPoint PDF)',
      url: 'https://www.tutorialspoint.com/html/html_tutorial.pdf',
    },
    officialDocs: {
      title: 'MDN: HTML',
      url: 'https://developer.mozilla.org/en-US/docs/Web/HTML',
    },
    note: {
      title: 'Semantic elements cheat-sheet',
      content:
        '<p>Reach for <code>&lt;header&gt;</code>, <code>&lt;nav&gt;</code>, <code>&lt;main&gt;</code>, <code>&lt;article&gt;</code>, <code>&lt;section&gt;</code> and <code>&lt;footer&gt;</code> before a bare <code>&lt;div&gt;</code>, a screen reader (and a search crawler) can navigate a page by its landmarks only if the markup actually names them.</p>',
    },
    assignment: {
      title: 'Build a Semantic Portfolio Page',
      description:
        'Mark up a one-page portfolio (about, projects, contact) using only semantic HTML, no CSS yet. Submit the .html file; the rubric attached below grades landmark usage, heading order, and form labelling.',
      maxScore: 100,
    },
    announcement: {
      title: 'Recording is up',
      content:
        "This week's recording and the semantic-elements cheat-sheet are both posted below. The portfolio assignment is due before next week's class.",
    },
    image: {
      title: 'Clean code on screen (reference photo)',
      photoId: '1461749280684-dccba630e2f6',
    },
  },
  {
    title: 'CSS3, Flexbox & Responsive Design',
    description:
      'The box model, the cascade, and the two layout systems (flexbox and grid) that replaced float-based layout for good.',
    offsetDays: -42,
    videoId: 'OXGznpKZ_sA',
    reference: {
      title: 'CSS Tutorial (TutorialsPoint PDF)',
      url: 'https://www.tutorialspoint.com/css/css_tutorial.pdf',
    },
    officialDocs: {
      title: 'MDN: CSS',
      url: 'https://developer.mozilla.org/en-US/docs/Web/CSS',
    },
    note: {
      title: 'Flexbox vs. Grid, when to use which',
      content:
        "<p>Flexbox is one-dimensional (a row or a column); reach for it for a nav bar or a card's internal layout. Grid is two-dimensional; reach for it the moment you're lining things up in both rows <em>and</em> columns at once.</p>",
    },
    assignment: {
      title: 'Make the Portfolio Page Responsive',
      description:
        "Take last week's semantic HTML and style it with Flexbox/Grid so it reflows correctly at 375px, 768px and 1280px widths. Submit the .css file alongside a screenshot at each breakpoint.",
      maxScore: 100,
    },
    announcement: {
      title: 'Live Q&A moved 15 minutes later',
      content:
        'To let everyone finish the HTML assignment review, this session starts 15 minutes later than usual. Same join link.',
    },
  },
  {
    title: 'JavaScript Fundamentals & the DOM',
    description:
      'Variables, functions, control flow, and how to actually reach into the page and change it, event listeners, DOM traversal, and the console as your best debugging friend.',
    offsetDays: -35,
    videoId: 'Zi-Q0t4gMC8',
    reference: {
      title: 'JavaScript Tutorial (TutorialsPoint PDF)',
      url: 'https://www.tutorialspoint.com/javascript/javascript_tutorial.pdf',
    },
    officialDocs: {
      title: 'MDN: JavaScript Guide',
      url: 'https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide',
    },
    note: {
      title: 'Debugging with the console',
      content:
        "<p><code>console.log</code> is fine, but <code>console.table</code> for arrays of objects and setting a breakpoint in DevTools' Sources tab will save you more time than either.</p>",
    },
    assignment: {
      title: 'Build an Interactive To-Do List',
      description:
        'Vanilla JS, no frameworks: add/remove/complete items, persisted to localStorage. Submit a link to your deployed page (GitHub Pages or Netlify is fine) plus the source.',
      maxScore: 100,
    },
    announcement: {
      title: 'Recording + starter repo posted',
      content:
        'The starter repo referenced in class is linked below alongside the recording. Clone it before attempting the to-do list assignment.',
    },
  },
  {
    title: 'Modern JavaScript (ES6+) & Async Programming',
    description:
      'Arrow functions, destructuring, modules, then the part that actually trips people up: callbacks, promises, and async/await, and why they all solve the same problem.',
    offsetDays: -28,
    videoId: 'OFpqvaJ3QYg',
    reference: {
      title: 'Eloquent JavaScript (official PDF)',
      url: 'https://eloquentjavascript.net/Eloquent_JavaScript.pdf',
    },
    officialDocs: {
      title: 'MDN: Asynchronous JavaScript',
      url: 'https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Asynchronous',
    },
    note: {
      title: 'Promise chain → async/await, side by side',
      content:
        "<p>async/await is not a different mechanism from promises, it's sugar over the same <code>.then()</code> chain. If you can't explain what a function marked <code>async</code> actually returns (always a promise), the sugar is hiding something you still need to know.</p>",
    },
    assignment: {
      title: 'Fetch and Render a Public API',
      description:
        'Pick any public JSON API, fetch it with async/await, handle the loading and error states, and render the results. Submit your repo link; the rubric checks for correct error handling, not just the happy path.',
      maxScore: 100,
    },
    announcement: {
      title: 'Office hours added before the deadline',
      content:
        'An extra async/await office-hours slot has been added the day before the API assignment is due, link in the class roster.',
    },
  },
  {
    title: 'React.js: Components, Hooks & State',
    description:
      "Why components exist, the render cycle, and the three hooks you'll reach for in almost every component: useState, useEffect, and useContext.",
    offsetDays: -21,
    videoId: 'bMknfKXIFA8',
    reference: {
      title: 'ReactJS Tutorial (TutorialsPoint PDF)',
      url: 'https://www.tutorialspoint.com/reactjs/reactjs_tutorial.pdf',
    },
    officialDocs: {
      title: 'React Docs: Learn React',
      url: 'https://react.dev/learn',
    },
    note: {
      title: 'Why the dependency array matters',
      content:
        '<p>An empty <code>useEffect</code> dependency array means "run once, on mount." Forgetting a value your effect actually reads is the single most common source of stale-data bugs in a React app, the linter warning about it is not being pedantic.</p>',
    },
    assignment: {
      title: 'Convert the To-Do List to React',
      description:
        'Rebuild the vanilla-JS to-do list from Module 3 as a React app: state lives in a parent component, each item is its own component, and completion status still persists across a refresh.',
      maxScore: 100,
    },
    announcement: {
      title: 'Recording up, watch before Module 6',
      content:
        "This week's recording is posted below. Module 6 assumes you can already read and write basic React components, so catch up beforehand if you missed it live.",
    },
  },
  {
    title: 'Node.js & Express: Building REST APIs',
    description:
      'Moving off the client: the Node event loop, routing with Express, middleware, and designing a REST API students will actually want to consume.',
    offsetDays: -14,
    videoId: 'Oe421EPjeBE',
    reference: {
      title: 'Node.js Tutorial (TutorialsPoint PDF)',
      url: 'https://www.tutorialspoint.com/nodejs/nodejs_tutorial.pdf',
    },
    officialDocs: {
      title: 'Express.js Guide: Routing',
      url: 'https://expressjs.com/en/guide/routing.html',
    },
    note: {
      title: 'Middleware order is the whole API',
      content:
        '<p>Express middleware runs in the order it\'s registered, an auth-check middleware placed after a route handler never runs. When a route "works" in one file but not another, order is the first thing to check.</p>',
    },
    assignment: {
      title: 'Build a REST API for the To-Do App',
      description:
        'Expose CRUD endpoints (GET/POST/PATCH/DELETE) for to-do items over Express, backed by an in-memory array for now (databases are next module). Submit your repo and a short Postman/Insomnia collection.',
      maxScore: 100,
    },
    announcement: {
      title: 'Bring your own API to next session',
      content:
        'Next week we connect this API to a real database, come with your Module 6 API running locally so we can wire it up live.',
    },
  },
  {
    title: 'Databases: PostgreSQL & SQL Fundamentals',
    description:
      'Relational modelling, primary/foreign keys, and enough SQL, SELECT, JOIN, GROUP BY, to replace that in-memory array with a real database.',
    offsetDays: -3,
    videoId: 'HXV3zeQKqGY',
    reference: {
      title: 'PostgreSQL 16 Documentation (official PDF)',
      url: 'https://www.postgresql.org/files/documentation/pdf/16/postgresql-16-A4.pdf',
    },
    officialDocs: {
      title: 'PostgreSQL Documentation',
      url: 'https://www.postgresql.org/docs/current/',
    },
    note: {
      title: 'Normalize until it hurts, denormalize until it works',
      content:
        "<p>Third normal form is the right default for a transactional app like this to-do API. Don't reach for denormalization (duplicated columns for read speed) until you've actually measured a query that's too slow, not before.</p>",
    },
    assignment: {
      title: 'Move the To-Do API onto PostgreSQL',
      description:
        'Design a `todos` table (with a `users` table it belongs to) and swap the in-memory array for real queries. Submit your schema (SQL or a migration file) plus the updated repo.',
      maxScore: 100,
    },
    announcement: {
      title: 'This one was recorded live today',
      content:
        "Today's session is freshly recorded and posted below, along with the PostgreSQL reference doc used throughout.",
    },
  },
  {
    title: 'MongoDB & NoSQL Data Modeling',
    description:
      'When a document store fits better than a relational table, and how to model one-to-many and many-to-many relationships without foreign keys.',
    offsetDays: 4,
    videoId: '4yqu8YF29cU',
    reference: {
      title: 'MongoDB Tutorial (TutorialsPoint PDF)',
      url: 'https://www.tutorialspoint.com/mongodb/mongodb_tutorial.pdf',
    },
    officialDocs: {
      title: 'MongoDB Manual',
      url: 'https://www.mongodb.com/docs/manual/',
    },
    note: {
      title: 'Embed vs. reference',
      content:
        "<p>Embed a sub-document when it's always read together with its parent and rarely updated on its own (an address on a user). Reference (store an id) when the child is queried independently or shared across parents, comments on a post, say.</p>",
    },
    assignment: {
      title: 'Model a Blog in MongoDB',
      description:
        'Design Mongoose schemas for posts, comments and tags, deciding for each relationship whether to embed or reference, and write one paragraph justifying each call. Submit your schema file and write-up.',
      maxScore: 100,
    },
    announcement: {
      title: 'Join link for this session',
      content:
        'Live class link is below. This one is scheduled, not yet recorded, join live if you can, the recording follows within a day.',
    },
  },
  {
    title: 'Git, GitHub & Team Workflows',
    description:
      'Not just commit/push, branching strategies, resolving a real merge conflict, and the pull-request review workflow teams actually use.',
    offsetDays: 11,
    videoId: 'mAFoROnOfHs',
    reference: {
      title: 'Pro Git (community-hosted PDF mirror)',
      url: 'https://www.tutorialspoint.com/git/git_tutorial.pdf',
    },
    officialDocs: {
      title: 'Git Documentation',
      url: 'https://git-scm.com/doc',
    },
    note: {
      title: 'Resolving a merge conflict without panicking',
      content:
        "<p>A conflict marker (<code>&lt;&lt;&lt;&lt;&lt;&lt;&lt;</code>) means git genuinely can't decide, not that something is broken. Read both sides, decide what the file should say, delete the markers, then <code>git add</code> the file to mark it resolved.</p>",
    },
    assignment: {
      title: 'Open a Pull Request',
      description:
        "Fork the class repo, branch, make a change, and open a pull request against the class fork, then review a classmate's PR with at least one substantive comment. Submit both PR links.",
      maxScore: 100,
    },
    announcement: {
      title: 'PR pairing sign-up posted',
      content:
        'A sign-up sheet for PR-review pairs is linked below, pair up before class so we can walk through live reviews together.',
    },
  },
  {
    title: 'Docker, CI/CD & Deployment (Capstone)',
    description:
      'Containerizing the full-stack app built across the cohort, wiring up a CI pipeline, and deploying it somewhere real, the capstone session.',
    offsetDays: 18,
    videoId: '3c-iBn73dDE',
    reference: {
      title: 'Docker Tutorial (TutorialsPoint PDF)',
      url: 'https://www.tutorialspoint.com/docker/docker_tutorial.pdf',
    },
    officialDocs: {
      title: 'Docker Docs: Get Started',
      url: 'https://docs.docker.com/get-started/',
    },
    note: {
      title: 'One Dockerfile per service, not one for everything',
      content:
        "<p>The API and the database each get their own image, the database from an official Postgres/Mongo image, never baked into your app's image. If you find yourself installing Postgres inside your app's Dockerfile, stop and split it into two services.</p>",
    },
    assignment: {
      title: 'Capstone: Deploy the Full-Stack App',
      description:
        'Containerize the frontend, API and database from the cohort project with Docker Compose, add a basic CI workflow that runs on push, and deploy it. Submit your repo, the live URL, and a short README of the architecture.',
      maxScore: 100,
    },
    announcement: {
      title: 'Capstone showcase, bring your deployed link',
      content:
        "This is the last live session. Come ready to share your deployed app's URL with the cohort, we'll go through a few live during class.",
    },
  },
];

const BUNDLES: { title: string; price: string; moduleIndexes: number[] }[] = [
  {
    title: 'Frontend Foundations Track',
    price: '89.99',
    moduleIndexes: [0, 1, 2],
  },
  {
    title: 'Modern JS & Frameworks Track',
    price: '99.99',
    moduleIndexes: [3, 4, 5],
  },
  {
    title: 'Data, Tools & Deployment Track',
    price: '110.01',
    moduleIndexes: [6, 7, 8, 9],
  },
];

const COURSE_PRICE = '299.99';
const COURSE_DISCOUNTED_PRICE = '249.99';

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
      title: 'Web Development',
      description:
        'Frontend, backend, and everything that connects them, HTML/CSS/JS through to databases and deployment.',
      thumbnail: unsplash('1498050108023-c5249f4df085'),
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
  console.log(
    `Seeding course: The Complete Full-Stack Web Development Bootcamp`,
  );

  const [course] = await db
    .insert(schema.courses)
    .values({
      slug: COURSE_SLUG,
      title: 'The Complete Full-Stack Web    Development Bootcamp',
      subtitle:
        'From zero to deployed: HTML, CSS, JavaScript, React, Node.js, databases, Git and Docker, one live cohort at a time.',
      description:
        '<p>A live, cohort-based bootcamp that takes you from your first <code>&lt;div&gt;</code> to a containerized, deployed full-stack application. Each of the 10 live modules below builds directly on the last, the same to-do app grows from static HTML into a React frontend backed by a real Node/Express API and a PostgreSQL or MongoDB database, then ships via Docker.</p>',
      thumbnail: unsplash('1461749280684-dccba630e2f6'),
      whatYouWillLearn:
        '<ul><li>Structure and style pages with semantic HTML and modern CSS (Flexbox/Grid)</li><li>Write idiomatic JavaScript, including ES6+ and async/await</li><li>Build interactive UIs with React components, hooks and state</li><li>Design and ship a REST API with Node.js and Express</li><li>Model data relationally in PostgreSQL and as documents in MongoDB</li><li>Collaborate with Git/GitHub using real branching and PR-review workflows</li><li>Containerize and deploy a full-stack app with Docker</li></ul>',
      requirements:
        '<ul><li>A laptop capable of running Node.js, PostgreSQL/MongoDB and Docker locally</li><li>No prior programming experience required, Module 1 starts from zero</li><li>A GitHub account (free) before Module 9</li></ul>',
      isFree: false,
      isPublished: true,
      status: 'reviewed',
      splitPercentage: '70',
      price: COURSE_PRICE,
      discountedPrice: COURSE_DISCOUNTED_PRICE,
      categoryId,
      isFeatured: true,
      level: 'intermediate',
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
      title: 'Frontend Foundations',
      lessons: [
        {
          title: 'HTML & CSS Crash Course',
          videoId: 'pQN-pnXPaVg',
          isFreePreview: true,
        },
        { title: 'JavaScript Essentials', videoId: 'Zi-Q0t4gMC8' },
      ],
    },
    {
      title: 'Building with Frameworks',
      lessons: [
        { title: 'React Crash Course', videoId: 'bMknfKXIFA8' },
        { title: 'Node.js & Express Crash Course', videoId: 'Oe421EPjeBE' },
      ],
    },
    {
      title: 'Data & Tooling',
      lessons: [
        { title: 'SQL & Databases Crash Course', videoId: 'HXV3zeQKqGY' },
        { title: 'Git, GitHub & Docker Essentials', videoId: 'mAFoROnOfHs' },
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
    const isPast = m.offsetDays < 0;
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
        joinClassUrl: isPast ? null : 'https://meet.google.com/abc-defg-hij',
        recordedClassUrl: isPast ? youtube(m.videoId) : null,
        isPublished: true,
        status: isPast ? 'completed' : 'scheduled',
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

    const [pdfResource] = await db
      .insert(schema.moduleResources)
      .values({
        moduleId: courseModule.id,
        courseId,
        scope: 'module',
        type: 'pdf',
        title: m.reference.title,
        order: 0,
      })
      .returning();
    await attachDocument(
      db,
      'module_resource',
      pdfResource.id,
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
  console.log('\nBootcamp course seed complete.\n');
  console.log(`Course id: ${courseId}, slug: ${COURSE_SLUG}`);
  console.log(
    `Seeded ${MODULES.length} modules across ${BUNDLES.length} bundles, plus a 3-section curriculum shell.`,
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
  console.error('Bootcamp course seed failed:', error);
  process.exitCode = 1;
});
