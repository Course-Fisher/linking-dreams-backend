import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { NotificationsService } from './notifications.service';

@Injectable()
export class NotificationsListener {
  private readonly logger = new Logger(NotificationsListener.name);

  constructor(private readonly notificationsService: NotificationsService) {}

  @OnEvent('user.signed_up')
  async handleUserSignedUp(payload: {
    userId: string;
    name: string;
    role: string;
  }) {
    try {
      const messagesByRole: Record<string, string> = {
        admin: `Welcome aboard, ${payload.name}! Your admin account is ready to go.`,
        instructor: `Welcome to Linking Dreams, ${payload.name}! Finish your instructor onboarding to start publishing courses.`,
        user: `Welcome to Linking Dreams, ${payload.name}! Explore our courses and start learning today.`,
      };
      const message = messagesByRole[payload.role] ?? messagesByRole.user;

      await this.notificationsService.create({
        userId: payload.userId,
        type: 'welcome',
        message,
      });

      await this.notificationsService.notifyAdmins({
        type: 'welcome',
        message: `A new ${payload.role} just joined: ${payload.name}.`,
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
        message:
          'Your instructor application has been received and is under review. We will let you know once it is approved.',
      });

      await this.notificationsService.notifyAdmins({
        type: 'instructor_application',
        relatedId: payload.profileId,
        message: `${payload.name} submitted an instructor application awaiting review.`,
      });
    } catch (error) {
      this.logger.error('Failed to handle instructor.profile.submitted', error);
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
        message:
          'Congratulations! Your instructor application has been approved. You can now create and publish courses.',
      });

      await this.notificationsService.notifyAdmins({
        type: 'instructor_approved',
        relatedId: payload.profileId,
        message: 'An instructor application has been approved.',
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
    studentIds: string[];
  }) {
    try {
      const studentNotifications = this.notificationsService.createMany(
        payload.studentIds.map((studentId) => ({
          userId: studentId,
          type: 'course_published' as const,
          relatedId: payload.courseId,
          message: `New content is live in "${payload.title}". Jump back in and keep learning!`,
        })),
      );

      const instructorNotification = payload.teacherId
        ? this.notificationsService.create({
            userId: payload.teacherId,
            type: 'course_published',
            relatedId: payload.courseId,
            message: `Your course "${payload.title}" is now published and visible to students.`,
          })
        : Promise.resolve();

      const adminNotification = this.notificationsService.notifyAdmins({
        type: 'course_published',
        relatedId: payload.courseId,
        message: `Course "${payload.title}" has been published.`,
      });

      await Promise.all([
        studentNotifications,
        instructorNotification,
        adminNotification,
      ]);
    } catch (error) {
      this.logger.error('Failed to handle course.published', error);
    }
  }

