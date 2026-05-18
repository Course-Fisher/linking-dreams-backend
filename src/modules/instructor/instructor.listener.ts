import { Inject, Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { eq } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DATABASE_CONNECTION } from '../../common/database/database-connection';
import { schema } from '../../common/database/schema';

@Injectable()
export class InstructorListener {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
  ) {}

  @OnEvent('instructor.profile.approved')
  async handleProfileApproved(payload: { userId: string; profileId: number }) {
    await this.database
      .update(schema.user)
      .set({ role: 'instructor' })
      .where(eq(schema.user.id, payload.userId));
  }
}
