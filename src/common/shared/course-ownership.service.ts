import {
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { UserSession } from '@thallesp/nestjs-better-auth';

import { DATABASE_CONNECTION } from '@db/database-connection';
import { schema } from '@db/schema';
import { AuthorizationService } from './authorization.service';
import { InstructorContextService } from './instructor-context.service';

@Injectable()
export class CourseOwnershipService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
    private readonly authorizationService: AuthorizationService,
    private readonly instructorContext: InstructorContextService,
  ) {}

  async validateCourseOwnership(
    courseId: number,
    session: UserSession,
  ): Promise<boolean> {
    if (this.authorizationService.isAdmin(session)) return true;

    const [course] = await this.database
      .select()
      .from(schema.courses)
      .where(eq(schema.courses.id, courseId))
      .limit(1);

    if (!course) throw new NotFoundException('Course not found');

    if (course.teacherId === session.user.id) return true;

    const instructorId =
      await this.instructorContext.tryResolveInstructorId(session);
    return instructorId !== null && course.teacherId === instructorId;
  }

  async validateSectionOwnership(
    sectionId: number,
    session: UserSession,
  ): Promise<boolean> {
    if (this.authorizationService.isAdmin(session)) return true;

    const section = await this.database.query.sections.findFirst({
      where: eq(schema.sections.id, sectionId),
      with: { course: { columns: { teacherId: true } } },
    });

    if (!section) throw new NotFoundException('Section not found');

    if (section.course.teacherId === session.user.id) return true;

    const instructorId =
      await this.instructorContext.tryResolveInstructorId(session);
    return instructorId !== null && section.course.teacherId === instructorId;
  }

  async assertCourseOwnership(courseId: number, session: UserSession) {
    if (!(await this.validateCourseOwnership(courseId, session))) {
      throw new ForbiddenException('You do not own this course');
    }
  }

  async assertSectionOwnership(sectionId: number, session: UserSession) {
    if (!(await this.validateSectionOwnership(sectionId, session))) {
      throw new ForbiddenException('You do not own this section');
    }
  }
}
