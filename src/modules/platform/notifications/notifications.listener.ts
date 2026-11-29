import { Inject, Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { and, eq, gt, inArray } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DATABASE_CONNECTION } from '@db/database-connection';
import { schema } from '@db/schema';
import { NotificationsService } from './notifications.service';

const EXCERPT_LENGTH = 120;

function excerpt(text: string): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length > EXCERPT_LENGTH
    ? `${flat.slice(0, EXCERPT_LENGTH - 1)}…`
    : flat;
}

const STAFF_CHAT_BURST_MS = 60_000;

@Injectable()
export class NotificationsListener {
  private readonly logger = new Logger(NotificationsListener.name);

  constructor(
    private readonly notificationsService: NotificationsService,
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
  ) {}

  private async classContext(
    moduleId: number,
  ): Promise<{ moduleTitle: string; courseTitle: string }> {
    const [row] = await this.database
      .select({
        moduleTitle: schema.courseModules.title,
        courseTitle: schema.courses.title,
      })
      .from(schema.courseModules)
      .innerJoin(
        schema.courses,
        eq(schema.courses.id, schema.courseModules.courseId),
      )
      .where(eq(schema.courseModules.id, moduleId))
      .limit(1);
    return row ?? { moduleTitle: 'your class', courseTitle: 'your course' };
  }

  private async userName(userId: string): Promise<string> {
    const [row] = await this.database
      .select({ name: schema.user.name })
      .from(schema.user)
      .where(eq(schema.user.id, userId))
      .limit(1);
    return row?.name ?? 'A student';
  }

  @OnEvent('user.signed_up')
  async handleUserSignedUp(payload: {
    userId: string;
    name: string;
    role: string;
  }) {
    try {
      const messagesByRole: Record<string, string> = {
        admin: `Welcome aboard, ${payload.name}!`,
        instructor: `Welcome, ${payload.name}! Finish onboarding to start publishing courses.`,
        user: `Welcome, ${payload.name}! Start exploring courses.`,
      };
      const message = messagesByRole[payload.role] ?? messagesByRole.user;

      await this.notificationsService.create({
        userId: payload.userId,
        type: 'welcome',
        message,
      });
    } catch (error) {
      this.logger.error('Failed to handle user.signed_up', error);
    }
  }

  @OnEvent('instructor.profile.submitted')
  async handleInstructorSubmitted(payload: {
    userId: string;
    profileId: number;
    name: string;
  }) {
    try {
      await this.notificationsService.create({
        userId: payload.userId,
        type: 'instructor_application',
        relatedId: payload.profileId,
        message: 'Your instructor application is under review.',
      });

      await this.notificationsService.notifyAdmins(
        {
          type: 'instructor_application',
          relatedId: payload.profileId,
          message: `${payload.name} submitted an instructor application.`,
        },
        { resource: 'instructors', action: 'update' },
      );
    } catch (error) {
      this.logger.error('Failed to handle instructor.profile.submitted', error);
    }
  }

  @OnEvent('instructor.profile.resubmitted')
  async handleInstructorResubmitted(payload: {
    userId: string;
    profileId: number;
    name: string;
  }) {
    try {
      await this.notificationsService.create({
        userId: payload.userId,
        type: 'instructor_application',
        relatedId: payload.profileId,
        message: 'Your updated application is back under review.',
      });

      await this.notificationsService.notifyAdmins(
        {
          type: 'instructor_application',
          relatedId: payload.profileId,
          message: `${payload.name} resubmitted their instructor application.`,
        },
        { resource: 'instructors', action: 'update' },
      );
    } catch (error) {
      this.logger.error(
        'Failed to handle instructor.profile.resubmitted',
        error,
      );
    }
  }

  @OnEvent('instructor.review.message')
  async handleInstructorReviewMessage(payload: {
    userId: string;
    profileId: number;
  }) {
    try {
      await this.notificationsService.create({
        userId: payload.userId,
        type: 'instructor_application',
        relatedId: payload.profileId,
        message: 'Your reviewer left a message about your application.',
      });
    } catch (error) {
      this.logger.error('Failed to handle instructor.review.message', error);
    }
  }

  @OnEvent('instructor.profile.approved')
  async handleInstructorApproved(payload: {
    userId: string;
    profileId: number;
  }) {
    try {
      await this.notificationsService.create({
        userId: payload.userId,
        type: 'instructor_approved',
        relatedId: payload.profileId,
        message: 'Your instructor application was approved!',
      });
    } catch (error) {
      this.logger.error('Failed to handle instructor.profile.approved', error);
    }
  }

