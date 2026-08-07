import { Inject, Injectable, Logger } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import type { AuditTable } from '@decorators/audit-action.decorator';
import { DATABASE_CONNECTION } from '@db/database-connection';
import { schema } from '@db/schema';

const REDACTED_COLUMNS = [
  'password',
  'passwordhash',
  'token',
  'secret',
  'apikey',
  'otp',
];

const IGNORED_COLUMNS = ['updatedAt', 'updated_at'];

export interface AuditDiff {
  before?: Record<string, unknown>;
  after?: Record<string, unknown>;
  changedFields?: string[];
}

@Injectable()
export class AuditSnapshotService {
  private readonly logger = new Logger(AuditSnapshotService.name);

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
  ) {}

  async snapshot(
    table: AuditTable,
    id: string | number | undefined,
  ): Promise<Record<string, unknown> | undefined> {
    if (id === undefined) return undefined;

    try {
      const target = schema[table] as unknown as {
        id: Parameters<typeof eq>[0];
      };
      if (!target?.id) return undefined;

      const isNumeric = /^\d+$/.test(String(id));
      const [row] = await this.database
        .select()
        .from(target as never)
        .where(eq(target.id, isNumeric ? Number(id) : String(id)))
        .limit(1);

      return row ? this.clean(row) : undefined;
    } catch (error) {
      this.logger.warn(
        `Failed to snapshot ${table}#${String(id)}`,
        error instanceof Error ? error.stack : String(error),
      );
      return undefined;
    }
  }

  diff(
    before: Record<string, unknown> | undefined,
    after: Record<string, unknown> | undefined,
  ): AuditDiff {
    if (!before && !after) return {};

    const keys = new Set([
      ...Object.keys(before ?? {}),
      ...Object.keys(after ?? {}),
    ]);

    const changed = [...keys].filter(
      (key) => !equal(before?.[key], after?.[key]),
    );
    if (changed.length === 0) return {};

    return {
      before: before ? pick(before, changed) : undefined,
      after: after ? pick(after, changed) : undefined,
      changedFields: changed,
    };
  }

  private clean(row: Record<string, unknown>): Record<string, unknown> {
    const out: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(row)) {
      if (IGNORED_COLUMNS.includes(key)) continue;
      out[key] = REDACTED_COLUMNS.some((needle) =>
        key.toLowerCase().includes(needle),
      )
        ? '[redacted]'
        : clip(value);
    }
    return out;
  }
}

function pick(source: Record<string, unknown>, keys: string[]) {
  return Object.fromEntries(keys.map((key) => [key, source[key]]));
}

function equal(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (a instanceof Date || b instanceof Date) {
    return (
      String(a instanceof Date ? a.toISOString() : a) ===
      String(b instanceof Date ? b.toISOString() : b)
    );
  }
  if (a === null || b === null || a === undefined || b === undefined) {
    return false;
  }
  if (typeof a === 'object' && typeof b === 'object') {
    return JSON.stringify(a) === JSON.stringify(b);
  }
  return false;
}

function clip(value: unknown): unknown {
  if (typeof value === 'string' && value.length > 500) {
    return `${value.slice(0, 500)}…`;
  }
  if (value instanceof Date) return value.toISOString();
  return value;
}
