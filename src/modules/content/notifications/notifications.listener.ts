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
        admin: `Welcome, ${payload.name}! Your admin account is ready.`,
        instructor: `Welcome, ${payload.name}! Complete your instructor onboarding to start creating courses.`,
        user: `Welcome, ${payload.name}! Glad to have you on Linking Dreams.`,
      };
      const message = messagesByRole[payload.role] ?? messagesByRole.user;

      await this.notificationsService.create({
        userId: payload.userId,
        type: 'welcome',
        message,
      });

      await this.notificationsService.notifyAdmins({
        type: 'welcome',
        message: `New ${payload.role} signed up: ${payload.name}`,
      });
    } catch (error) {
      this.logger.error('Failed to handle user.signed_up', error);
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
        type: 'enrollment',
        relatedId: payload.profileId,
        message: 'Your instructor application has been approved! Welcome aboard.',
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
      const promises = payload.studentIds.map((studentId) =>
        this.notificationsService.create({
          userId: studentId,
          type: 'course_published',
          relatedId: payload.courseId,
          message: `New course published: ${payload.title}`,
        }),
      );
      await Promise.all(promises);
    } catch (error) {
      this.logger.error('Failed to handle course.published', error);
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
      const promises = payload.studentIds.map((studentId) =>
        this.notificationsService.create({
          userId: studentId,
          type: 'announcement',
          relatedId: payload.announcementId,
          message: `New announcement in ${payload.courseTitle}: ${payload.announcementTitle}`,
        }),
      );
      await Promise.all(promises);
    } catch (error) {
      this.logger.error('Failed to handle announcement.created', error);
    }
  }

  @OnEvent('enrollment.created')
  async handleEnrollmentCreated(payload: {
    enrollmentId: number;
    studentId: string;
    courseTitle: string;
  }) {
    try {
      await this.notificationsService.create({
        userId: payload.studentId,
        type: 'enrollment',
        relatedId: payload.enrollmentId,
        message: `You are enrolled in "${payload.courseTitle}"`,
      });
    } catch (error) {
      this.logger.error('Failed to handle enrollment.created', error);
    }
  }

  @OnEvent('transaction.initiated')
  async handleTransactionInitiated(payload: {
    transactionId: number;
    studentName: string;
    courseTitle: string;
    recipientIds: string[];
  }) {
    try {
      const promises = payload.recipientIds.map((userId) =>
        this.notificationsService.create({
          userId,
          type: 'transaction_initiated',
          relatedId: payload.transactionId,
          message: `${payload.studentName} requested enrollment in "${payload.courseTitle}"`,
        }),
      );
      await Promise.all(promises);
    } catch (error) {
      this.logger.error('Failed to handle transaction.initiated', error);
    }
  }

  @OnEvent('transaction.verified')
  async handleTransactionVerified(payload: {
    transactionId: number;
    studentId: string;
    courseTitle: string;
    status: string;
  }) {
    try {
      await this.notificationsService.create({
        userId: payload.studentId,
        type: 'transaction_completed',
        relatedId: payload.transactionId,
        message: `Your payment for "${payload.courseTitle}" has been ${payload.status}.`,
      });
    } catch (error) {
      this.logger.error('Failed to handle transaction.verified', error);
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
      await this.notificationsService.create({
        userId: payload.teacherId,
        type: 'review',
        relatedId: payload.reviewId,
        message: `${payload.studentName} left a ${payload.rating}-star review on "${payload.courseTitle}"`,
      });
    } catch (error) {
      this.logger.error('Failed to handle review.created', error);
    }
  }
}
