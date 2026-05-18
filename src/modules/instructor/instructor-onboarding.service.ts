import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { UserSession } from '@thallesp/nestjs-better-auth';
import { and, desc, eq, sql, type SQL } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DATABASE_CONNECTION } from '../../common/database/database-connection';
import { schema } from '../../common/database/schema';
import { cursorPage } from '../../common/utils/pagination.util';
import { CloudinaryService } from '../../common/cloudinary/cloudinary.service';
import { CreateProfileDto } from './dto/create-profile.dto';
import { ReviewProfileDto } from './dto/review-profile.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';

@Injectable()
export class InstructorOnboardingService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
    private readonly eventEmitter: EventEmitter2,
    private readonly cloudinary: CloudinaryService,
  ) {}

  async createProfile(session: UserSession, dto: CreateProfileDto) {
    const userId = session.user.id;

    const existing = await this.database.query.instructorProfiles.findFirst({
      where: eq(schema.instructorProfiles.userId, userId),
    });
    if (existing) {
      throw new ConflictException(
        'Profile is being reviewed, we will notify you once it is approved',
      );
    }

    await this.database.insert(schema.instructorProfiles).values({
      userId,
      phoneNumber: dto.phoneNumber,
      profileImage: dto.profileImage,
    });

    return {
      message:
        'Your profile is under review and you will be notified once it is approved',
    };
  }

  async getProfile(session: UserSession) {
    const userId = session.user.id;
    const profile = await this.database.query.instructorProfiles.findFirst({
      where: eq(schema.instructorProfiles.userId, userId),
      with: {
        documents: true,
      },
    });

    if (!profile) {
      throw new NotFoundException('Instructor profile not found');
    }

    return profile;
  }

  async updateProfile(session: UserSession, dto: UpdateProfileDto) {
    const userId = session.user.id;

    const [updated] = await this.database
      .update(schema.instructorProfiles)
      .set({
        ...dto,
        updatedAt: new Date(),
      })
      .where(eq(schema.instructorProfiles.userId, userId))
      .returning();

    if (!updated) {
      throw new NotFoundException('Instructor profile not found');
    }

    return updated;
  }

  async submitForReview(session: UserSession) {
    const userId = session.user.id;

    const [updated] = await this.database
      .update(schema.instructorProfiles)
      .set({
        verificationStatus: 'pending',
        updatedAt: new Date(),
      })
      .where(eq(schema.instructorProfiles.userId, userId))
      .returning();

    if (!updated) {
      throw new NotFoundException('Instructor profile not found');
    }

    return updated;
  }

  async getProfilesForAdmin(query: {
    status?: 'pending' | 'approved' | 'rejected';
    cursor?: string;
    limit?: number;
  }) {
    const { status, cursor, limit = 10 } = query;

    const where: (SQL | undefined)[] = [];
    if (status) {
      where.push(eq(schema.instructorProfiles.verificationStatus, status));
    }

    if (cursor) {
      where.push(sql`${schema.instructorProfiles.id} < ${cursor}`);
    }

    const profiles = await this.database.query.instructorProfiles.findMany({
      where: and(...where),
      limit: limit + 1,
      orderBy: [desc(schema.instructorProfiles.id)],
      with: {
        user: {
          columns: {
            name: true,
            email: true,
          },
        },
      },
    });

    return cursorPage(profiles, limit, 'id');
  }

  async getProfileById(id: number) {
    const profile = await this.database.query.instructorProfiles.findFirst({
      where: eq(schema.instructorProfiles.id, id),
      with: {
        user: {
          columns: {
            name: true,
            email: true,
          },
        },
        documents: true,
      },
    });

    if (!profile) {
      throw new NotFoundException('Profile not found');
    }

    const docs = (profile.documents ?? []).map((doc) => ({
      ...doc,
      downloadUrl: doc.cloudinaryPublicId
        ? this.cloudinary.signUrl(doc.cloudinaryPublicId, { expiresIn: 3600 })
        : doc.url,
    }));

    return {
      ...profile,
      documents: docs,
    };
  }

  async reviewProfile(id: number, dto: ReviewProfileDto) {
    const profile = await this.database.query.instructorProfiles.findFirst({
      where: eq(schema.instructorProfiles.id, id),
    });

    if (!profile) {
      throw new NotFoundException('Profile not found');
    }

    const isApproved = dto.action === 'approve';

    const [updated] = await this.database
      .update(schema.instructorProfiles)
      .set({
        verificationStatus: isApproved ? 'approved' : 'rejected',
        rejectionReason: isApproved ? null : (dto.reason ?? null),
        verifiedAt: isApproved ? new Date() : null,
        updatedAt: new Date(),
      })
      .where(eq(schema.instructorProfiles.id, id))
      .returning();

    if (isApproved) {
      this.eventEmitter.emit('instructor.profile.approved', {
        userId: profile.userId,
        profileId: profile.id,
      });
    }

    return updated;
  }
}
