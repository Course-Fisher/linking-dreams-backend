import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { UserSession } from '@thallesp/nestjs-better-auth';
import { and, asc, desc, eq, sql } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { StorageService } from '@storage/storage.service';
import { DATABASE_CONNECTION } from '@db/database-connection';
import { schema } from '@db/schema';
import { AuthorizationService } from '@shared/authorization.service';
import { CourseOwnershipService } from '@shared/course-ownership.service';
import { paginate } from '@utils/pagination.util';
import {
  type CertificateFormat,
  type CertificateTemplateData,
  CertificatesRenderService,
} from './certificates-render.service';
import { UpsertCertificateTemplateDto } from './dto/upsert-certificate-template.dto';

const DEFAULT_TEMPLATE: CertificateTemplateData = {
  title: 'Certificate of Completion',
  body: 'This is to certify that {studentName} has successfully completed the course {courseName}.',
  accentColor: '#4f46e5',
};

export interface CertificateTemplateFiles {
  logo?: Express.Multer.File[];
  signature?: Express.Multer.File[];
}

export interface FindForCourseOptions {
  page?: number;
  limit?: number;
  sortBy?: string;
  sortOrder?: string;
}

const ALLOWED_SORT_FIELDS = new Set(['issuedAt']);

@Injectable()
export class CertificatesService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
    private readonly eventEmitter: EventEmitter2,
    private readonly courseOwnership: CourseOwnershipService,
    private readonly authorization: AuthorizationService,
    private readonly storage: StorageService,
    private readonly renderService: CertificatesRenderService,
    private readonly config: ConfigService,
  ) {}

  async issueForCompletion(studentId: string, courseId: number) {
    const template = await this.getActiveTemplate(courseId);
    if (!template) {
      const course = await this.database.query.courses.findFirst({
        where: eq(schema.courses.id, courseId),
        columns: { hasCertificate: true },
      });
      if (!course?.hasCertificate) return undefined;
    }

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

  async findForCourse(
    courseId: number,
    session: UserSession,
    options?: FindForCourseOptions,
  ) {
    const canManage = await this.courseOwnership.validateCourseOwnership(
      courseId,
      session,
    );
    if (!canManage) {
      throw new ForbiddenException('You do not manage this course');
    }

    const { page = 1, limit = 10, sortBy, sortOrder } = options ?? {};

    let orderBy;
    if (sortBy && ALLOWED_SORT_FIELDS.has(sortBy)) {
      const dir = sortOrder === 'asc' ? asc : desc;
      if (sortBy === 'studentName') {
        orderBy = dir(sql`LOWER("student"."name")`);
      } else {
        orderBy = dir(schema.certificates.issuedAt);
      }
    } else {
      orderBy = desc(schema.certificates.issuedAt);
    }

    const rows = await this.database.query.certificates.findMany({
      where: eq(schema.certificates.courseId, courseId),
      orderBy,
      limit: limit + 1,
      offset: (page - 1) * limit,
      with: {
        student: {
          columns: { id: true, name: true, email: true, image: true },
        },
      },
    });

    return paginate(rows, limit, page);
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

  private getActiveTemplate(courseId: number) {
    return this.database.query.certificateTemplates.findFirst({
      where: and(
        eq(schema.certificateTemplates.courseId, courseId),
        eq(schema.certificateTemplates.isActive, true),
      ),
    });
  }

  async getTemplate(courseId: number, session: UserSession) {
    await this.courseOwnership.assertCourseOwnership(courseId, session);
    const template = await this.database.query.certificateTemplates.findFirst({
      where: eq(schema.certificateTemplates.courseId, courseId),
    });
    return template ?? null;
  }

  async upsertTemplate(
    courseId: number,
    dto: UpsertCertificateTemplateDto,
    files: CertificateTemplateFiles,
    session: UserSession,
  ) {
    await this.courseOwnership.assertCourseOwnership(courseId, session);

    const [logo, signature] = await Promise.all([
      files.logo?.[0]
        ? this.storage.uploadPublic(files.logo[0], 'certificate-templates')
        : undefined,
      files.signature?.[0]
        ? this.storage.uploadPublic(files.signature[0], 'certificate-templates')
        : undefined,
    ]);

    const values = {
      ...(dto.title !== undefined && { title: dto.title }),
      ...(dto.body !== undefined && { body: dto.body }),
      ...(dto.signatureName !== undefined && {
        signatureName: dto.signatureName,
      }),
      ...(dto.signatureTitle !== undefined && {
        signatureTitle: dto.signatureTitle,
      }),
      ...(dto.accentColor !== undefined && { accentColor: dto.accentColor }),
      ...(dto.isActive !== undefined && { isActive: dto.isActive }),
      ...(logo && {
        logoImageUrl: logo.url,
        logoImageKey: logo.key,
      }),
      ...(signature && {
        signatureImageUrl: signature.url,
        signatureImageKey: signature.key,
      }),
    };

    const existing = await this.database.query.certificateTemplates.findFirst({
      where: eq(schema.certificateTemplates.courseId, courseId),
    });

    if (!existing) {
      const [created] = await this.database
        .insert(schema.certificateTemplates)
        .values({ courseId, ...values })
        .returning();
      return created;
    }

    const [updated] = await this.database
      .update(schema.certificateTemplates)
      .set(values)
      .where(eq(schema.certificateTemplates.id, existing.id))
      .returning();
    return updated;
  }

  async findEligible(courseId: number, session: UserSession) {
    await this.courseOwnership.assertCourseOwnership(courseId, session);

    const rows = await this.database
      .select({
        studentId: schema.enrollments.studentId,
        completedAt: schema.enrollments.completedAt,
        student: {
          id: schema.user.id,
          name: schema.user.name,
          email: schema.user.email,
          image: schema.user.image,
        },
        certificateId: schema.certificates.id,
      })
      .from(schema.enrollments)
      .innerJoin(schema.user, eq(schema.enrollments.studentId, schema.user.id))
      .leftJoin(
        schema.certificates,
        and(
          eq(schema.certificates.studentId, schema.enrollments.studentId),
          eq(schema.certificates.courseId, schema.enrollments.courseId),
        ),
      )
      .where(
        and(
          eq(schema.enrollments.courseId, courseId),
          eq(schema.enrollments.status, 'completed'),
        ),
      )
      .orderBy(desc(schema.enrollments.completedAt));

    return rows.map(({ certificateId, ...row }) => ({
      ...row,
      alreadyIssued: certificateId !== null,
    }));
  }

  async issueManually(
    courseId: number,
    studentId: string,
    session: UserSession,
  ) {
    await this.courseOwnership.assertCourseOwnership(courseId, session);

    const enrollment = await this.database.query.enrollments.findFirst({
      where: and(
        eq(schema.enrollments.courseId, courseId),
        eq(schema.enrollments.studentId, studentId),
      ),
      columns: { status: true },
    });
    if (!enrollment || enrollment.status !== 'completed') {
      throw new BadRequestException(
        'The student has not completed this course yet',
      );
    }

    const certificate = await this.issueForCompletion(studentId, courseId);
    if (!certificate) {
      throw new BadRequestException(
        'Turn on certificates for this course or activate a template first',
      );
    }
    return certificate;
  }

  async download(
    uid: string,
    format: CertificateFormat,
    session: UserSession,
  ): Promise<{ buffer: Buffer; contentType: string; filename: string }> {
    const certificate = await this.database.query.certificates.findFirst({
      where: eq(schema.certificates.uid, uid),
      with: {
        student: { columns: { id: true, name: true } },
        course: { columns: { id: true, title: true } },
      },
    });
    if (!certificate) throw new NotFoundException('Certificate not found');

    const isOwner = certificate.studentId === session.user.id;
    const canManage =
      isOwner ||
      (await this.courseOwnership.validateCourseOwnership(
        certificate.courseId,
        session,
      ));
    if (!canManage) {
      throw new ForbiddenException('You cannot download this certificate');
    }

    const template = await this.database.query.certificateTemplates.findFirst({
      where: eq(schema.certificateTemplates.courseId, certificate.courseId),
    });

    const frontendUrl = this.config.get<string>('FRONTEND_URL') ?? '';
    const buffer = await this.renderService.render(
      {
        studentName: certificate.student.name,
        courseTitle: certificate.course.title,
        issuedAt: certificate.issuedAt,
        uid: certificate.uid,
        verifyUrl: `${frontendUrl}/verify-certificate/${certificate.uid}`,
        template: template ?? DEFAULT_TEMPLATE,
      },
      format,
    );

    const { contentType, ext } = CertificatesRenderService.FORMATS[format];
    const filename = `certificate-${slugify(certificate.course.title)}.${ext}`;
    return { buffer, contentType, filename };
  }
}

function slugify(value: string): string {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '')
      .slice(0, 60) || 'certificate'
  );
}