  @OnEvent('course.published')
  async handleCoursePublished(payload: {
    courseId: number;
    teacherId: string;
    title: string;
  }) {
    try {
      if (!payload.teacherId) return;
      await this.notificationsService.create({
        userId: payload.teacherId,
        type: 'course_published',
        relatedId: payload.courseId,
        message: `Your course "${payload.title}" is now published.`,
      });
    } catch (error) {
      this.logger.error('Failed to handle course.published', error);
    }
  }

  @OnEvent('course.unpublished')
  async handleCourseUnpublished(payload: {
    courseId: number;
    teacherId: string;
    title: string;
  }) {
    try {
      if (!payload.teacherId) return;
      await this.notificationsService.create({
        userId: payload.teacherId,
        type: 'course_unpublished',
        relatedId: payload.courseId,
        message: `Your course "${payload.title}" was unpublished.`,
      });
    } catch (error) {
      this.logger.error('Failed to handle course.unpublished', error);
    }
  }

  @OnEvent('course.rejected')
  async handleCourseRejected(payload: {
    courseId: number;
    title: string;
    teacherId: string;
    reason: string;
  }) {
    try {
      if (!payload.teacherId) return;

      await this.notificationsService.create({
        userId: payload.teacherId,
        type: 'course_rejected',
        relatedId: payload.courseId,
        message: `Your course "${payload.title}" was rejected: ${excerpt(payload.reason)}`,
      });
    } catch (error) {
      this.logger.error('Failed to handle course.rejected', error);
    }
  }

  @OnEvent('course.review.changes_requested')
  async handleCourseChangesRequested(payload: {
    courseId: number;
    title: string;
    teacherId: string;
    message: string;
  }) {
    try {
      if (!payload.teacherId) return;

      await this.notificationsService.create({
        userId: payload.teacherId,
        type: 'course_review_reply',
        relatedId: payload.courseId,
        message: `Changes requested on "${payload.title}": ${excerpt(payload.message)}`,
      });
    } catch (error) {
      this.logger.error(
        'Failed to handle course.review.changes_requested',
        error,
      );
    }
  }

  @OnEvent('course.price_split.updated')
  async handleCoursePriceSplitUpdated(payload: {
    courseId: number;
    title: string;
    teacherId: string | null;
    summary: string;
  }) {
    try {
      if (!payload.teacherId) return;
      await this.notificationsService.create({
        userId: payload.teacherId,
        type: 'course_price_split',
        relatedId: payload.courseId,
        message: `${payload.summary} for "${payload.title}".`,
      });
    } catch (error) {
      this.logger.error('Failed to handle course.price_split.updated', error);
    }
  }

  @OnEvent('course.review.submitted')
  async handleCourseReviewSubmitted(payload: {
    courseId: number;
    title: string;
    teacherId: string;
  }) {
    try {
      await this.notificationsService.notifyAdmins(
        {
          type: 'course_review_submitted',
          relatedId: payload.courseId,
          message: `"${payload.title}" was submitted for review and is waiting for you.`,
        },
        { resource: 'courses', action: 'update' },
      );
    } catch (error) {
      this.logger.error('Failed to handle course.review.submitted', error);
    }
  }

  @OnEvent('course.review.replied')
  async handleCourseReviewReplied(payload: {
    courseId: number;
    title: string;
    teacherId: string;
    authorRole: 'admin' | 'instructor';
    message: string;
  }) {
    try {
      if (payload.authorRole === 'instructor') {
        await this.notificationsService.notifyAdmins(
          {
            type: 'course_review_reply',
            relatedId: payload.courseId,
            message: `The instructor replied on the review of "${payload.title}": ${excerpt(payload.message)}`,
          },
          { resource: 'courses', action: 'update' },
        );
        return;
      }

      if (!payload.teacherId) return;
      await this.notificationsService.create({
        userId: payload.teacherId,
        type: 'course_review_reply',
        relatedId: payload.courseId,
        message: `An admin replied on the review of "${payload.title}": ${excerpt(payload.message)}`,
      });
    } catch (error) {
      this.logger.error('Failed to handle course.review.replied', error);
    }
  }

  @OnEvent('announcement.created')
  async handleAnnouncementCreated(payload: {
    announcementId: number;
    courseId: number;
    courseTitle: string;
    announcementTitle: string;
    studentIds: string[];
  }) {
    try {
      const studentNotifications = this.notificationsService.createMany(
        payload.studentIds.map((studentId) => ({
          userId: studentId,
          type: 'announcement' as const,
          relatedId: payload.courseId,
          message: `New announcement in "${payload.courseTitle}": ${payload.announcementTitle}`,
        })),
      );

      await studentNotifications;
    } catch (error) {
      this.logger.error('Failed to handle announcement.created', error);
    }
  }

