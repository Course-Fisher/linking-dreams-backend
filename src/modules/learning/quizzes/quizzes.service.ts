import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { UserSession } from '@thallesp/nestjs-better-auth';
import { and, asc, desc, eq, type SQL } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DATABASE_CONNECTION } from '@db/database-connection';
import { schema } from '@db/schema';
import { CourseOwnershipService } from '@shared/course-ownership.service';
import { StudentCourseAccessService } from '@shared/student-course-access.service';
import { ProgressService } from '../progress/progress.service';
import { CreateQuizDto, CreateQuizQuestionDto } from './dto/create-quiz.dto';
import { SubmitAttemptDto } from './dto/submit-attempt.dto';
import { UpdateQuizDto } from './dto/update-quiz.dto';

type Inserter = Pick<NodePgDatabase<typeof schema>, 'insert'>;

@Injectable()
export class QuizzesService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
    private readonly courseOwnership: CourseOwnershipService,
    private readonly eventEmitter: EventEmitter2,
    private readonly progressService: ProgressService,
    private readonly studentAccess: StudentCourseAccessService,
  ) {}

  private async assertSectionInCourse(sectionId: number, courseId: number) {
    const section = await this.database.query.sections.findFirst({
      where: and(
        eq(schema.sections.id, sectionId),
        eq(schema.sections.courseId, courseId),
      ),
      columns: { id: true },
    });
    if (!section) {
      throw new BadRequestException('Section does not belong to this course');
    }
  }

  async create(courseId: number, dto: CreateQuizDto, session: UserSession) {
    await this.courseOwnership.assertCourseOwnership(courseId, session);
    if (dto.sectionId !== undefined) {
      await this.assertSectionInCourse(dto.sectionId, courseId);
    }

    const quizId = await this.database.transaction(async (tx) => {
      const [quiz] = await tx
        .insert(schema.quizzes)
        .values({
          courseId,
          sectionId: dto.sectionId ?? null,
          scope: dto.sectionId ? 'section' : 'course',
          title: dto.title,
          description: dto.description,
          passingScore: dto.passingScore ?? 70,
          order: dto.order ?? 0,
          isPublished: dto.isPublished ?? false,
        })
        .returning({ id: schema.quizzes.id });

      await this.insertQuestions(tx, quiz.id, dto.questions);
      return quiz.id;
    });

    return { id: quizId, message: 'Quiz created' };
  }

  async findAllForCourse(
    courseId: number,
    session: UserSession,
    params: { sectionId?: number } = {},
  ) {
    const canManage = await this.courseOwnership.validateCourseOwnership(
      courseId,
      session,
    );

    if (!canManage) {
      await this.requireEnrollment(courseId, session.user.id);
    }

    const conditions: SQL[] = [eq(schema.quizzes.courseId, courseId)];
    if (!canManage) {
      conditions.push(eq(schema.quizzes.isPublished, true));
    }
    if (params.sectionId !== undefined) {
      conditions.push(eq(schema.quizzes.sectionId, params.sectionId));
    }

    const quizzes = await this.database.query.quizzes.findMany({
      where: and(...conditions),
      orderBy: asc(schema.quizzes.order),
      with: { questions: { columns: { id: true } } },
    });

    return quizzes.map(({ questions, isPublished, ...quiz }) => ({
      ...quiz,
      ...(canManage ? { isPublished } : {}),
      questionCount: questions.length,
    }));
  }

  async findOne(id: number, session: UserSession) {
    const quiz = await this.database.query.quizzes.findFirst({
      where: eq(schema.quizzes.id, id),
      with: {
        questions: {
          orderBy: asc(schema.quizQuestions.order),
          with: { options: { orderBy: asc(schema.quizOptions.order) } },
        },
      },
    });

    if (!quiz) throw new NotFoundException('Quiz not found');

    const canManage = await this.courseOwnership.validateCourseOwnership(
      quiz.courseId,
      session,
    );

    if (canManage) return quiz;

    if (!quiz.isPublished) throw new NotFoundException('Quiz not found');
    await this.requireEnrollment(quiz.courseId, session.user.id);

    const { isPublished: _isPublished, ...quizPublic } = quiz;
    return {
      ...quizPublic,
      questions: quiz.questions.map((q) => ({
        ...q,
        options: q.options.map(({ isCorrect: _isCorrect, ...opt }) => opt),
      })),
    };
  }

  async update(id: number, dto: UpdateQuizDto, session: UserSession) {
    const quiz = await this.database.query.quizzes.findFirst({
      where: eq(schema.quizzes.id, id),
      columns: { id: true, courseId: true },
    });
    if (!quiz) throw new NotFoundException('Quiz not found');
    await this.courseOwnership.assertCourseOwnership(quiz.courseId, session);
    if (dto.sectionId !== undefined) {
      await this.assertSectionInCourse(dto.sectionId, quiz.courseId);
    }

    await this.database.transaction(async (tx) => {
      const meta = {
        ...(dto.sectionId !== undefined
          ? { sectionId: dto.sectionId, scope: 'section' as const }
          : {}),
        ...(dto.title !== undefined ? { title: dto.title } : {}),
        ...(dto.description !== undefined
          ? { description: dto.description }
          : {}),
        ...(dto.passingScore !== undefined
          ? { passingScore: dto.passingScore }
          : {}),
        ...(dto.order !== undefined ? { order: dto.order } : {}),
        ...(dto.isPublished !== undefined
          ? { isPublished: dto.isPublished }
          : {}),
      };

      if (Object.keys(meta).length > 0) {
        await tx
          .update(schema.quizzes)
          .set(meta)
          .where(eq(schema.quizzes.id, id));
      }

      if (dto.questions) {
        await tx
          .delete(schema.quizQuestions)
          .where(eq(schema.quizQuestions.quizId, id));
        await this.insertQuestions(tx, id, dto.questions);
      }
    });

    return { id, message: 'Quiz updated' };
  }

  async remove(id: number, session: UserSession) {
    const quiz = await this.database.query.quizzes.findFirst({
      where: eq(schema.quizzes.id, id),
      columns: { courseId: true },
    });
    if (!quiz) throw new NotFoundException('Quiz not found');
    await this.courseOwnership.assertCourseOwnership(quiz.courseId, session);

    await this.database.delete(schema.quizzes).where(eq(schema.quizzes.id, id));
    return { message: 'Quiz removed' };
  }

  async submitAttempt(
    quizId: number,
    dto: SubmitAttemptDto,
    session: UserSession,
  ) {
    const quiz = await this.database.query.quizzes.findFirst({
      where: eq(schema.quizzes.id, quizId),
      with: { questions: { with: { options: true } } },
    });

    if (!quiz || !quiz.isPublished) {
      throw new NotFoundException('Quiz not found');
    }
    await this.requireEnrollment(quiz.courseId, session.user.id);

    const selectedByQuestion = new Map(
      dto.answers.map((a) => [a.questionId, a.optionId]),
    );

    let totalPoints = 0;
    let earnedPoints = 0;
    const results = quiz.questions.map((q) => {
      totalPoints += q.points;
      const selectedOptionId = selectedByQuestion.get(q.id) ?? null;
      const correctOption = q.options.find((o) => o.isCorrect);
      const isCorrect =
        selectedOptionId !== null &&
        q.options.find((o) => o.id === selectedOptionId)?.isCorrect === true;
      if (isCorrect) earnedPoints += q.points;
      return {
        questionId: q.id,
        selectedOptionId,
        correctOptionId: correctOption?.id ?? null,
        isCorrect,
      };
    });

    const score =
      totalPoints > 0 ? Math.round((earnedPoints / totalPoints) * 100) : 0;
    const passed = score >= quiz.passingScore;

    const answers = Object.fromEntries(
      dto.answers.map((a) => [String(a.questionId), a.optionId]),
    );

    const [attempt] = await this.database
      .insert(schema.quizAttempts)
      .values({ quizId, studentId: session.user.id, score, passed, answers })
      .returning();

    if (passed) {
      this.eventEmitter.emit('quiz.passed', {
        attemptId: attempt.id,
        quizId,
        quizTitle: quiz.title,
        studentId: session.user.id,
        score,
        courseId: quiz.courseId,
      });

      await this.progressService.checkAndCompleteCourseIfEligible(
        quiz.courseId,
        session.user.id,
      );
    }

    return {
      attemptId: attempt.id,
      score,
      passed,
      totalPoints,
      earnedPoints,
      results,
    };
  }

  async findMyAttempts(quizId: number, session: UserSession) {
    return this.database.query.quizAttempts.findMany({
      where: and(
        eq(schema.quizAttempts.quizId, quizId),
        eq(schema.quizAttempts.studentId, session.user.id),
      ),
      orderBy: desc(schema.quizAttempts.createdAt),
    });
  }

  private async insertQuestions(
    tx: Inserter,
    quizId: number,
    questions: CreateQuizQuestionDto[],
  ) {
    if (questions.length === 0) return;

    const createdQuestions = await tx
      .insert(schema.quizQuestions)
      .values(
        questions.map((question, qIndex) => ({
          quizId,
          prompt: question.prompt,
          points: question.points ?? 1,
          order: question.order ?? qIndex,
        })),
      )
      .returning({ id: schema.quizQuestions.id });

    const options = questions.flatMap((question, qIndex) =>
      question.options.map((opt, oIndex) => ({
        questionId: createdQuestions[qIndex].id,
        text: opt.text,
        isCorrect: opt.isCorrect ?? false,
        order: opt.order ?? oIndex,
      })),
    );

    if (options.length > 0) {
      await tx.insert(schema.quizOptions).values(options);
    }
  }

  private async requireEnrollment(courseId: number, studentId: string) {
    const hasAccess = await this.studentAccess.hasFullCourseAccess(
      courseId,
      studentId,
    );
    if (!hasAccess) {
      throw new ForbiddenException('You must be enrolled in this course');
    }
  }
}
