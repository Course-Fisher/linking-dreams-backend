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
import { paginate } from '@utils/pagination.util';
import { AttachmentUploadService } from '@shared/attachment-upload.service';
import { CourseOwnershipService } from '@shared/course-ownership.service';
import { DocumentsService } from '@shared/documents.service';
import { StudentCourseAccessService } from '@shared/student-course-access.service';
import { CreateAnswerDto } from './dto/create-answer.dto';
import { CreateQuestionDto } from './dto/create-question.dto';
import { UpdateAnswerDto } from './dto/update-answer.dto';
import { UpdateQuestionDto } from './dto/update-question.dto';

@Injectable()
export class QaService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
    private readonly courseOwnership: CourseOwnershipService,
    private readonly eventEmitter: EventEmitter2,
    private readonly studentAccess: StudentCourseAccessService,
    private readonly documentsService: DocumentsService,
    private readonly attachmentUpload: AttachmentUploadService,
  ) {}

  private async storeFiles<T extends { id: number }>(
    ownerType: 'question' | 'answer',
    row: T,
    files: Express.Multer.File[] | undefined,
  ) {
    const uploaded = await this.attachmentUpload.uploadBatch(files, 'qa');
    if (!uploaded.length) return { ...row, files: [] };
    const doc = await this.documentsService.upsertForOwner(ownerType, row.id, {
      files: uploaded,
    });
    return { ...row, files: doc.files };
  }

  private async attachFiles<T extends { id: number }>(
    ownerType: 'question' | 'answer',
    rows: T[],
  ) {
    if (!rows.length) return rows.map((r) => ({ ...r, files: [] }));
    const docs = await this.documentsService.findByOwners(
      ownerType,
      rows.map((r) => r.id),
    );
    const filesByOwner = new Map(docs.map((d) => [d.ownerId, d.files]));
    return rows.map((r) => ({ ...r, files: filesByOwner.get(r.id) ?? [] }));
  }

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

  async createQuestion(
    courseId: number,
    dto: CreateQuestionDto,
    session: UserSession,
    files?: Express.Multer.File[],
  ) {
    const course = await this.database.query.courses.findFirst({
      where: eq(schema.courses.id, courseId),
      columns: { id: true, title: true, teacherId: true },
    });
    if (!course) throw new NotFoundException('Course not found');

    await this.requireCourseAccess(courseId, session);
    if (dto.sectionId !== undefined) {
      await this.assertSectionInCourse(dto.sectionId, courseId);
    }

    const [question] = await this.database
      .insert(schema.courseQuestions)
      .values({
        courseId,
        sectionId: dto.sectionId ?? null,
        scope: dto.sectionId ? 'section' : 'course',
        lessonId: dto.lessonId ?? null,
        authorId: session.user.id,
        title: dto.title,
        body: dto.body,
      })
      .returning();

    const questionWithFiles = await this.storeFiles(
      'question',
      question,
      files,
    );

    this.eventEmitter.emit('qa.question.created', {
      questionId: question.id,
      courseId,
      courseTitle: course.title,
      teacherId: course.teacherId,
      authorId: session.user.id,
      authorName: session.user.name,
      title: question.title,
    });

    return questionWithFiles;
  }

  async findQuestionsForCourse(
    courseId: number,
    session: UserSession,
    params: { page?: number; limit?: number; sectionId?: number },
  ) {
    await this.requireCourseAccess(courseId, session);

    const { page = 1, limit = 10 } = params;
    const offset = (page - 1) * limit;

    const conditions: SQL[] = [eq(schema.courseQuestions.courseId, courseId)];
    if (params.sectionId !== undefined) {
      conditions.push(eq(schema.courseQuestions.sectionId, params.sectionId));
    }

    const rows = await this.database.query.courseQuestions.findMany({
      where: and(...conditions),
      orderBy: [
        asc(schema.courseQuestions.isResolved),
        desc(schema.courseQuestions.createdAt),
      ],
      limit: limit + 1,
      offset,
      with: {
        author: { columns: { id: true, name: true } },
        answers: { columns: { id: true } },
      },
    });

    const withFiles = await this.attachFiles(
      'question',
      rows.map(({ answers: _answers, ...question }) => question),
    );
    const mapped = withFiles.map((question, i) => ({
      ...question,
      answerCount: rows[i].answers.length,
    }));

    return paginate(mapped, limit, page);
  }

  async findQuestion(id: number, session: UserSession) {
    const question = await this.database.query.courseQuestions.findFirst({
      where: eq(schema.courseQuestions.id, id),
      with: {
        author: { columns: { id: true, name: true } },
        answers: {
          orderBy: [
            desc(schema.courseAnswers.isAccepted),
            asc(schema.courseAnswers.createdAt),
          ],
          with: { author: { columns: { id: true, name: true } } },
        },
      },
    });

    if (!question) throw new NotFoundException('Question not found');
    await this.requireCourseAccess(question.courseId, session);

    const { answers, ...questionRow } = question;
    const [questionWithFiles] = await this.attachFiles('question', [
      questionRow,
    ]);
    const answersWithFiles = await this.attachFiles('answer', answers);

    return { ...questionWithFiles, answers: answersWithFiles };
  }

  async updateQuestion(
    id: number,
    dto: UpdateQuestionDto,
    session: UserSession,
  ) {
    const question = await this.database.query.courseQuestions.findFirst({
      where: eq(schema.courseQuestions.id, id),
      columns: { id: true, courseId: true, authorId: true },
    });
    if (!question) throw new NotFoundException('Question not found');
    await this.assertCanModify(question.authorId, question.courseId, session);

    const [updated] = await this.database
      .update(schema.courseQuestions)
      .set({
        ...(dto.title !== undefined ? { title: dto.title } : {}),
        ...(dto.body !== undefined ? { body: dto.body } : {}),
        ...(dto.isResolved !== undefined ? { isResolved: dto.isResolved } : {}),
      })
      .where(eq(schema.courseQuestions.id, id))
      .returning();

    return updated;
  }

  async removeQuestion(id: number, session: UserSession) {
    const question = await this.database.query.courseQuestions.findFirst({
      where: eq(schema.courseQuestions.id, id),
      columns: { id: true, courseId: true, authorId: true },
    });
    if (!question) throw new NotFoundException('Question not found');
    await this.assertCanModify(question.authorId, question.courseId, session);

    await this.database
      .delete(schema.courseQuestions)
      .where(eq(schema.courseQuestions.id, id));
    return { message: 'Question removed' };
  }

  async createAnswer(
    questionId: number,
    dto: CreateAnswerDto,
    session: UserSession,
    files?: Express.Multer.File[],
  ) {
    const question = await this.database.query.courseQuestions.findFirst({
      where: eq(schema.courseQuestions.id, questionId),
      columns: { id: true, courseId: true, authorId: true, title: true },
    });
    if (!question) throw new NotFoundException('Question not found');
    await this.requireCourseAccess(question.courseId, session);

    const [answer] = await this.database
      .insert(schema.courseAnswers)
      .values({
        questionId,
        authorId: session.user.id,
        body: dto.body,
      })
      .returning();

    const answerWithFiles = await this.storeFiles('answer', answer, files);

    this.eventEmitter.emit('qa.answer.created', {
      answerId: answer.id,
      questionId,
      questionTitle: question.title,
      courseId: question.courseId,
      askerId: question.authorId,
      answererId: session.user.id,
      answererName: session.user.name,
    });

    return answerWithFiles;
  }

  async updateAnswer(id: number, dto: UpdateAnswerDto, session: UserSession) {
    const answer = await this.database.query.courseAnswers.findFirst({
      where: eq(schema.courseAnswers.id, id),
      columns: { id: true, authorId: true },
      with: {
        question: { columns: { courseId: true, authorId: true } },
      },
    });
    if (!answer) throw new NotFoundException('Answer not found');

    const set: { body?: string; isAccepted?: boolean } = {};

    if (dto.body !== undefined) {
      await this.assertCanModify(
        answer.authorId,
        answer.question.courseId,
        session,
      );
      set.body = dto.body;
    }

    if (dto.isAccepted !== undefined) {
      await this.assertCanModify(
        answer.question.authorId,
        answer.question.courseId,
        session,
      );
      set.isAccepted = dto.isAccepted;
    }

    const [updated] = await this.database
      .update(schema.courseAnswers)
      .set(set)
      .where(eq(schema.courseAnswers.id, id))
      .returning();

    return updated;
  }

  async removeAnswer(id: number, session: UserSession) {
    const answer = await this.database.query.courseAnswers.findFirst({
      where: eq(schema.courseAnswers.id, id),
      columns: { id: true, authorId: true },
      with: { question: { columns: { courseId: true } } },
    });
    if (!answer) throw new NotFoundException('Answer not found');
    await this.assertCanModify(
      answer.authorId,
      answer.question.courseId,
      session,
    );

    await this.database
      .delete(schema.courseAnswers)
      .where(eq(schema.courseAnswers.id, id));
    return { message: 'Answer removed' };
  }

  private async requireCourseAccess(courseId: number, session: UserSession) {
    const canManage = await this.courseOwnership.validateCourseOwnership(
      courseId,
      session,
    );
    if (canManage) return { canManage };

    const isEnrolled = await this.studentAccess.isEnrolled(
      courseId,
      session.user.id,
    );
    if (!isEnrolled) {
      throw new ForbiddenException('You must be enrolled in this course');
    }
    return { canManage };
  }

  private async assertCanModify(
    authorId: string,
    courseId: number,
    session: UserSession,
  ) {
    if (authorId === session.user.id) return;
    const canManage = await this.courseOwnership.validateCourseOwnership(
      courseId,
      session,
    );
    if (!canManage) {
      throw new ForbiddenException('You cannot modify this');
    }
  }
}