  @OnEvent('course.unpublished')
  async handleCourseUnpublished(payload: {
    courseId: number;
    teacherId: string;
    title: string;
    studentIds: string[];
  }) {
    try {
      const studentNotifications = this.notificationsService.createMany(
        payload.studentIds.map((studentId) => ({
          userId: studentId,
          type: 'course_unpublished' as const,
          relatedId: payload.courseId,
          message: `"${payload.title}" is temporarily unavailable. Your progress is saved and we will notify you when it is back.`,
        })),
      );

      const instructorNotification = payload.teacherId
        ? this.notificationsService.create({
            userId: payload.teacherId,
            type: 'course_unpublished',
            relatedId: payload.courseId,
            message: `Your course "${payload.title}" has been unpublished and is no longer visible to students.`,
          })
        : Promise.resolve();

      const adminNotification = this.notificationsService.notifyAdmins({
        type: 'course_unpublished',
        relatedId: payload.courseId,
        message: `Course "${payload.title}" has been unpublished.`,
      });

      await Promise.all([
        studentNotifications,
        instructorNotification,
        adminNotification,
      ]);
    } catch (error) {
      this.logger.error('Failed to handle course.unpublished', error);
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
          relatedId: payload.announcementId,
          message: `New announcement in "${payload.courseTitle}": ${payload.announcementTitle}`,
        })),
      );

      const adminNotification = this.notificationsService.notifyAdmins({
        type: 'announcement',
        relatedId: payload.announcementId,
        message: `New announcement in "${payload.courseTitle}": ${payload.announcementTitle}`,
      });

      await Promise.all([studentNotifications, adminNotification]);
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
  }) {
    try {
      const studentNotification = this.notificationsService.create({
        userId: payload.studentId,
        type: 'enrollment',
        relatedId: payload.enrollmentId,
        message: `You're enrolled in "${payload.courseTitle}". Happy learning!`,
      });

      const instructorNotification = payload.teacherId
        ? this.notificationsService.create({
            userId: payload.teacherId,
            type: 'enrollment',
            relatedId: payload.enrollmentId,
            message: `${payload.studentName} just enrolled in your course "${payload.courseTitle}".`,
          })
        : Promise.resolve();

      const adminNotification = this.notificationsService.notifyAdmins({
        type: 'enrollment',
        relatedId: payload.enrollmentId,
        message: `${payload.studentName} enrolled in "${payload.courseTitle}".`,
      });

      await Promise.all([
        studentNotification,
        instructorNotification,
        adminNotification,
      ]);
    } catch (error) {
      this.logger.error('Failed to handle enrollment.created', error);
    }
  }

  @OnEvent('transaction.initiated')
  async handleTransactionInitiated(payload: {
    transactionId: number;
    studentId: string;
    studentName: string;
    teacherId: string | null;
    courseTitle: string;
  }) {
    try {
      const studentNotification = this.notificationsService.create({
        userId: payload.studentId,
        type: 'transaction_initiated',
        relatedId: payload.transactionId,
        message: `We received your enrollment request for "${payload.courseTitle}". It will be activated once your payment is confirmed.`,
      });

      const instructorNotification = payload.teacherId
        ? this.notificationsService.create({
            userId: payload.teacherId,
            type: 'transaction_initiated',
            relatedId: payload.transactionId,
            message: `${payload.studentName} requested to enroll in your course "${payload.courseTitle}".`,
          })
        : Promise.resolve();

      const adminNotification = this.notificationsService.notifyAdmins({
        type: 'transaction_initiated',
        relatedId: payload.transactionId,
        message: `${payload.studentName} requested enrollment in "${payload.courseTitle}". Please review the payment.`,
      });

      await Promise.all([
        studentNotification,
        instructorNotification,
        adminNotification,
      ]);
    } catch (error) {
      this.logger.error('Failed to handle transaction.initiated', error);
    }
  }

  @OnEvent('transaction.verified')
  async handleTransactionVerified(payload: {
    transactionId: number;
    studentId: string;
    studentName: string;
    teacherId: string | null;
    courseTitle: string;
    status: string;
  }) {
    try {
      const approved = payload.status === 'completed';

      const studentMessage = approved
        ? `Your payment for "${payload.courseTitle}" is confirmed. You now have full access, enjoy the course!`
        : `Your payment for "${payload.courseTitle}" could not be verified. Please check your details and try again.`;

      const studentNotification = this.notificationsService.create({
        userId: payload.studentId,
        type: 'transaction_completed',
        relatedId: payload.transactionId,
        message: studentMessage,
      });

      const instructorNotification =
        approved && payload.teacherId
          ? this.notificationsService.create({
              userId: payload.teacherId,
              type: 'transaction_completed',
              relatedId: payload.transactionId,
              message: `${payload.studentName} successfully enrolled in your course "${payload.courseTitle}".`,
            })
          : Promise.resolve();

      const adminNotification = this.notificationsService.notifyAdmins({
        type: 'transaction_completed',
        relatedId: payload.transactionId,
        message: approved
          ? `Payment by ${payload.studentName} for "${payload.courseTitle}" was confirmed.`
          : `Payment by ${payload.studentName} for "${payload.courseTitle}" was rejected.`,
      });

      await Promise.all([
        studentNotification,
        instructorNotification,
        adminNotification,
      ]);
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
      const instructorNotification = payload.teacherId
        ? this.notificationsService.create({
            userId: payload.teacherId,
            type: 'refund_requested',
            relatedId: payload.refundRequestId,
            message: `${payload.studentName} requested a refund for "${payload.courseTitle}".`,
          })
        : Promise.resolve();

      const adminNotification = this.notificationsService.notifyAdmins({
        type: 'refund_requested',
        relatedId: payload.refundRequestId,
        message: `${payload.studentName} requested a refund for "${payload.courseTitle}".`,
      });

      await Promise.all([instructorNotification, adminNotification]);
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
          ? `Your refund for "${payload.courseTitle}" has been approved.`
          : `Your refund request for "${payload.courseTitle}" was rejected.`,
      });

      const adminNotification = this.notificationsService.notifyAdmins({
        type: approved ? 'refund_approved' : 'refund_rejected',
        relatedId: payload.refundRequestId,
        message: `Refund for "${payload.courseTitle}" (${payload.studentName}) was ${payload.status}.`,
      });

      await Promise.all([studentNotification, adminNotification]);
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
            relatedId: payload.reviewId,
            message,
          })
        : Promise.resolve();

      const adminNotification = this.notificationsService.notifyAdmins({
        type: 'review',
        relatedId: payload.reviewId,
        message,
      });

      await Promise.all([instructorNotification, adminNotification]);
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
  }) {
    try {
      const studentNotification = this.notificationsService.create({
        userId: payload.studentId,
        type: 'course_completed',
        relatedId: payload.enrollmentId,
        message: `Congratulations on completing "${payload.courseTitle}"! Keep up the great work.`,
      });

      const instructorNotification = payload.teacherId
        ? this.notificationsService.create({
            userId: payload.teacherId,
            type: 'course_completed',
            relatedId: payload.enrollmentId,
            message: `A student just completed your course "${payload.courseTitle}".`,
          })
        : Promise.resolve();

      const adminNotification = this.notificationsService.notifyAdmins({
        type: 'course_completed',
        relatedId: payload.enrollmentId,
        message: `A student completed "${payload.courseTitle}".`,
      });

      await Promise.all([
        studentNotification,
        instructorNotification,
        adminNotification,
      ]);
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
        message: `Your certificate for "${payload.courseTitle}" is ready. Download or share it any time.`,
      });

      const adminNotification = this.notificationsService.notifyAdmins({
        type: 'certificate_issued',
        relatedId: payload.certificateId,
        message: `A certificate was issued for "${payload.courseTitle}".`,
      });

      await Promise.all([studentNotification, adminNotification]);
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
  }) {
    try {
      await this.notificationsService.create({
        userId: payload.studentId,
        type: 'quiz_passed',
        relatedId: payload.quizId,
        message: `Great job! You passed the quiz "${payload.quizTitle}" with ${payload.score}%.`,
      });

      await this.notificationsService.notifyAdmins({
        type: 'quiz_passed',
        relatedId: payload.quizId,
        message: `A student passed the quiz "${payload.quizTitle}" (${payload.score}%).`,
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
              message: `${payload.authorName} asked a question in "${payload.courseTitle}": ${payload.title}`,
            })
          : Promise.resolve();

      const adminNotification = this.notificationsService.notifyAdmins({
        type: 'qa_question',
        relatedId: payload.questionId,
        message: `New question in "${payload.courseTitle}": ${payload.title}`,
      });

      await Promise.all([instructorNotification, adminNotification]);
    } catch (error) {
      this.logger.error('Failed to handle qa.question.created', error);
    }
  }

  @OnEvent('student.checked-in')
  async handleStudentCheckedIn(payload: {
    courseId: number;
    teacherId: string;
    studentId: string;
    studentName: string;
    courseTitle: string;
  }) {
    try {
      await this.notificationsService.create({
        userId: payload.teacherId,
        type: 'student_checked_in',
        relatedId: payload.courseId,
        message: `${payload.studentName} checked in to "${payload.courseTitle}".`,
      });
    } catch (error) {
      this.logger.error('Failed to handle student.checked-in', error);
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
        message: `${payload.answererName} answered your question: ${payload.questionTitle}`,
      });
    } catch (error) {
      this.logger.error('Failed to handle qa.answer.created', error);
    }
  }
}