  @OnEvent('enrollment.created')
  async handleEnrollmentCreated(payload: {
    enrollmentId: number;
    studentId: string;
    studentName: string;
    teacherId: string | null;
    courseTitle: string;
    courseId?: number;
  }) {
    try {
      const studentNotification = this.notificationsService.create({
        userId: payload.studentId,
        type: 'enrollment',
        relatedId: payload.courseId ?? payload.enrollmentId,
        targetType: 'course',
        message: `You're enrolled in "${payload.courseTitle}".`,
      });

      const instructorNotification = payload.teacherId
        ? this.notificationsService.create({
            userId: payload.teacherId,
            type: 'enrollment',
            relatedId: payload.enrollmentId,
            targetType: 'enrollment',
            targetCourseId: payload.courseId,
            message: `${payload.studentName} enrolled in "${payload.courseTitle}".`,
          })
        : Promise.resolve();

      await Promise.all([studentNotification, instructorNotification]);
    } catch (error) {
      this.logger.error('Failed to handle enrollment.created', error);
    }
  }

  @OnEvent('transaction.initiated')
  async handleTransactionInitiated(payload: {
    transactionId: number;
    provider: string;
    studentId: string;
    courseTitle: string;
  }) {
    try {
      if (payload.provider !== 'manual') return;

      await this.notificationsService.create({
        userId: payload.studentId,
        type: 'transaction_initiated',
        relatedId: payload.transactionId,
        message: `Enrollment request received for "${payload.courseTitle}". Upload your payment proof so we can verify it.`,
      });
    } catch (error) {
      this.logger.error('Failed to handle transaction.initiated', error);
    }
  }

  @OnEvent('transaction.proof_submitted')
  async handleTransactionProofSubmitted(payload: {
    transactionId: number;
    studentName: string;
    courseTitle: string;
  }) {
    try {
      await this.notificationsService.notifyAdmins(
        {
          type: 'transaction_initiated',
          relatedId: payload.transactionId,
          message: `${payload.studentName} uploaded payment proof for "${payload.courseTitle}". Review it to grant access.`,
        },
        { resource: 'transactions', action: 'update' },
      );
    } catch (error) {
      this.logger.error('Failed to handle transaction.proof_submitted', error);
    }
  }

  @OnEvent('transaction.verified')
  async handleTransactionVerified(payload: {
    transactionId: number;
    courseId: number;
    studentId: string;
    studentName: string;
    teacherId: string | null;
    courseTitle: string;
    status: string;
    reason?: string | null;
  }) {
    try {
      const approved = payload.status === 'completed';

      const reason = payload.reason ? ` Reason: ${payload.reason}` : '';
      const studentMessage = approved
        ? `Payment confirmed. You now have access to "${payload.courseTitle}".`
        : `Your payment for "${payload.courseTitle}" was rejected.${reason} You can submit a new payment or contact support.`;

      const studentNotification = this.notificationsService.create(
        approved
          ? {
              userId: payload.studentId,
              type: 'transaction_completed',
              relatedId: payload.courseId,
              targetType: 'course',
              message: studentMessage,
            }
          : {
              userId: payload.studentId,
              type: 'transaction_rejected',
              relatedId: payload.transactionId,
              targetType: 'transaction',
              message: studentMessage,
            },
      );

      const instructorNotification =
        approved && payload.teacherId
          ? this.notificationsService.create({
              userId: payload.teacherId,
              type: 'transaction_completed',
              relatedId: payload.courseId,
              targetType: 'course',
              message: `${payload.studentName} enrolled in "${payload.courseTitle}".`,
            })
          : Promise.resolve();

      await Promise.all([studentNotification, instructorNotification]);
    } catch (error) {
      this.logger.error('Failed to handle transaction.verified', error);
    }
  }

  @OnEvent('refund.requested')
  async handleRefundRequested(payload: {
    refundRequestId: number;
    studentName: string;
    teacherId: string | null;
    courseTitle: string;
  }) {
    try {
      const adminUserIds = await this.notificationsService.notifyAdmins(
        {
          type: 'refund_requested',
          relatedId: payload.refundRequestId,
          message: `${payload.studentName} requested a refund for "${payload.courseTitle}". Review it in Refunds.`,
        },
        { resource: 'refunds', action: 'update' },
      );

      if (payload.teacherId && !adminUserIds.includes(payload.teacherId)) {
        await this.notificationsService.create({
          userId: payload.teacherId,
          type: 'refund_requested',
          relatedId: payload.refundRequestId,
          message: `${payload.studentName} requested a refund for "${payload.courseTitle}". An admin will review it.`,
        });
      }
    } catch (error) {
      this.logger.error('Failed to handle refund.requested', error);
    }
  }

