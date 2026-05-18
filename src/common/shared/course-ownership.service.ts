import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { UserSession } from '@thallesp/nestjs-better-auth';

import { DATABASE_CONNECTION } from '../database/database-connection';
import { schema } from '../database/schema';
import { AuthorizationService } from '../../modules/content/common/authorization.service';

@Injectable()
export class CourseOwnershipService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
    private readonly authorizationService: AuthorizationService,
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
    return course.teacherId === session.user.id;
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
    return section.course.teacherId === session.user.id;
  }
}
