import {
  Controller,
  Get,
  Inject,
  NotFoundException,
  Param,
} from '@nestjs/common';
import { OptionalAuth } from '@thallesp/nestjs-better-auth';
import { eq } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DATABASE_CONNECTION } from '@db/database-connection';
import { schema } from '@db/schema';
import { InstructorPublicProfileService } from './instructor-public-profile.service';

@OptionalAuth()
@Controller('instructors')
export class InstructorsPublicController {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
    private readonly publicProfile: InstructorPublicProfileService,
  ) {}

  @Get(':id')
  async findOne(@Param('id') id: string) {
    const [instructorProfile] = await this.database
      .select({
        userId: schema.instructorProfiles.userId,
        name: schema.user.name,
        image: schema.user.image,
      })
      .from(schema.instructorProfiles)
      .innerJoin(
        schema.user,
        eq(schema.instructorProfiles.userId, schema.user.id),
      )
      .where(eq(schema.instructorProfiles.userId, id))
      .limit(1);

    if (!instructorProfile) {
      throw new NotFoundException('Instructor not found');
    }

    const { bio, stats } = await this.publicProfile.getPublicProfile(id);

    return {
      id: instructorProfile.userId,
      name: instructorProfile.name,
      image: instructorProfile.image,
      bio,
      stats,
    };
  }
}