  @OnEvent('refund.reviewed')
  async handleRefundReviewed(payload: {
    refundRequestId: number;
    studentId: string;
    studentName: string;
    teacherId: string | null;
    courseTitle: string;
    status: 'approved' | 'rejected';
  }) {
    try {
      const approved = payload.status === 'approved';

      const studentNotification = this.notificationsService.create({
        userId: payload.studentId,
        type: approved ? 'refund_approved' : 'refund_rejected',
        relatedId: payload.refundRequestId,
        message: approved
          ? `Your refund for "${payload.courseTitle}" was approved.`
          : `Your refund request for "${payload.courseTitle}" was rejected.`,
      });

      await studentNotification;
    } catch (error) {
      this.logger.error('Failed to handle refund.reviewed', error);
    }
  }

  @OnEvent('review.created')
  async handleReviewCreated(payload: {
    reviewId: number;
    courseId: number;
    studentName: string;
    rating: number;
    teacherId: string;
    courseTitle: string;
  }) {
    try {
      const message = `${payload.studentName} left a ${payload.rating}-star review on "${payload.courseTitle}".`;

      const instructorNotification = payload.teacherId
        ? this.notificationsService.create({
            userId: payload.teacherId,
            type: 'review',
            relatedId: payload.courseId,
            targetType: 'course',
            targetTab: 'reviews',
            targetItemId: payload.reviewId,
            message,
          })
        : Promise.resolve();

      await instructorNotification;
    } catch (error) {
      this.logger.error('Failed to handle review.created', error);
    }
  }

  @OnEvent('course.completed')
  async handleCourseCompleted(payload: {
    enrollmentId: number;
    studentId: string;
    teacherId: string | null;
    courseTitle: string;
    courseId: number;
  }) {
    try {
      const studentNotification = this.notificationsService.create({
        userId: payload.studentId,
        type: 'course_completed',
        relatedId: payload.courseId,
        targetType: 'course',
        message: `Congratulations on completing "${payload.courseTitle}"!`,
      });

      const instructorNotification = payload.teacherId
        ? this.notificationsService.create({
            userId: payload.teacherId,
            type: 'course_completed',
            relatedId: payload.enrollmentId,
            targetType: 'enrollment',
            targetCourseId: payload.courseId,
            message: `${await this.userName(payload.studentId)} completed "${payload.courseTitle}".`,
          })
        : Promise.resolve();

      await Promise.all([studentNotification, instructorNotification]);
    } catch (error) {
      this.logger.error('Failed to handle course.completed', error);
    }
  }

  @OnEvent('certificate.issued')
  async handleCertificateIssued(payload: {
    certificateId: number;
    studentId: string;
    courseId: number;
    courseTitle: string;
    uid: string;
  }) {
    try {
      const studentNotification = this.notificationsService.create({
        userId: payload.studentId,
        type: 'certificate_issued',
        relatedId: payload.certificateId,
        message: `Your certificate for "${payload.courseTitle}" is ready.`,
      });

      await studentNotification;
    } catch (error) {
      this.logger.error('Failed to handle certificate.issued', error);
    }
  }

  @OnEvent('quiz.passed')
  async handleQuizPassed(payload: {
    attemptId: number;
    quizId: number;
    quizTitle: string;
    studentId: string;
    score: number;
    courseId: number;
  }) {
    try {
      await this.notificationsService.create({
        userId: payload.studentId,
        type: 'quiz_passed',
        relatedId: payload.courseId,
        targetType: 'course',
        targetItemId: payload.quizId,
        message: `Great job! You passed the quiz "${payload.quizTitle}" with ${payload.score}%.`,
      });
    } catch (error) {
      this.logger.error('Failed to handle quiz.passed', error);
    }
  }

  @OnEvent('qa.question.created')
  async handleQuestionCreated(payload: {
    questionId: number;
    courseId: number;
    courseTitle: string;
    teacherId: string | null;
    authorId: string;
    authorName: string;
    title: string;
  }) {
    try {
      const instructorNotification =
        payload.teacherId && payload.teacherId !== payload.authorId
          ? this.notificationsService.create({
              userId: payload.teacherId,
              type: 'qa_question',
              relatedId: payload.questionId,
              targetCourseId: payload.courseId,
              message: `${payload.authorName} asked a question in "${payload.courseTitle}": ${payload.title}`,
            })
          : Promise.resolve();

      await instructorNotification;
    } catch (error) {
      this.logger.error('Failed to handle qa.question.created', error);
    }
  }

  @OnEvent('payout.released')
  async handlePayoutReleased(payload: {
    instructorId: string;
    settlementId: number;
    amount: string;
    releasedById: string;
  }) {
    try {
      await this.notificationsService.create({
        userId: payload.instructorId,
        type: 'payout_released',
        relatedId: payload.settlementId,
        message: `A payout of NPR ${payload.amount} has been released to your account.`,
      });
    } catch (error) {
      this.logger.error('Failed to handle payout.released', error);
    }
  }

