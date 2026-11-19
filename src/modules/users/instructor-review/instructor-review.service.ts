import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { and, asc, desc, eq } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DATABASE_CONNECTION } from '@db/database-connection';
import { schema } from '@db/schema';

type Scope = 'profile' | 'kyc';
type AuthorRole = 'admin' | 'instructor';

@Injectable()
export class InstructorReviewService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async listThread(profileId: number) {
    return this.database.query.instructorReviewEvents.findMany({
      where: eq(schema.instructorReviewEvents.profileId, profileId),
      orderBy: asc(schema.instructorReviewEvents.createdAt),
      with: { author: { columns: { id: true, name: true, image: true } } },
    });
  }

  async append(entry: {
    profileId: number;
    authorId: string | null;
    authorRole: AuthorRole;
    kind: 'message' | 'submitted' | 'approved' | 'rejected' | 'resubmitted';
    scope?: Scope;
    message?: string | null;
  }) {
    const [row] = await this.database
      .insert(schema.instructorReviewEvents)
      .values({ scope: 'profile', ...entry })
      .returning();
    return row;
  }

  private async profileForUser(userId: string) {
    const profile = await this.database.query.instructorProfiles.findFirst({
      where: eq(schema.instructorProfiles.userId, userId),
    });
    if (!profile) throw new NotFoundException('No instructor profile');
    return profile;
  }

  async listOwnThread(userId: string) {
    const profile = await this.profileForUser(userId);
    return this.listThread(profile.id);
  }

  async postOwnMessage(userId: string, message: string, scope: Scope) {
    const profile = await this.profileForUser(userId);
    return this.append({
      profileId: profile.id,
      authorId: userId,
      authorRole: 'instructor',
      kind: 'message',
      scope,
      message,
    });
  }

  async postAdminMessage(
    profileId: number,
    adminId: string,
    message: string,
    scope: Scope,
  ) {
    const event = await this.append({
      profileId,
      authorId: adminId,
      authorRole: 'admin',
      kind: 'message',
      scope,
      message,
    });

    const profile = await this.database.query.instructorProfiles.findFirst({
      where: eq(schema.instructorProfiles.id, profileId),
      columns: { userId: true },
    });
    if (profile) {
      this.eventEmitter.emit('instructor.review.message', {
        userId: profile.userId,
        profileId,
      });
    }

    return event;
  }

  async resubmit(userId: string, message: string | null) {
    const profile = await this.profileForUser(userId);

    if (profile.verificationStatus !== 'rejected') {
      throw new BadRequestException(
        profile.verificationStatus === 'approved'
          ? 'Your profile is already approved'
          : 'Your application is already under review',
      );
    }

    await this.database
      .update(schema.instructorProfiles)
      .set({
        verificationStatus: 'pending',

        kycStatus: 'pending',

        updatedAt: new Date(),
      })
      .where(eq(schema.instructorProfiles.id, profile.id));

    const event = await this.append({
      profileId: profile.id,
      authorId: userId,
      authorRole: 'instructor',
      kind: 'resubmitted',
      message,
    });

    const applicant = await this.database.query.user.findFirst({
      where: eq(schema.user.id, userId),
      columns: { name: true },
    });
    this.eventEmitter.emit('instructor.profile.resubmitted', {
      userId,
      profileId: profile.id,
      name: applicant?.name ?? 'An applicant',
    });

    return event;
  }

  async latestRejectionReason(profileId: number): Promise<string | null> {
    const row = await this.database.query.instructorReviewEvents.findFirst({
      where: and(
        eq(schema.instructorReviewEvents.profileId, profileId),
        eq(schema.instructorReviewEvents.kind, 'rejected'),
      ),
      orderBy: desc(schema.instructorReviewEvents.createdAt),
    });
    return row?.message ?? null;
  }

  async assertProfile(profileId: number) {
    const profile = await this.database.query.instructorProfiles.findFirst({
      where: eq(schema.instructorProfiles.id, profileId),
    });
    if (!profile) throw new NotFoundException('Instructor profile not found');
    return profile;
  }

  async assertCanRead(profileId: number, userId: string, isAdmin: boolean) {
    if (isAdmin) return;
    const profile = await this.profileForUser(userId);
    if (profile.id !== profileId) {
      throw new ForbiddenException('Not your application');
    }
  }
}
