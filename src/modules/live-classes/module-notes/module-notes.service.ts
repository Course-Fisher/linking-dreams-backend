import {
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { UserSession } from '@thallesp/nestjs-better-auth';
import { and, asc, eq, inArray, sql, type SQL } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DATABASE_CONNECTION } from '@db/database-connection';
import { schema } from '@db/schema';
import { AuthorizationService } from '@shared/authorization.service';
import { CourseOwnershipService } from '@shared/course-ownership.service';
import { DocumentsService } from '@shared/documents.service';
import { StudentCourseAccessService } from '@shared/student-course-access.service';
import { CourseModulesService } from '../course-modules/course-modules.service';
import { CreateModuleNoteDto } from './dto/create-module-note.dto';
import { UpdateModuleNoteDto } from './dto/update-module-note.dto';

@Injectable()
export class ModuleNotesService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
    private readonly courseOwnership: CourseOwnershipService,
    private readonly studentAccess: StudentCourseAccessService,
    private readonly documentsService: DocumentsService,
    private readonly courseModulesService: CourseModulesService,
    private readonly authorizationService: AuthorizationService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  private recipientExists(studentId: string): SQL {
    return sql`EXISTS (SELECT 1 FROM ${schema.moduleNoteRecipients} WHERE ${schema.moduleNoteRecipients.noteId} = ${schema.moduleNotes.id} AND ${schema.moduleNoteRecipients.studentId} = ${studentId})`;
  }

  private async setRecipients(
    courseId: number,
    noteId: number,
    studentIds: string[],
  ) {
    const enrolled = await this.studentAccess.getEnrolledStudentIds(
      courseId,
      studentIds,
    );
    const notEnrolled = studentIds.filter((id) => !enrolled.has(id));
    if (notEnrolled.length) {
      throw new ForbiddenException(
        'One or more target students are not enrolled in this course',
      );
    }
    await this.database
      .delete(schema.moduleNoteRecipients)
      .where(eq(schema.moduleNoteRecipients.noteId, noteId));
    if (studentIds.length) {
      await this.database
        .insert(schema.moduleNoteRecipients)
        .values(studentIds.map((studentId) => ({ noteId, studentId })));
    }
  }

  private async withRecipientsMany<T extends { id: number }>(rows: T[]) {
    if (rows.length === 0) return [];
    const recs = await this.database
      .select({
        noteId: schema.moduleNoteRecipients.noteId,
        studentId: schema.moduleNoteRecipients.studentId,
      })
      .from(schema.moduleNoteRecipients)
      .where(
        inArray(
          schema.moduleNoteRecipients.noteId,
          rows.map((r) => r.id),
        ),
      );
    const byNote = new Map<number, string[]>();
    for (const rec of recs) {
      const list = byNote.get(rec.noteId);
      if (list) list.push(rec.studentId);
      else byNote.set(rec.noteId, [rec.studentId]);
    }
    return rows.map((r) => ({ ...r, recipientIds: byNote.get(r.id) ?? [] }));
  }

  private async isRecipient(noteId: number, studentId: string) {
    const row = await this.database.query.moduleNoteRecipients.findFirst({
      columns: { id: true },
      where: and(
        eq(schema.moduleNoteRecipients.noteId, noteId),
        eq(schema.moduleNoteRecipients.studentId, studentId),
      ),
    });
    return Boolean(row);
  }

  private async withFiles<T extends { id: number }>(note: T) {
    const doc = await this.documentsService.findByOwner('module_note', note.id);
    return { ...note, files: doc?.files ?? [] };
  }

  private async withFilesMany<T extends { id: number }>(notes: T[]) {
    if (notes.length === 0) return [];
    const docs = await this.documentsService.findByOwners(
      'module_note',
      notes.map((n) => n.id),
    );
    const filesByOwner = new Map(
      docs.map((d) => [d.ownerId, d.files] as const),
    );
    return notes.map((n) => ({ ...n, files: filesByOwner.get(n.id) ?? [] }));
  }

  async create(
    moduleId: number,
    dto: CreateModuleNoteDto,
    session: UserSession,
  ) {
    const courseId =
      await this.courseModulesService.resolveModuleCourseId(moduleId);
    await this.courseOwnership.assertCourseOwnership(courseId, session);

    const { studentIds = [], files, isPublished, ...rest } = dto;
    const scope = studentIds.length ? 'student' : 'module';

    if (scope === 'student') {
      const enrolled = await this.studentAccess.getEnrolledStudentIds(
        courseId,
        studentIds,
      );
      const notEnrolled = studentIds.filter((id) => !enrolled.has(id));
      if (notEnrolled.length) {
        throw new ForbiddenException(
          'One or more target students are not enrolled in this course',
        );
      }
    }

    const [note] = await this.database
      .insert(schema.moduleNotes)
      .values({
        ...rest,
        moduleId,
        courseId,
        scope,
        isPublished: isPublished ?? false,
        createdBy: session.user.id,
        isAdminCreated: this.authorizationService.isAdmin(session),
      })
      .returning();

    if (scope === 'student') {
      await this.database
        .insert(schema.moduleNoteRecipients)
        .values(
          studentIds.map((studentId) => ({ noteId: note.id, studentId })),
        );
    }

    if (files?.length) {
      await this.documentsService.upsertForOwner('module_note', note.id, {
        files,
      });
    }

    this.eventEmitter.emit('module.note.created', {
      noteId: note.id,
      moduleId,
      courseId,
      title: note.title,
      studentIds:
        scope === 'student'
          ? studentIds
          : await this.studentAccess.getModuleAudienceStudentIds(
              moduleId,
              courseId,
            ),
    });

    return { ...(await this.withFiles(note)), recipientIds: studentIds };
  }

  async findAllForInstructor(moduleId: number, session: UserSession) {
    const courseId =
      await this.courseModulesService.resolveModuleCourseId(moduleId);
    await this.courseOwnership.assertCourseOwnership(courseId, session);

    const rows = await this.database.query.moduleNotes.findMany({
      where: eq(schema.moduleNotes.moduleId, moduleId),
      orderBy: asc(schema.moduleNotes.createdAt),
    });
    return this.withRecipientsMany(await this.withFilesMany(rows));
  }

  async findAllForStudent(moduleId: number, session: UserSession) {
    const courseId =
      await this.courseModulesService.resolveModuleCourseId(moduleId);
    const hasAccess = await this.studentAccess.hasModuleAccess(
      moduleId,
      courseId,
      session.user.id,
    );
    if (!hasAccess) {
      throw new ForbiddenException('You do not have access to this module');
    }

    const rows = await this.database
      .select()
      .from(schema.moduleNotes)
      .where(
        and(
          eq(schema.moduleNotes.moduleId, moduleId),
          eq(schema.moduleNotes.isPublished, true),
          sql`(${schema.moduleNotes.scope} = 'module' OR ${this.recipientExists(session.user.id)})`,
        ),
      )
      .orderBy(asc(schema.moduleNotes.createdAt));

    return this.withFilesMany(
      rows.map(({ createdBy, ...publicNote }) => publicNote),
    );
  }

  async findOne(noteId: number, session: UserSession) {
    const note = await this.database.query.moduleNotes.findFirst({
      where: eq(schema.moduleNotes.id, noteId),
    });
    if (!note) throw new NotFoundException('Note not found');

    if (
      await this.courseOwnership.validateCourseOwnership(note.courseId, session)
    ) {
      const [withRecipients] = await this.withRecipientsMany([note]);
      return {
        ...(await this.withFiles(note)),
        recipientIds: withRecipients.recipientIds,
      };
    }

    if (!note.isPublished) throw new NotFoundException('Note not found');
    const hasAccess = await this.studentAccess.hasModuleAccess(
      note.moduleId,
      note.courseId,
      session.user.id,
    );
    if (!hasAccess) {
      throw new ForbiddenException('You do not have access to this module');
    }
    if (
      note.scope === 'student' &&
      !(await this.isRecipient(noteId, session.user.id))
    ) {
      throw new NotFoundException('Note not found');
    }
    const { createdBy, ...publicNote } = note;
    return this.withFiles(publicNote);
  }

  async update(noteId: number, dto: UpdateModuleNoteDto, session: UserSession) {
    const current = await this.database.query.moduleNotes.findFirst({
      where: eq(schema.moduleNotes.id, noteId),
    });
    if (!current) throw new NotFoundException('Note not found');
    await this.courseOwnership.assertCourseOwnership(current.courseId, session);

    const { studentIds, files, ...rest } = dto;
    const targetingChanged = studentIds !== undefined;
    const newScope = targetingChanged
      ? studentIds.length
        ? ('student' as const)
        : ('module' as const)
      : undefined;

    const [updated] = await this.database
      .update(schema.moduleNotes)
      .set({ ...rest, ...(newScope && { scope: newScope }) })
      .where(eq(schema.moduleNotes.id, noteId))
      .returning();

    if (targetingChanged) {
      await this.setRecipients(current.courseId, noteId, studentIds ?? []);
    }
    if (files !== undefined) {
      await this.documentsService.upsertForOwner('module_note', noteId, {
        files,
      });
    }

    const [withRecipients] = await this.withRecipientsMany([updated]);
    return {
      ...(await this.withFiles(updated)),
      recipientIds: withRecipients.recipientIds,
    };
  }

  async remove(noteId: number, session: UserSession) {
    const current = await this.database.query.moduleNotes.findFirst({
      where: eq(schema.moduleNotes.id, noteId),
    });
    if (!current) throw new NotFoundException('Note not found');
    await this.courseOwnership.assertCourseOwnership(current.courseId, session);

    await this.database
      .delete(schema.moduleNotes)
      .where(eq(schema.moduleNotes.id, noteId));
    await this.documentsService.deleteForOwner('module_note', noteId);

    return { success: true };
  }
}
