import { Inject, Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DATABASE_CONNECTION } from '../../../common/database/database-connection';
import { schema } from '../../../common/database/schema';
import { UpdateSettingsDto } from './dto/update-settings.dto';

@Injectable()
export class SettingsService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
  ) {}

  async get() {
    const existing = await this.database.query.appSettings.findFirst();
    if (existing) return existing;

    const [created] = await this.database
      .insert(schema.appSettings)
      .values({})
      .returning();
    return created;
  }

  async update(updateSettingsDto: UpdateSettingsDto) {
    const current = await this.get();

    const [updated] = await this.database
      .update(schema.appSettings)
      .set(updateSettingsDto)
      .where(eq(schema.appSettings.id, current.id))
      .returning();

    return updated;
  }
}
