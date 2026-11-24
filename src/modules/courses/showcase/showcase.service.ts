import {
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { UserSession } from '@thallesp/nestjs-better-auth';
import { and, asc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DATABASE_CONNECTION } from '@db/database-connection';
import { schema } from '@db/schema';
import { MemberScopeService } from '@shared/member-scope.service';
import {
  SHOWCASE_RAIL_TITLES,
  SetShowcaseRailDto,
  type ShowcaseRailKey,
} from './dto/set-showcase-rail.dto';

@Injectable()
export class ShowcaseService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
    private readonly memberScope: MemberScopeService,
  ) {}

  async listRails(params: { key?: ShowcaseRailKey; categoryId?: number }) {
    const rails = await this.database.query.showcaseRails.findMany({
      where: and(
        params.key ? eq(schema.showcaseRails.key, params.key) : undefined,
        params.categoryId !== undefined
          ? eq(schema.showcaseRails.categoryId, params.categoryId)
          : undefined,
      ),
      with: {
        category: { columns: { id: true, title: true } },
        courses: {
          orderBy: asc(schema.showcaseRailCourses.position),
          with: {
            course: {
              columns: {
                id: true,
                title: true,
                thumbnail: true,
                isPublished: true,
                isHiddenFromApp: true,
              },
            },
          },
        },
      },
      orderBy: asc(schema.showcaseRails.id),
    });
    return rails;
  }

  async setRail(dto: SetShowcaseRailDto, session: UserSession) {
    const categoryId = dto.categoryId ?? null;
    const courseIds = [...new Set(dto.courseIds)];

    if (categoryId === null) {
      const scopes = await this.memberScope.scopesFor(session);
      if (scopes) throw new ForbiddenException('errors.forbidden');
    } else {
      const category = await this.database.query.categories.findFirst({
        where: eq(schema.categories.id, categoryId),
        columns: { id: true },
      });
      if (!category) throw new NotFoundException('Category not found');
    }

    await this.memberScope.assertCoursesInScope(session, courseIds);

    if (courseIds.length > 0) {
      const existing = await this.database
        .select({ id: schema.courses.id })
        .from(schema.courses)
        .where(inArray(schema.courses.id, courseIds));
      if (existing.length !== courseIds.length) {
        throw new NotFoundException('One or more courses not found');
      }
    }

    const railId = await this.database.transaction(async (tx) => {
      await tx.execute(
        sql`SELECT pg_advisory_xact_lock(hashtext(${`showcase_rail:${dto.key}:${categoryId ?? 'global'}`}))`,
      );

      const found = await tx.query.showcaseRails.findFirst({
        where: and(
          eq(schema.showcaseRails.key, dto.key),
          categoryId === null
            ? isNull(schema.showcaseRails.categoryId)
            : eq(schema.showcaseRails.categoryId, categoryId),
        ),
        columns: { id: true },
      });

      let id: number;
      if (found) {
        id = found.id;
        const changes = {
          ...(dto.title !== undefined && { title: dto.title }),
          ...(dto.isActive !== undefined && { isActive: dto.isActive }),
        };
        if (Object.keys(changes).length > 0) {
          await tx
            .update(schema.showcaseRails)
            .set(changes)
            .where(eq(schema.showcaseRails.id, id));
        }
      } else {
        const [created] = await tx
          .insert(schema.showcaseRails)
          .values({
            key: dto.key,
            categoryId,
            title: dto.title ?? SHOWCASE_RAIL_TITLES[dto.key],
            isActive: dto.isActive ?? true,
          })
          .returning({ id: schema.showcaseRails.id });
        id = created.id;
      }

      await tx
        .delete(schema.showcaseRailCourses)
        .where(eq(schema.showcaseRailCourses.railId, id));
      if (courseIds.length > 0) {
        await tx.insert(schema.showcaseRailCourses).values(
          courseIds.map((courseId, position) => ({
            railId: id,
            courseId,
            position,
          })),
        );
      }
      return id;
    });

    const [rail] = await this.database.query.showcaseRails.findMany({
      where: eq(schema.showcaseRails.id, railId),
      with: {
        category: { columns: { id: true, title: true } },
        courses: {
          orderBy: asc(schema.showcaseRailCourses.position),
          with: {
            course: { columns: { id: true, title: true, thumbnail: true } },
          },
        },
      },
    });
    return rail;
  }

  async removeRail(id: number, session: UserSession) {
    const rail = await this.database.query.showcaseRails.findFirst({
      where: eq(schema.showcaseRails.id, id),
      with: { courses: { columns: { courseId: true } } },
    });
    if (!rail) throw new NotFoundException();

    if (rail.categoryId === null) {
      const scopes = await this.memberScope.scopesFor(session);
      if (scopes) throw new ForbiddenException('errors.forbidden');
    } else {
      await this.memberScope.assertCoursesInScope(
        session,
        rail.courses.map((c) => c.courseId),
      );
    }

    await this.database
      .delete(schema.showcaseRails)
      .where(eq(schema.showcaseRails.id, id));
    return { id };
  }
}
