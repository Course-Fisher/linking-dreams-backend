import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { UserSession } from '@thallesp/nestjs-better-auth';
import { and, asc, desc, eq, inArray, ne, sql, type SQL } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DATABASE_CONNECTION } from '@db/database-connection';
import { schema } from '@db/schema';
import { paginate } from '@utils/pagination.util';
import {
  isAcceptedDocument,
  MAX_DOCUMENT_SIZE_BYTES,
} from '@shared/upload-file-types';
import { InstructorReviewService } from '../instructor-review/instructor-review.service';
import { findKycIdType } from './kyc-fields';
import { missingDocumentFields } from './onboarding-fields';
import { CloudinaryService } from '@cloudinary/cloudinary.service';
import { InstructorDocumentsService } from '../../users/instructor-documents/instructor-documents.service';
import { CreateProfileDto } from './dto/create-profile.dto';
import { ReviewProfileDto } from './dto/review-profile.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';

const KYC_BASE_REQUIRED = [
  { field: 'legalName', label: 'legal name' },
  { field: 'dateOfBirth', label: 'date of birth' },
  { field: 'addressLine', label: 'address' },
  { field: 'city', label: 'city' },
  { field: 'country', label: 'country' },
] as const satisfies ReadonlyArray<{
  field: keyof typeof schema.instructorProfiles.$inferSelect;
  label: string;
}>;

const REQUIRED_FOR_SUBMISSION = [
  { field: 'profileImage', label: 'profile photo' },
  { field: 'headline', label: 'headline' },
  { field: 'bio', label: 'bio' },
  { field: 'expertiseAreas', label: 'areas of expertise' },
  { field: 'phoneNumber', label: 'phone number' },
  { field: 'subjects', label: 'subjects you want to teach' },
  { field: 'skills', label: 'skills' },
  { field: 'timeCommitment', label: 'how much time you can give' },
  { field: 'referenceNumber', label: 'reference number' },
  { field: 'revenueExpectation', label: 'revenue expectation' },
] as const satisfies ReadonlyArray<{
  field: keyof typeof schema.instructorProfiles.$inferSelect;
  label: string;
}>;

const REQUIRED_NULLABLE_FOR_SUBMISSION = [
  { field: 'yearsOfExperience', label: 'years of teaching experience' },
  { field: 'hasTaughtBefore', label: 'whether you have taught before' },
] as const satisfies ReadonlyArray<{
  field: keyof typeof schema.instructorProfiles.$inferSelect;
  label: string;
}>;

const REQUIRED_LISTS_FOR_SUBMISSION = [
  { field: 'teachingLevels', label: 'teaching levels' },
  { field: 'teachingLanguages', label: 'languages you can teach in' },
] as const satisfies ReadonlyArray<{
  field: keyof typeof schema.instructorProfiles.$inferSelect;
  label: string;
}>;

function collectMissingKyc(
  profile: typeof schema.instructorProfiles.$inferSelect,
  identityDocument: typeof schema.instructorDocuments.$inferSelect | undefined,
): string[] {
  const missing: string[] = KYC_BASE_REQUIRED.filter(
    ({ field }) => !profile[field],
  ).map(({ label }) => String(label));

  if (!identityDocument) {
    missing.push('a government ID document');
    return missing;
  }

  const metadata = identityDocument.metadata ?? {};
  const idType = findKycIdType(
    typeof metadata.idType === 'string' ? metadata.idType : undefined,
  );

  if (!idType) {
    missing.push('ID document type');
    return missing;
  }
  if (!metadata.idNumber) missing.push('ID number');

  const files = identityDocument.files ?? [];
  if (files.length === 0) missing.push('front of your ID');
  if (idType.requiresBackImage && files.length < 2) {
    missing.push('back of your ID');
  }

  for (const field of idType.fields) {
    if (field.required && !metadata[field.key]) {
      missing.push(field.label.toLowerCase());
    }
  }

  return missing;
}

