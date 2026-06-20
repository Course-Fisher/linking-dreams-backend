import { Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { NotificationsService } from './notifications.service';

@Injectable()
export class NotificationsListener {
  constructor(private readonly notificationsService: NotificationsService) {}

  @OnEvent('user.signed_up')
  async handleUserSignedUp(payload: {
    userId: string;
    name: string;
    role: string;
  }) {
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
  }

  @OnEvent('instructor.profile.approved')
  async handleInstructorApproved(payload: {
    userId: string;
    profileId: number;
  }) {
    await this.notificationsService.create({
      userId: payload.userId,
      type: 'enrollment',
      relatedId: payload.profileId,
      message: 'Your instructor application has been approved! Welcome aboard.',
    });
  }

  @OnEvent('course.published')
  async handleCoursePublished(payload: {
    courseId: number;
    teacherId: string;
    title: string;
    studentIds: string[];
  }) {
    const promises = payload.studentIds.map((studentId) =>
      this.notificationsService.create({
        userId: studentId,
        type: 'course_published',
        relatedId: payload.courseId,
        message: `New course published: ${payload.title}`,
      }),
    );
    await Promise.all(promises);
  }

  @OnEvent('announcement.created')
  async handleAnnouncementCreated(payload: {
    announcementId: number;
    courseId: number;
    courseTitle: string;
    announcementTitle: string;
    studentIds: string[];
  }) {
    const promises = payload.studentIds.map((studentId) =>
      this.notificationsService.create({
        userId: studentId,
        type: 'announcement',
        relatedId: payload.announcementId,
        message: `New announcement in ${payload.courseTitle}: ${payload.announcementTitle}`,
      }),
    );
    await Promise.all(promises);
  }

  @OnEvent('enrollment.created')
  async handleEnrollmentCreated(payload: {
    enrollmentId: number;
    studentId: string;
    courseTitle: string;
  }) {
    await this.notificationsService.create({
      userId: payload.studentId,
      type: 'enrollment',
      relatedId: payload.enrollmentId,
      message: `You are enrolled in "${payload.courseTitle}"`,
    });
  }

  @OnEvent('transaction.initiated')
  async handleTransactionInitiated(payload: {
    transactionId: number;
    studentName: string;
    courseTitle: string;
    recipientIds: string[];
  }) {
    const promises = payload.recipientIds.map((userId) =>
      this.notificationsService.create({
        userId,
        type: 'transaction_initiated',
        relatedId: payload.transactionId,
        message: `${payload.studentName} requested enrollment in "${payload.courseTitle}"`,
      }),
    );
    await Promise.all(promises);
  }

  @OnEvent('transaction.verified')
  async handleTransactionVerified(payload: {
    transactionId: number;
    studentId: string;
    courseTitle: string;
    status: string;
  }) {
    await this.notificationsService.create({
      userId: payload.studentId,
      type: 'transaction_completed',
      relatedId: payload.transactionId,
      message: `Your payment for "${payload.courseTitle}" has been ${payload.status}.`,
    });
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
    await this.notificationsService.create({
      userId: payload.teacherId,
      type: 'review',
      relatedId: payload.reviewId,
      message: `${payload.studentName} left a ${payload.rating}-star review on "${payload.courseTitle}"`,
    });
  }
}