  @OnEvent('qa.answer.created')
  async handleAnswerCreated(payload: {
    answerId: number;
    questionId: number;
    questionTitle: string;
    courseId: number;
    askerId: string;
    answererId: string;
    answererName: string;
  }) {
    try {
      if (payload.askerId === payload.answererId) return;

      await this.notificationsService.create({
        userId: payload.askerId,
        type: 'qa_answer',
        relatedId: payload.questionId,
        targetCourseId: payload.courseId,
        message: `${payload.answererName} answered your question: ${payload.questionTitle}`,
      });
    } catch (error) {
      this.logger.error('Failed to handle qa.answer.created', error);
    }
  }

  @OnEvent('forum.thread.created')
  async handleForumThreadCreated(payload: {
    threadId: number;
    courseId: number;
    courseTitle: string;
    teacherId: string | null;
    authorId: string;
    authorName: string;
    title: string;
  }) {
    try {
      if (!payload.teacherId || payload.teacherId === payload.authorId) return;

      await this.notificationsService.create({
        userId: payload.teacherId,
        type: 'forum_thread',
        relatedId: payload.threadId,
        targetCourseId: payload.courseId,
        message: `${payload.authorName} started a forum thread in "${payload.courseTitle}": ${payload.title}`,
      });
    } catch (error) {
      this.logger.error('Failed to handle forum.thread.created', error);
    }
  }

  @OnEvent('forum.post.created')
  async handleForumPostCreated(payload: {
    postId: number;
    threadId: number;
    threadTitle: string;
    courseId: number;
    threadAuthorId: string;
    parentAuthorId: string | null;
    authorId: string;
    authorName: string;
  }) {
    try {
      const recipients = new Set(
        [payload.threadAuthorId, payload.parentAuthorId].filter(
          (id): id is string => Boolean(id) && id !== payload.authorId,
        ),
      );
      if (recipients.size === 0) return;

      await this.notificationsService.createMany(
        [...recipients].map((userId) => ({
          userId,
          type: 'forum_reply' as const,
          relatedId: payload.threadId,
          targetCourseId: payload.courseId,
          message: `${payload.authorName} replied in your forum thread "${payload.threadTitle}".`,
        })),
      );
    } catch (error) {
      this.logger.error('Failed to handle forum.post.created', error);
    }
  }

  @OnEvent('forum.content.reported')
  async handleForumContentReported(payload: {
    reportId: number;
    targetType: 'thread' | 'post';
    targetId: number;
    courseId: number;
    courseTitle: string;
    teacherId: string | null;
    reporterId: string;
    reason: string;
  }) {
    try {
      const label = payload.targetType === 'thread' ? 'thread' : 'reply';
      const message = `A forum ${label} in "${payload.courseTitle}" was reported for review. Reason: ${payload.reason}`;

      const adminUserIds = await this.notificationsService.notifyAdmins(
        {
          type: 'forum_reported',
          relatedId: payload.reportId,
          targetCourseId: payload.courseId,
          message,
        },
        { resource: 'forums', action: 'update' },
      );

      if (
        payload.teacherId &&
        payload.teacherId !== payload.reporterId &&
        !adminUserIds.includes(payload.teacherId)
      ) {
        await this.notificationsService.create({
          userId: payload.teacherId,
          type: 'forum_reported',
          relatedId: payload.reportId,
          targetCourseId: payload.courseId,
          message,
        });
      }
    } catch (error) {
      this.logger.error('Failed to handle forum.content.reported', error);
    }
  }

  @OnEvent('forum.content.hidden')
  async handleForumContentHidden(payload: {
    targetType: 'thread' | 'post';
    targetId: number;
    courseId: number;
    contentAuthorId: string;
    moderatorId: string;
    reason: string | null;
  }) {
    try {
      if (payload.contentAuthorId === payload.moderatorId) return;

      const label = payload.targetType === 'thread' ? 'thread' : 'reply';
      const suffix = payload.reason ? ` Reason: ${payload.reason}` : '';

      await this.notificationsService.create({
        userId: payload.contentAuthorId,
        type: 'forum_moderated',
        relatedId: payload.targetId,
        targetCourseId: payload.courseId,
        message: `Your forum ${label} was hidden by a moderator.${suffix}`,
      });
    } catch (error) {
      this.logger.error('Failed to handle forum.content.hidden', error);
    }
  }

