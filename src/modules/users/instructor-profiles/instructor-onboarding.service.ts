import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { UserSession } from '@thallesp/nestjs-better-auth';
import { and, desc, eq, type SQL } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DATABASE_CONNECTION } from '../../../common/database/database-connection';
import { schema } from '../../../common/database/schema';
import { paginate } from '../../../common/utils/pagination.util';
import { CloudinaryService } from '../../../common/cloudinary/cloudinary.service';
import { InstructorDocumentsService } from '../../learning/documents/documents.service';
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
    private readonly documentsService: InstructorDocumentsService,
  ) {}

  private async uploadDocuments(
    profileId: number,
    files: Express.Multer.File[],
    labels: string[] = [],
  ) {
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const result = await this.cloudinary.upload(
        file,
        'instructor-documents',
        {
          type: 'authenticated',
        },
      );
      await this.documentsService.createFile(profileId, {
        name: labels[i] || file.originalname,
        url: result.secureUrl,
        cloudinaryPublicId: result.publicId,
      });
    }
  }

  async createProfile(
    session: UserSession,
    dto: CreateProfileDto,
    files: Express.Multer.File[] = [],
  ) {
    const userId = session.user.id;

    const existing = await this.database.query.instructorProfiles.findFirst({
      where: eq(schema.instructorProfiles.userId, userId),
    });
    if (existing) {
      throw new ConflictException(
        'Profile is being reviewed, we will notify you once it is approved',
      );
    }

    const membership = await this.database.query.member.findFirst({
      where: eq(schema.member.userId, userId),
    });

    await this.database
      .update(schema.user)
      .set({ role: 'instructor', phoneNumber: dto.phoneNumber, bio: dto.bio })
      .where(eq(schema.user.id, userId));

    const [profile] = await this.database
      .insert(schema.instructorProfiles)
      .values({
        userId,
        organizationId: membership?.organizationId,
        bio: dto.bio,
        qualifications: dto.qualifications,
        expertiseAreas: dto.expertiseAreas,
        yearsOfExperience: dto.yearsOfExperience,
        socialLinks: dto.socialLinks,
        phoneNumber: dto.phoneNumber,
        profileImage: dto.profileImage,
      })
      .returning();

    if (files.length > 0) {
      await this.uploadDocuments(profile.id, files, dto.documentLabels);
    }

    this.eventEmitter.emit('instructor.profile.submitted', {
      userId,
      profileId: profile.id,
      name: session.user.name,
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
        documentGroups: { with: { files: true } },
      },
    });

    return profile;
  }

  async updateProfile(
    session: UserSession,
    dto: UpdateProfileDto,
    files: Express.Multer.File[] = [],
  ) {
    const userId = session.user.id;

    const existing = await this.database.query.instructorProfiles.findFirst({
      where: eq(schema.instructorProfiles.userId, userId),
    });
    if (!existing) {
      throw new NotFoundException('Instructor profile not found');
    }

    const isResubmission = existing.verificationStatus === 'rejected';
    const { documentLabels, ...profileFields } = dto;

    const [updated] = await this.database
      .update(schema.instructorProfiles)
      .set({
        ...profileFields,
        ...(isResubmission && {
          verificationStatus: 'pending',
          rejectionReason: null,
          verifiedAt: null,
        }),
        updatedAt: new Date(),
      })
      .where(eq(schema.instructorProfiles.userId, userId))
      .returning();

    if (files.length > 0) {
      await this.uploadDocuments(updated.id, files, documentLabels);
    }

    return updated;
  }

  async getProfilesForAdmin(query: {
    status?: 'pending' | 'approved' | 'rejected';
    page?: number;
    limit?: number;
  }) {
    const { status, page = 1, limit = 10 } = query;

    const offset = (page - 1) * limit;

    const where: (SQL | undefined)[] = [];
    if (status) {
      where.push(eq(schema.instructorProfiles.verificationStatus, status));
    }

    const profiles = await this.database.query.instructorProfiles.findMany({
      where: and(...where),
      limit: limit + 1,
      offset,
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

    return paginate(profiles, limit, page);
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
        documentGroups: { with: { files: true } },
      },
    });

    if (!profile) {
      throw new NotFoundException('Profile not found');
    }

    const documentGroups = (profile.documentGroups ?? []).map((group) => ({
      ...group,
      files: group.files.map((file) => ({
        ...file,
        downloadUrl: file.cloudinaryPublicId
          ? this.cloudinary.signUrl(file.cloudinaryPublicId, {
              expiresIn: 3600,
            })
          : file.url,
      })),
    }));

    return {
      ...profile,
      documentGroups,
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
