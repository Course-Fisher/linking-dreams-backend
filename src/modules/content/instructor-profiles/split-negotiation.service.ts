import {
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { and, desc, eq } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DATABASE_CONNECTION } from '../../../common/database/database-connection';
import { schema } from '../../../common/database/schema';

@Injectable()
export class SplitNegotiationService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async getThread(profileId: number) {
    return this.database.query.splitOffers.findMany({
      where: eq(schema.splitOffers.profileId, profileId),
      orderBy: [desc(schema.splitOffers.createdAt)],
    });
  }

  async getOffer(offerId: number) {
    const offer = await this.database.query.splitOffers.findFirst({
      where: eq(schema.splitOffers.id, offerId),
    });
    if (!offer) {
      throw new NotFoundException('Split offer not found');
    }
    return offer;
  }

  async proposeOrCounter(
    profileId: number,
    proposedBy: 'admin' | 'instructor',
    percentage: number,
    respondedById?: string,
  ) {
    return this.database.transaction(async (tx) => {
      const [latest] = await tx
        .select()
        .from(schema.splitOffers)
        .where(eq(schema.splitOffers.profileId, profileId))
        .orderBy(desc(schema.splitOffers.createdAt))
        .limit(1);

      if (latest?.status === 'pending') {
        if (latest.proposedBy === proposedBy) {
          throw new ConflictException('You already have a pending offer');
        }

        await tx
          .update(schema.splitOffers)
          .set({
            status: 'countered',
            respondedById,
            respondedAt: new Date(),
          })
          .where(eq(schema.splitOffers.id, latest.id));
      }

      const [offer] = await tx
        .insert(schema.splitOffers)
        .values({
          profileId,
          proposedBy,
          percentage: percentage.toFixed(2),
        })
        .returning();

      return offer;
    });
  }

  async respond(
    offerId: number,
    action: 'accept' | 'reject',
    respondedById: string,
  ) {
    const offer = await this.getOffer(offerId);
    if (offer.status !== 'pending') {
      throw new ConflictException('This offer has already been responded to');
    }

    const isAccepted = action === 'accept';

    return this.database.transaction(async (tx) => {
      const [updated] = await tx
        .update(schema.splitOffers)
        .set({
          status: isAccepted ? 'accepted' : 'rejected',
          respondedById,
          respondedAt: new Date(),
        })
        .where(eq(schema.splitOffers.id, offerId))
        .returning();

      if (isAccepted) {
        const profile = await tx.query.instructorProfiles.findFirst({
          where: eq(schema.instructorProfiles.id, offer.profileId),
        });
        if (!profile) {
          throw new NotFoundException('Instructor profile not found');
        }

        await tx
          .update(schema.instructorProfiles)
          .set({ splitPercentage: offer.percentage, updatedAt: new Date() })
          .where(eq(schema.instructorProfiles.id, offer.profileId));

        this.eventEmitter.emit('instructor.finance.split-accepted', {
          userId: profile.userId,
          profileId: profile.id,
        });
      }

      return updated;
    });
  }

  async assertOwnsOffer(offerId: number, userId: string) {
    const offer = await this.getOffer(offerId);
    const profile = await this.database.query.instructorProfiles.findFirst({
      where: and(
        eq(schema.instructorProfiles.id, offer.profileId),
        eq(schema.instructorProfiles.userId, userId),
      ),
    });
    if (!profile) {
      throw new ForbiddenException('This offer does not belong to you');
    }
    return offer;
  }

  async getProfileIdForUser(userId: string) {
    const profile = await this.database.query.instructorProfiles.findFirst({
      where: eq(schema.instructorProfiles.userId, userId),
    });
    if (!profile) {
      throw new NotFoundException('Instructor profile not found');
    }
    return profile.id;
  }
}