  @OnEvent('module.published')
  async handleModulePublished(payload: {
    moduleId: number;
    courseId: number;
    teacherId: string | null;
    publishedById: string;
    title: string;
    type?: string;
  }) {
    try {
      if (!payload.teacherId || payload.teacherId === payload.publishedById) {
        return;
      }
      const { courseTitle } = await this.classContext(payload.moduleId);
      const subject =
        !payload.type || payload.type === 'regular'
          ? 'Your live class'
          : payload.type === 'notification'
            ? 'A notice'
            : `A new ${payload.type}`;
      await this.notificationsService.create({
        userId: payload.teacherId,
        type: 'module_published',
        relatedId: payload.moduleId,
        targetCourseId: payload.courseId,
        message: `${subject} "${payload.title}" in "${courseTitle}" was published by an admin.`,
      });
    } catch (error) {
      this.logger.error('Failed to handle module.published', error);
    }
  }

  @OnEvent('module.assignment.created')
  async handleModuleAssignmentCreated(payload: {
    assignmentId: number;
    moduleId: number;
    courseId: number;
    title: string;
    studentIds: string[];
  }) {
    try {
      const { moduleTitle, courseTitle } = await this.classContext(
        payload.moduleId,
      );
      await this.notificationsService.createMany(
        payload.studentIds.map((studentId) => ({
          userId: studentId,
          type: 'module_assignment' as const,
          relatedId: payload.moduleId,
          targetType: 'module' as const,
          targetCourseId: payload.courseId,
          targetTab: 'assignments',
          targetItemId: payload.assignmentId,
          message: `New assignment "${payload.title}" in ${moduleTitle} (${courseTitle}).`,
        })),
      );
    } catch (error) {
      this.logger.error('Failed to handle module.assignment.created', error);
    }
  }

  @OnEvent('module.assignment.submitted')
  async handleModuleAssignmentSubmitted(payload: {
    submissionId: number;
    assignmentId: number;
    moduleId: number;
    courseId: number;
    teacherId: string | null;
    studentId: string;
    assignmentTitle: string;
  }) {
    try {
      if (!payload.teacherId) return;
      const [studentName, { moduleTitle }] = await Promise.all([
        this.userName(payload.studentId),
        this.classContext(payload.moduleId),
      ]);
      await this.notificationsService.create({
        userId: payload.teacherId,
        type: 'module_assignment_submitted',
        relatedId: payload.moduleId,
        targetType: 'module',
        targetCourseId: payload.courseId,
        targetTab: 'assignments',
        targetItemId: payload.assignmentId,
        message: `${studentName} submitted "${payload.assignmentTitle}" in ${moduleTitle}.`,
      });
    } catch (error) {
      this.logger.error('Failed to handle module.assignment.submitted', error);
    }
  }

  @OnEvent('module.assignment.graded')
  async handleModuleAssignmentGraded(payload: {
    assignmentId: number;
    moduleId: number;
    courseId: number;
    studentId: string;
    assignmentTitle: string;
    score: string | null;
  }) {
    try {
      const scoreText =
        payload.score === null ? '' : ` Score: ${payload.score}.`;
      await this.notificationsService.create({
        userId: payload.studentId,
        type: 'assignment_graded',
        relatedId: payload.moduleId,
        targetType: 'module',
        targetCourseId: payload.courseId,
        targetTab: 'assignments',
        targetItemId: payload.assignmentId,
        message: `Your assignment "${payload.assignmentTitle}" was graded.${scoreText}`,
      });
    } catch (error) {
      this.logger.error('Failed to handle module.assignment.graded', error);
    }
  }

  @OnEvent('module.note.created')
  async handleModuleNoteCreated(payload: {
    noteId: number;
    moduleId: number;
    courseId: number;
    title: string;
    studentIds: string[];
  }) {
    try {
      const { moduleTitle, courseTitle } = await this.classContext(
        payload.moduleId,
      );
      await this.notificationsService.createMany(
        payload.studentIds.map((studentId) => ({
          userId: studentId,
          type: 'module_note' as const,
          relatedId: payload.moduleId,
          targetType: 'module' as const,
          targetCourseId: payload.courseId,
          targetTab: 'notes',
          targetItemId: payload.noteId,
          message: `New note "${payload.title}" in ${moduleTitle} (${courseTitle}).`,
        })),
      );
    } catch (error) {
      this.logger.error('Failed to handle module.note.created', error);
    }
  }

  @OnEvent('module.resource.created')
  async handleModuleResourceCreated(payload: {
    resourceId: number;
    moduleId: number;
    courseId: number;
    title: string;
    studentIds: string[];
  }) {
    try {
      const { moduleTitle, courseTitle } = await this.classContext(
        payload.moduleId,
      );
      await this.notificationsService.createMany(
        payload.studentIds.map((studentId) => ({
          userId: studentId,
          type: 'module_resource' as const,
          relatedId: payload.moduleId,
          targetType: 'module' as const,
          targetCourseId: payload.courseId,
          targetTab: 'resources',
          targetItemId: payload.resourceId,
          message: `New resource "${payload.title}" in ${moduleTitle} (${courseTitle}).`,
        })),
      );
    } catch (error) {
      this.logger.error('Failed to handle module.resource.created', error);
    }
  }

