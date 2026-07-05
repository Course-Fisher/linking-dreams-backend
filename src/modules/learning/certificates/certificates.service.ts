import { randomUUID } from 'node:crypto';
import {
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { UserSession } from '@thallesp/nestjs-better-auth';
import { and, desc, eq } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DATABASE_CONNECTION } from '../../../common/database/database-connection';
import { schema } from '../../../common/database/schema';
import { AuthorizationService } from '../../../common/shared/authorization.service';
import { CourseOwnershipService } from '../../../common/shared/course-ownership.service';

@Injectable()
export class CertificatesService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
    private readonly eventEmitter: EventEmitter2,
    private readonly courseOwnership: CourseOwnershipService,
    private readonly authorization: AuthorizationService,
  ) {}

  async issueForCompletion(studentId: string, courseId: number) {
    const existing = await this.database.query.certificates.findFirst({
      where: and(
        eq(schema.certificates.studentId, studentId),
        eq(schema.certificates.courseId, courseId),
      ),
    });
    if (existing) return existing;

    const [created] = await this.database
      .insert(schema.certificates)
      .values({ studentId, courseId, uid: randomUUID() })
      .onConflictDoNothing({
        target: [schema.certificates.studentId, schema.certificates.courseId],
      })
      .returning();

    const certificate =
      created ??
      (await this.database.query.certificates.findFirst({
        where: and(
          eq(schema.certificates.studentId, studentId),
          eq(schema.certificates.courseId, courseId),
        ),
      }));

    if (created && certificate) {
      const course = await this.database.query.courses.findFirst({
        where: eq(schema.courses.id, courseId),
        columns: { title: true },
      });

      this.eventEmitter.emit('certificate.issued', {
        certificateId: certificate.id,
        studentId,
        courseId,
        courseTitle: course?.title ?? 'your course',
        uid: certificate.uid,
      });
    }

    return certificate;
  }

  async findMine(session: UserSession) {
    return this.database.query.certificates.findMany({
      where: eq(schema.certificates.studentId, session.user.id),
      orderBy: desc(schema.certificates.issuedAt),
      with: {
        course: {
          columns: { id: true, title: true, slug: true, thumbnail: true },
        },
      },
    });
  }

  async findForCourse(courseId: number, session: UserSession) {
    const canManage = await this.courseOwnership.validateCourseOwnership(
      courseId,
      session,
    );
    if (!canManage) {
      throw new ForbiddenException('You do not manage this course');
    }

    return this.database.query.certificates.findMany({
      where: eq(schema.certificates.courseId, courseId),
      orderBy: desc(schema.certificates.issuedAt),
      with: {
        student: {
          columns: { id: true, name: true, email: true, image: true },
        },
      },
    });
  }

  async findAll(session: UserSession) {
    if (!this.authorization.isAdmin(session)) {
      throw new ForbiddenException('Admins only');
    }

    return this.database.query.certificates.findMany({
      orderBy: desc(schema.certificates.issuedAt),
      with: {
        student: { columns: { id: true, name: true, email: true } },
        course: { columns: { id: true, title: true, slug: true } },
      },
    });
  }

  async verify(uid: string) {
    const certificate = await this.database.query.certificates.findFirst({
      where: eq(schema.certificates.uid, uid),
      columns: { uid: true, issuedAt: true },
      with: {
        student: { columns: { name: true } },
        course: { columns: { title: true } },
      },
    });

    if (!certificate) {
      throw new NotFoundException('Certificate not found');
    }

    return {
      uid: certificate.uid,
      issuedAt: certificate.issuedAt,
      studentName: certificate.student.name,
      courseTitle: certificate.course.title,
      valid: true,
    };
  }
}
