import {
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { UserSession } from '@thallesp/nestjs-better-auth';
import { and, asc, count, eq, inArray, sql, type SQL } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DATABASE_CONNECTION } from '@db/database-connection';
import { schema } from '@db/schema';
import { AuthorizationService } from '@shared/authorization.service';
import { CourseOwnershipService } from '@shared/course-ownership.service';
import { DocumentsService } from '@shared/documents.service';
import { StudentCourseAccessService } from '@shared/student-course-access.service';
import { CourseModulesService } from '../course-modules/course-modules.service';
import { CreateModuleResourceDto } from './dto/create-module-resource.dto';
import { UpdateModuleResourceDto } from './dto/update-module-resource.dto';

@Injectable()
export class ModuleResourcesService {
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
    return sql`EXISTS (SELECT 1 FROM ${schema.moduleResourceRecipients} WHERE ${schema.moduleResourceRecipients.resourceId} = ${schema.moduleResources.id} AND ${schema.moduleResourceRecipients.studentId} = ${studentId})`;
  }

  private async setRecipients(
    courseId: number,
    resourceId: number,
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
      .delete(schema.moduleResourceRecipients)
      .where(eq(schema.moduleResourceRecipients.resourceId, resourceId));
    if (studentIds.length) {
      await this.database
        .insert(schema.moduleResourceRecipients)
        .values(studentIds.map((studentId) => ({ resourceId, studentId })));
    }
  }

  private async withRecipientsMany<T extends { id: number }>(rows: T[]) {
    if (rows.length === 0) return [];
    const recs = await this.database
      .select({
        resourceId: schema.moduleResourceRecipients.resourceId,
        studentId: schema.moduleResourceRecipients.studentId,
      })
      .from(schema.moduleResourceRecipients)
      .where(
        inArray(
          schema.moduleResourceRecipients.resourceId,
          rows.map((r) => r.id),
        ),
      );
    const byResource = new Map<number, string[]>();
    for (const rec of recs) {
      const list = byResource.get(rec.resourceId);
      if (list) list.push(rec.studentId);
      else byResource.set(rec.resourceId, [rec.studentId]);
    }
    return rows.map((r) => ({
      ...r,
      recipientIds: byResource.get(r.id) ?? [],
    }));
  }

  private async isRecipient(resourceId: number, studentId: string) {
    const row = await this.database.query.moduleResourceRecipients.findFirst({
      columns: { id: true },
      where: and(
        eq(schema.moduleResourceRecipients.resourceId, resourceId),
        eq(schema.moduleResourceRecipients.studentId, studentId),
      ),
    });
    return Boolean(row);
  }

  private async withFiles<T extends { id: number }>(resource: T) {
    const doc = await this.documentsService.findByOwner(
      'module_resource',
      resource.id,
    );
    return { ...resource, files: doc?.files ?? [] };
  }

  private async withFilesMany<T extends { id: number }>(resources: T[]) {
    if (resources.length === 0) return [];
    const docs = await this.documentsService.findByOwners(
      'module_resource',
      resources.map((r) => r.id),
    );
    const filesByOwner = new Map(
      docs.map((d) => [d.ownerId, d.files] as const),
    );
    return resources.map((r) => ({
      ...r,
      files: filesByOwner.get(r.id) ?? [],
    }));
  }

  async create(
    moduleId: number,
    dto: CreateModuleResourceDto,
    session: UserSession,
  ) {
    const courseId =
      await this.courseModulesService.resolveModuleCourseId(moduleId);
    await this.courseOwnership.assertCourseOwnership(courseId, session);

    const { studentIds = [], files, ...rest } = dto;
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

    const [{ count: maxOrder }] = await this.database
      .select({ count: count(schema.moduleResources.order) })
      .from(schema.moduleResources)
      .where(eq(schema.moduleResources.moduleId, moduleId))
      .limit(1);

    const [resource] = await this.database
      .insert(schema.moduleResources)
      .values({
        ...rest,
        moduleId,
        courseId,
        scope,
        type: dto.type ?? 'link',
        order: maxOrder + 1,
        createdBy: session.user.id,
        isAdminCreated: this.authorizationService.isAdmin(session),
      })
      .returning();

    if (scope === 'student') {
      await this.database.insert(schema.moduleResourceRecipients).values(
        studentIds.map((studentId) => ({
          resourceId: resource.id,
          studentId,
        })),
      );
    }

    if (files?.length) {
      await this.documentsService.upsertForOwner(
        'module_resource',
        resource.id,
        { files },
      );
    }

    this.eventEmitter.emit('module.resource.created', {
      resourceId: resource.id,
      moduleId,
      courseId,
      title: resource.title,
      studentIds:
        scope === 'student'
          ? studentIds
          : await this.studentAccess.getModuleAudienceStudentIds(
              moduleId,
              courseId,
            ),
    });

    return { ...(await this.withFiles(resource)), recipientIds: studentIds };
  }

  async findAllForInstructor(moduleId: number, session: UserSession) {
    const courseId =
      await this.courseModulesService.resolveModuleCourseId(moduleId);
    await this.courseOwnership.assertCourseOwnership(courseId, session);

    const rows = await this.database.query.moduleResources.findMany({
      where: eq(schema.moduleResources.moduleId, moduleId),
      orderBy: asc(schema.moduleResources.order),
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
      .from(schema.moduleResources)
      .where(
        and(
          eq(schema.moduleResources.moduleId, moduleId),
          sql`(${schema.moduleResources.scope} = 'module' OR ${this.recipientExists(session.user.id)})`,
        ),
      )
      .orderBy(asc(schema.moduleResources.order));

    return this.withFilesMany(
      rows.map(({ createdBy, ...publicResource }) => publicResource),
    );
  }

  async findOne(resourceId: number, session: UserSession) {
    const resource = await this.database.query.moduleResources.findFirst({
      where: eq(schema.moduleResources.id, resourceId),
    });
    if (!resource) throw new NotFoundException('Resource not found');

    if (
      await this.courseOwnership.validateCourseOwnership(
        resource.courseId,
        session,
      )
    ) {
      const [withRecipients] = await this.withRecipientsMany([resource]);
      return {
        ...(await this.withFiles(resource)),
        recipientIds: withRecipients.recipientIds,
      };
    }

    const hasAccess = await this.studentAccess.hasModuleAccess(
      resource.moduleId,
      resource.courseId,
      session.user.id,
    );
    if (!hasAccess) {
      throw new ForbiddenException('You do not have access to this module');
    }
    if (
      resource.scope === 'student' &&
      !(await this.isRecipient(resourceId, session.user.id))
    ) {
      throw new NotFoundException('Resource not found');
    }
    const { createdBy, ...publicResource } = resource;
    return this.withFiles(publicResource);
  }

  async update(
    resourceId: number,
    dto: UpdateModuleResourceDto,
    session: UserSession,
  ) {
    const current = await this.database.query.moduleResources.findFirst({
      where: eq(schema.moduleResources.id, resourceId),
    });
    if (!current) throw new NotFoundException('Resource not found');
    await this.courseOwnership.assertCourseOwnership(current.courseId, session);

    const { studentIds, files, ...rest } = dto;
    const targetingChanged = studentIds !== undefined;
    const newScope = targetingChanged
      ? studentIds.length
        ? ('student' as const)
        : ('module' as const)
      : undefined;

    const [updated] = await this.database
      .update(schema.moduleResources)
      .set({ ...rest, ...(newScope && { scope: newScope }) })
      .where(eq(schema.moduleResources.id, resourceId))
      .returning();

    if (targetingChanged) {
      await this.setRecipients(current.courseId, resourceId, studentIds ?? []);
    }
    if (files !== undefined) {
      await this.documentsService.upsertForOwner(
        'module_resource',
        resourceId,
        { files },
      );
    }

    const [withRecipients] = await this.withRecipientsMany([updated]);
    return {
      ...(await this.withFiles(updated)),
      recipientIds: withRecipients.recipientIds,
    };
  }

  async remove(resourceId: number, session: UserSession) {
    const current = await this.database.query.moduleResources.findFirst({
      where: eq(schema.moduleResources.id, resourceId),
    });
    if (!current) throw new NotFoundException('Resource not found');
    await this.courseOwnership.assertCourseOwnership(current.courseId, session);

    await this.database
      .delete(schema.moduleResources)
      .where(eq(schema.moduleResources.id, resourceId));
    await this.documentsService.deleteForOwner('module_resource', resourceId);

    return { success: true };
  }

  async reorder(
    moduleId: number,
    orders: { id: number; order: number }[],
    session: UserSession,
  ) {
    const courseId =
      await this.courseModulesService.resolveModuleCourseId(moduleId);
    await this.courseOwnership.assertCourseOwnership(courseId, session);

    const caseExpr = sql`(CASE ${sql.join(
      orders.map(
        ({ id, order }) =>
          sql`WHEN ${schema.moduleResources.id} = ${id} THEN ${order}`,
      ),
      sql` `,
    )} END)::integer`;

    await this.database
      .update(schema.moduleResources)
      .set({ order: caseExpr })
      .where(
        and(
          inArray(
            schema.moduleResources.id,
            orders.map((o) => o.id),
          ),
          eq(schema.moduleResources.moduleId, moduleId),
        ),
      );

    return { success: true };
  }
}