  @OnEvent('module.announcement.created')
  async handleModuleAnnouncementCreated(payload: {
    announcementId: number;
    moduleId: number;
    courseId: number;
    title: string;
    studentIds: string[];
  }) {
    try {
      const { moduleTitle, courseTitle } = await this.classContext(
        payload.moduleId,
      );
      await this.notificationsService.createMany(
        payload.studentIds.map((studentId) => ({
          userId: studentId,
          type: 'module_announcement' as const,
          relatedId: payload.moduleId,
          targetType: 'module' as const,
          targetCourseId: payload.courseId,
          targetTab: 'announcements',
          targetItemId: payload.announcementId,
          message: `New announcement "${payload.title}" in ${moduleTitle} (${courseTitle}).`,
        })),
      );
    } catch (error) {
      this.logger.error('Failed to handle module.announcement.created', error);
    }
  }

  @OnEvent('chat.message.created')
  async handleChatMessageCreated(payload: {
    courseId: number;
    authorId: string;
    authorName: string;
    body: string;
  }) {
    try {
      const [course, members, staff] = await Promise.all([
        this.database.query.courses.findFirst({
          where: eq(schema.courses.id, payload.courseId),
          columns: { title: true, teacherId: true },
        }),
        this.database
          .select({ userId: schema.enrollments.studentId })
          .from(schema.enrollments)
          .where(
            and(
              eq(schema.enrollments.courseId, payload.courseId),
              inArray(schema.enrollments.status, ['active', 'completed']),
            ),
          ),
        this.notificationsService.getStaffUserIdsForCourse(payload.courseId),
      ]);
      if (!course) return;

      // Students may answer each other all day, so one unread notification per course is
      // enough for them. Messages from the teacher or an admin always notify students,
      // except for a burst of messages within a minute.
      const fromStaff =
        payload.authorId === course.teacherId ||
        staff.includes(payload.authorId);
      const alreadyNotified = await this.database
        .select({ userId: schema.notifications.userId })
        .from(schema.notifications)
        .where(
          and(
            eq(schema.notifications.type, 'chat_message'),
            eq(schema.notifications.relatedId, payload.courseId),
            eq(schema.notifications.isRead, false),
            fromStaff
              ? gt(
                  schema.notifications.createdAt,
                  new Date(Date.now() - STAFF_CHAT_BURST_MS),
                )
              : undefined,
          ),
        );

      const skip = new Set(alreadyNotified.map((row) => row.userId));
      skip.add(payload.authorId);
      const recipients = new Set(members.map((row) => row.userId));
      if (course.teacherId) recipients.add(course.teacherId);
      for (const userId of staff) recipients.add(userId);

      await this.notificationsService.createMany(
        [...recipients]
          .filter((userId) => !skip.has(userId))
          .map((userId) => ({
            userId,
            type: 'chat_message' as const,
            relatedId: payload.courseId,
            targetType: 'chat' as const,
            targetCourseId: payload.courseId,
            message: `${payload.authorName} in ${course.title}: ${excerpt(payload.body)}`,
          })),
      );
    } catch (error) {
      this.logger.error('Failed to handle chat.message.created', error);
    }
  }

  @OnEvent('module.query.created')
  async handleModuleQueryCreated(payload: {
    queryId: number;
    moduleId: number;
    courseId: number;
    teacherId: string | null;
    studentId: string;
    studentName: string;
    body: string;
  }) {
    try {
      const { moduleTitle, courseTitle } = await this.classContext(
        payload.moduleId,
      );
      if (!payload.teacherId) return;
      await this.notificationsService.create({
        userId: payload.teacherId,
        type: 'module_query',
        relatedId: payload.moduleId,
        targetCourseId: payload.courseId,
        message: `${payload.studentName} asked a question in ${moduleTitle} (${courseTitle}): ${excerpt(payload.body)}`,
      });
    } catch (error) {
      this.logger.error('Failed to handle module.query.created', error);
    }
  }

  @OnEvent('module.query.replied')
  async handleModuleQueryReplied(payload: {
    queryId: number;
    moduleId: number;
    courseId: number;
    studentId: string;
    authorName: string;
  }) {
    try {
      const { moduleTitle, courseTitle } = await this.classContext(
        payload.moduleId,
      );
      await this.notificationsService.create({
        userId: payload.studentId,
        type: 'module_query',
        relatedId: payload.moduleId,
        targetCourseId: payload.courseId,
        message: `${payload.authorName} replied to your question in ${moduleTitle} (${courseTitle}).`,
      });
    } catch (error) {
      this.logger.error('Failed to handle module.query.replied', error);
    }
  }

