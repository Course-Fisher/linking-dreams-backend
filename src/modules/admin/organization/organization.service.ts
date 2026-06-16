import { Inject, Injectable, OnApplicationBootstrap } from '@nestjs/common';
import { AuthService } from '@thallesp/nestjs-better-auth';
import { eq } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DATABASE_CONNECTION } from '../../../common/database/database-connection';
import { schema } from '../../../common/database/schema';

const PLATFORM_ORG_SLUG = 'platform';
const PLATFORM_ORG_NAME = 'Platform';

interface OrganizationApi {
  listOrganizations: (
    args: Record<string, never>,
  ) => Promise<Array<{ id: string; slug: string }>>;
  createOrganization: (args: {
    body: { name: string; slug: string };
  }) => Promise<{ id: string; slug: string }>;
  listMembers: (args: {
    query: { organizationId: string };
  }) => Promise<{ members: Array<{ userId: string }> }>;
  addMember: (args: {
    body: { organizationId: string; userId: string; role: string };
  }) => Promise<unknown>;
}

@Injectable()
export class OrganizationService implements OnApplicationBootstrap {
  constructor(
    private readonly authService: AuthService<{ api: OrganizationApi }>,
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
  ) {}

  async onApplicationBootstrap() {
    const organization = await this.getOrCreatePlatformOrganization();
    await this.promoteAdminsWithoutMembership(organization.id);
  }

  private async getOrCreatePlatformOrganization() {
    const organizations = await this.authService.api.listOrganizations({});
    const existing = organizations.find(
      (org) => org.slug === PLATFORM_ORG_SLUG,
    );
    if (existing) {
      return existing;
    }

    return this.authService.api.createOrganization({
      body: { name: PLATFORM_ORG_NAME, slug: PLATFORM_ORG_SLUG },
    });
  }

  private async promoteAdminsWithoutMembership(organizationId: string) {
    const [{ members }, adminUsers] = await Promise.all([
      this.authService.api.listMembers({ query: { organizationId } }),
      this.database.query.user.findMany({
        where: eq(schema.user.role, 'admin'),
      }),
    ]);

    const memberUserIds = new Set(members.map((member) => member.userId));

    const adminsWithoutMembership = adminUsers.filter(
      (admin) => !memberUserIds.has(admin.id),
    );

    for (const admin of adminsWithoutMembership) {
      await this.authService.api.addMember({
        body: { organizationId, userId: admin.id, role: 'owner' },
      });
    }
  }
}