function collectMissingDocumentEntries(
  profile: typeof schema.instructorProfiles.$inferSelect,
  documents: Array<typeof schema.instructorDocuments.$inferSelect>,
): string[] {
  const missing: string[] = [];

  const check = (documentType: string, absentLabel: string) => {
    const rows = documents.filter((d) => d.documentType === documentType);
    if (rows.length === 0) {
      missing.push(absentLabel);
      return;
    }
    for (const row of rows) {
      const gaps = missingDocumentFields(
        row.documentType,
        row.metadata,
        (row.files ?? []).length,
      );
      for (const gap of gaps) missing.push(`${gap} for “${row.name}”`);
    }
  };

  check('academics', 'at least one qualification');

  if (profile.hasTaughtBefore) {
    check('teaching', 'at least one previous teaching role');
  }

  return missing;
}

@Injectable()
export class InstructorOnboardingService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
    private readonly eventEmitter: EventEmitter2,
    private readonly cloudinary: CloudinaryService,
    private readonly documentsService: InstructorDocumentsService,
    private readonly reviewThread: InstructorReviewService,
  ) {}

  private async uploadDocuments(
    profileId: number,
    files: Express.Multer.File[],
    labels: string[] = [],
  ) {
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      if (!isAcceptedDocument(file)) {
        throw new BadRequestException(
          'Unsupported file type, upload an image, PDF, Word, Excel, or CSV file',
        );
      }
      if (file.size > MAX_DOCUMENT_SIZE_BYTES) {
        throw new BadRequestException(
          `Each file must be smaller than ${MAX_DOCUMENT_SIZE_BYTES / (1024 * 1024)}MB`,
        );
      }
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
        resourceType: result.resourceType,
        fileName: file.originalname,
        mimeType: file.mimetype,
        size: file.size,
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
    if (existing && existing.verificationStatus !== 'draft') {
      throw new ConflictException(
        'Profile is being reviewed, we will notify you once it is approved',
      );
    }
    if (existing) {
      await this.updateProfile(session, dto, files);
      return this.getProfile(session);
    }

    const membership = await this.database.query.member.findFirst({
      where: eq(schema.member.userId, userId),
    });

    const { documentLabels: _labels, onboardingStep, ...profileFields } = dto;

    const [profile] = await this.database
      .insert(schema.instructorProfiles)
      .values({
        ...profileFields,
        userId,
        organizationId: membership?.organizationId,
        verificationStatus: 'draft',
        onboardingStep: onboardingStep ?? 0,
      })
      .returning();

    if (files.length > 0) {
      await this.uploadDocuments(profile.id, files, dto.documentLabels);
    }

    return this.getProfile(session);
  }

  async submitProfile(session: UserSession) {
    const userId = session.user.id;

    const profile = await this.database.query.instructorProfiles.findFirst({
      where: eq(schema.instructorProfiles.userId, userId),
    });
    if (!profile) {
      throw new NotFoundException('Instructor profile not found');
    }
    if (profile.verificationStatus === 'approved') {
      throw new ConflictException('Your profile has already been approved');
    }
    if (profile.verificationStatus === 'pending') {
      throw new ConflictException(
        'Your profile is already under review, we will notify you once it is approved',
      );
    }

    const documents = await this.database.query.instructorDocuments.findMany({
      where: eq(schema.instructorDocuments.profileId, profile.id),
    });
    const identityDocument = documents.find(
      (d) => d.documentType === 'personal',
    );

    const missing = [
      ...REQUIRED_FOR_SUBMISSION.filter(({ field }) => !profile[field]).map(
        ({ label }) => label,
      ),
      ...REQUIRED_NULLABLE_FOR_SUBMISSION.filter(
        ({ field }) => profile[field] === null || profile[field] === undefined,
      ).map(({ label }) => label),
      ...REQUIRED_LISTS_FOR_SUBMISSION.filter(
        ({ field }) =>
          ((profile[field] as unknown[] | null) ?? []).length === 0,
      ).map(({ label }) => label),
      ...((profile.teachingCategoryIds ?? []).length === 0 &&
      !profile.customCategories
        ? ['teaching categories']
        : []),
      ...collectMissingKyc(profile, identityDocument),
      ...collectMissingDocumentEntries(profile, documents),
    ];
    if (missing.length > 0) {
      throw new BadRequestException(
        `Complete your profile before submitting, missing: ${missing.join(', ')}`,
      );
    }

    await this.database
      .update(schema.user)
      .set({
        role: 'instructor',
        phoneNumber: profile.phoneNumber,
        bio: profile.bio,
        image: profile.profileImage,
      })
      .where(eq(schema.user.id, userId));

    const [updated] = await this.database
      .update(schema.instructorProfiles)
      .set({
        verificationStatus: 'pending',
        verifiedAt: null,
        kycStatus: 'pending',
        updatedAt: new Date(),
      })
      .where(eq(schema.instructorProfiles.userId, userId))
      .returning();

    await this.reviewThread.append({
      profileId: updated.id,
      authorId: userId,
      authorRole: 'instructor',
      kind: 'submitted',
    });

    this.eventEmitter.emit('instructor.profile.submitted', {
      userId,
      profileId: updated.id,
      name: session.user.name,
    });

    return {
      id: updated.id,
      verificationStatus: updated.verificationStatus,
      rejectionReason: await this.reviewThread.latestRejectionReason(
        updated.id,
      ),
      verifiedAt: updated.verifiedAt,
      updatedAt: updated.updatedAt,
      message:
        'Your profile is under review and you will be notified once it is approved',
    };
  }

  async getProfile(session: UserSession) {
    const userId = session.user.id;
    const profile = await this.database.query.instructorProfiles.findFirst({
      where: eq(schema.instructorProfiles.userId, userId),
    });

    if (!profile) {
      return profile;
    }

    const documentGroups = await this.documentsService.findByProfile(
      profile.id,
    );

    const { userId: _, organizationId: __, ...rest } = profile;
    return {
      ...rest,
      rejectionReason: await this.reviewThread.latestRejectionReason(
        profile.id,
      ),
      documentGroups,
    };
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

    const { documentLabels, onboardingStep, ...profileFields } = dto;

    const [updated] = await this.database
      .update(schema.instructorProfiles)
      .set({
        ...profileFields,
        ...(onboardingStep !== undefined && {
          onboardingStep: Math.max(onboardingStep, existing.onboardingStep),
        }),
        updatedAt: new Date(),
      })
      .where(eq(schema.instructorProfiles.userId, userId))
      .returning();

    if (files.length > 0) {
      await this.uploadDocuments(updated.id, files, documentLabels);
    }

    if (profileFields.profileImage) {
      await this.database
        .update(schema.user)
        .set({ image: profileFields.profileImage })
        .where(eq(schema.user.id, userId));
    }

    const { userId: _, organizationId: __, ...rest } = updated;
    return rest;
  }

  async getProfilesForAdmin(query: {
    status?: 'pending' | 'approved' | 'rejected';
    search?: string;
    sortBy?: 'createdAt' | 'verifiedAt' | 'status';
    sortOrder?: 'asc' | 'desc';
    page?: number;
    limit?: number;
  }) {
    const { status, search, sortBy, sortOrder, page = 1, limit = 10 } = query;

    const offset = (page - 1) * limit;

    const where: (SQL | undefined)[] = [
      status
        ? eq(schema.instructorProfiles.verificationStatus, status)
        : ne(schema.instructorProfiles.verificationStatus, 'draft'),
    ];

    if (search) {
      const pattern = `%${search}%`;
      where.push(
        inArray(
          schema.instructorProfiles.userId,
          this.database
            .select({ id: schema.user.id })
            .from(schema.user)
            .where(
              sql`(${schema.user.name} ILIKE ${pattern} OR ${schema.user.email} ILIKE ${pattern})`,
            ),
        ),
      );
    }

    const profiles = await this.database.query.instructorProfiles.findMany({
      where: and(...where),
      limit: limit + 1,
      offset,
      orderBy: [this.resolveProfileOrderBy(sortBy, sortOrder)],
      with: {
        user: {
          columns: {
            name: true,
            email: true,
            banned: true,
            banReason: true,
            banExpires: true,
          },
        },
      },
    });

    return paginate(profiles, limit, page);
  }

  private resolveProfileOrderBy(
    sortBy?: 'createdAt' | 'verifiedAt' | 'status',
    sortOrder?: 'asc' | 'desc',
  ): SQL {
    const column =
      sortBy === 'createdAt'
        ? schema.instructorProfiles.createdAt
        : sortBy === 'verifiedAt'
          ? schema.instructorProfiles.verifiedAt
          : sortBy === 'status'
            ? schema.instructorProfiles.verificationStatus
            : schema.instructorProfiles.id;
    return sortOrder === 'asc' ? asc(column) : desc(column);
  }

  async getProfileById(id: number) {
    const profile = await this.database.query.instructorProfiles.findFirst({
      where: eq(schema.instructorProfiles.id, id),
      with: {
        user: {
          columns: {
            name: true,
            email: true,
            banned: true,
            banReason: true,
            banExpires: true,
          },
        },
      },
    });

    if (!profile || profile.verificationStatus === 'draft') {
      throw new NotFoundException('Profile not found');
    }

    const documentGroups = await this.documentsService.findSignedGroups(
      profile.id,
    );

    const { userId: _, organizationId: __, ...rest } = profile;
    return {
      ...rest,
      rejectionReason: await this.reviewThread.latestRejectionReason(
        profile.id,
      ),
      documentGroups,
    };
  }

  async reviewProfile(id: number, dto: ReviewProfileDto, adminId?: string) {
    const profile = await this.database.query.instructorProfiles.findFirst({
      where: eq(schema.instructorProfiles.id, id),
      with: {
        user: {
          columns: {
            name: true,
            email: true,
            banned: true,
            banReason: true,
            banExpires: true,
          },
        },
      },
    });

    if (!profile) {
      throw new NotFoundException('Profile not found');
    }
    if (profile.verificationStatus === 'draft') {
      throw new ConflictException(
        'This profile has not been submitted for review yet',
      );
    }

    const isApproved = dto.action === 'approve';

    const [updated] = await this.database
      .update(schema.instructorProfiles)
      .set({
        verificationStatus: isApproved ? 'approved' : 'rejected',
        verifiedAt: isApproved ? new Date() : null,
        updatedAt: new Date(),
      })
      .where(eq(schema.instructorProfiles.id, id))
      .returning();

    await this.reviewThread.append({
      profileId: id,
      authorId: adminId ?? null,
      authorRole: 'admin',
      kind: isApproved ? 'approved' : 'rejected',
      message: isApproved ? null : (dto.reason ?? null),
    });

    if (isApproved) {
      this.eventEmitter.emit('instructor.profile.approved', {
        userId: profile.userId,
        profileId: profile.id,
        email: profile.user.email,
        name: profile.user.name,
      });
    } else {
      this.eventEmitter.emit('instructor.profile.rejected', {
        userId: profile.userId,
        profileId: profile.id,
        email: profile.user.email,
        name: profile.user.name,
        reason: dto.reason ?? 'No reason provided',
      });
    }

    return {
      id: updated.id,
      verificationStatus: updated.verificationStatus,
      rejectionReason: await this.reviewThread.latestRejectionReason(
        updated.id,
      ),
      verifiedAt: updated.verifiedAt,
      updatedAt: updated.updatedAt,
    };
  }
}