  @OnEvent('module.offer.responded')
  async handleOfferResponded(payload: {
    moduleId: number;
    courseId: number;
    studentId: string;
    choiceId: string | null;
    moduleTitle: string;
  }) {
    try {
      const studentName = await this.userName(payload.studentId);
      await this.notificationsService.notifyAdmins(
        {
          type: 'offer_responded',
          relatedId: payload.moduleId,
          targetCourseId: payload.courseId,
          message: `${studentName} responded to the offer "${payload.moduleTitle}".`,
        },
        { resource: 'courses', action: 'update' },
      );
    } catch (error) {
      this.logger.error('Failed to handle module.offer.responded', error);
    }
  }

  @OnEvent('class.reminder')
  async handleClassReminder(payload: {
    moduleId: number;
    moduleTitle: string;
    courseId: number;
    courseTitle: string;
    startTime: string;
    kind: 't_minus_60' | 'start';
    studentIds: string[];
  }) {
    try {
      const message =
        payload.kind === 't_minus_60'
          ? `"${payload.moduleTitle}" (${payload.courseTitle}) starts in 1 hour, at ${payload.startTime}.`
          : `"${payload.moduleTitle}" (${payload.courseTitle}) is starting now. Join the class.`;

      await this.notificationsService.createMany(
        payload.studentIds.map((studentId) => ({
          userId: studentId,
          type: 'class_reminder' as const,
          relatedId: payload.moduleId,
          targetType: 'module' as const,
          targetCourseId: payload.courseId,
          message,
        })),
      );
    } catch (error) {
      this.logger.error('Failed to handle class.reminder', error);
    }
  }

  @OnEvent('module.live.started')
  async handleModuleLiveStarted(payload: {
    moduleId: number;
    courseId: number;
    moduleTitle: string;
    actorId?: string;
  }) {
    try {
      const [staffIds, { courseTitle }, actorName] = await Promise.all([
        this.notificationsService.getStaffUserIdsForCourse(payload.courseId),
        this.classContext(payload.moduleId),
        payload.actorId
          ? this.userName(payload.actorId)
          : Promise.resolve('The teacher'),
      ]);
      const recipients = staffIds.filter((id) => id !== payload.actorId);
      if (recipients.length === 0) return;

      await this.notificationsService.createMany(
        recipients.map((userId) => ({
          userId,
          type: 'class_started' as const,
          relatedId: payload.moduleId,
          targetType: 'module' as const,
          targetCourseId: payload.courseId,
          message: `${actorName} started "${payload.moduleTitle}" (${courseTitle}).`,
        })),
      );
    } catch (error) {
      this.logger.error('Failed to handle module.live.started', error);
    }
  }

  @OnEvent('module.classes.shifted')
  async handleClassesShifted(payload: {
    noticeId: number;
    courseId: number;
    noticeTitle: string;
    count: number;
  }) {
    try {
      const students = await this.database
        .select({ id: schema.enrollments.studentId })
        .from(schema.enrollments)
        .where(
          and(
            eq(schema.enrollments.courseId, payload.courseId),
            inArray(schema.enrollments.status, ['active', 'completed']),
          ),
        );
      if (students.length === 0) return;
      const { courseTitle } = await this.classContext(payload.noticeId);
      const classes = payload.count === 1 ? 'class' : 'classes';

      await this.notificationsService.createMany(
        students.map(({ id }) => ({
          userId: id,
          type: 'class_rescheduled' as const,
          relatedId: payload.noticeId,
          targetType: 'module' as const,
          targetCourseId: payload.courseId,
          message: `${payload.noticeTitle}: the next ${payload.count} ${classes} of ${courseTitle} moved forward by one class day.`,
        })),
      );
    } catch (error) {
      this.logger.error('Failed to handle module.classes.shifted', error);
    }
  }

  @OnEvent('module.cancelled')
  async handleModuleCancelled(payload: {
    moduleId: number;
    courseId: number;
    moduleTitle: string;
    cancellationReason: string | null;
    studentIds: string[];
  }) {
    try {
      if (payload.studentIds.length === 0) return;

      const { courseTitle } = await this.classContext(payload.moduleId);

      const message = payload.cancellationReason
        ? `Class "${payload.moduleTitle}" (${courseTitle}) was cancelled. Reason: ${payload.cancellationReason}`
        : `Class "${payload.moduleTitle}" (${courseTitle}) was cancelled.`;

      await this.notificationsService.createMany(
        payload.studentIds.map((studentId) => ({
          userId: studentId,
          type: 'class_cancelled' as const,
          relatedId: payload.moduleId,
          targetCourseId: payload.courseId,
          message,
        })),
      );
    } catch (error) {
      this.logger.error('Failed to handle module.cancelled', error);
    }
  }
}
