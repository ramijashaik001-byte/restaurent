import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../database/prisma';
import { NotificationType, NotificationChannel, UserRole } from '@prisma/client';
import { requirePermission, AuthenticatedRequest } from '../middleware/auth';
import { logger } from '../utils/logger';

const createNotificationSchema = z.object({
  body: z.object({
    userId: z.string().uuid(),
    type: z.nativeEnum(NotificationType),
    channel: z.nativeEnum(NotificationChannel),
    title: z.string().min(1).max(200),
    message: z.string().min(1),
    data: z.record(z.unknown()).optional(),
  }),
});

const createBulkNotificationSchema = z.object({
  body: z.object({
    userIds: z.array(z.string().uuid()).min(1),
    type: z.nativeEnum(NotificationType),
    channel: z.nativeEnum(NotificationChannel),
    title: z.string().min(1).max(200),
    message: z.string().min(1),
    data: z.record(z.unknown()).optional(),
  }),
});

const notificationQuerySchema = z.object({
  query: z.object({
    page: z.coerce.number().min(1).default(1),
    limit: z.coerce.number().min(1).max(100).default(20),
    type: z.nativeEnum(NotificationType).optional(),
    channel: z.nativeEnum(NotificationChannel).optional(),
    isRead: z.coerce.boolean().optional(),
    startDate: z.string().datetime().optional(),
    endDate: z.string().datetime().optional(),
  }),
});

const notificationParamsSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
});

export async function notificationRoutes(app: FastifyInstance): Promise<void> {
  app.get('/', {
    schema: notificationQuerySchema,
    preHandler: [async (request: AuthenticatedRequest, reply) => {
      // Users can only see their own notifications unless they have admin permission
      const userId = request.user!.id;
      const userRole = request.user!.role;

      if (userRole !== 'SUPER_ADMIN' && userRole !== 'ADMIN') {
        // Modify the query to only show user's own notifications
        (request.query as any).userId = userId;
      }
    }],
  }, async (request: AuthenticatedRequest, reply) => {
    const { page, limit, type, channel, isRead, startDate, endDate } = request.query as any;

    const where: any = {};

    // Users can only see their own notifications
    if (request.user?.role !== 'SUPER_ADMIN' && request.user?.role !== 'ADMIN') {
      where.userId = request.user!.id;
    } else if (request.query.userId) {
      where.userId = request.query.userId;
    }

    if (type) where.type = type;
    if (channel) where.channel = channel;
    if (isRead !== undefined) where.isRead = isRead;
    if (startDate || endDate) {
      where.createdAt = {};
      if (startDate) where.createdAt.gte = new Date(startDate);
      if (endDate) where.createdAt.lte = new Date(endDate);
    }

    const [notifications, total] = await Promise.all([
      prisma.notification.findMany({
        where,
        include: { user: { select: { id: true, firstName: true, lastName: true, email: true } } },
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),
      prisma.notification.count({ where }),
    ]);

    return reply.send({
      success: true,
      data: { notifications, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } },
    });
  });

  app.get('/unread-count', {
    preHandler: [async (request: AuthenticatedRequest, reply) => {}],
  }, async (request: AuthenticatedRequest, reply) => {
    const where: any = { isRead: false };

    if (request.user?.role !== 'SUPER_ADMIN' && request.user?.role !== 'ADMIN') {
      where.userId = request.user!.id;
    }

    const count = await prisma.notification.count({ where });

    return reply.send({
      success: true,
      data: { count },
    });
  });

  app.get('/:id', {
    schema: notificationParamsSchema,
  }, async (request: AuthenticatedRequest, reply) => {
    const { id } = request.params as { id: string };

    const notification = await prisma.notification.findUnique({
      where: { id },
      include: { user: { select: { id: true, firstName: true, lastName: true, email: true } } },
    });

    if (!notification) {
      return reply.status(404).send({
        success: false,
        error: 'NOTIFICATION_NOT_FOUND',
        message: 'Notification not found',
      });
    }

    // Check access
    if (request.user?.role !== 'SUPER_ADMIN' && request.user?.role !== 'ADMIN' && notification.userId !== request.user!.id) {
      return reply.status(403).send({
        success: false,
        error: 'FORBIDDEN',
        message: 'Access denied',
      });
    }

    return reply.send({
      success: true,
      data: { notification },
    });
  });

  app.post('/', {
    schema: createNotificationSchema,
    preHandler: [requirePermission('notifications:write')],
  }, async (request: AuthenticatedRequest, reply) => {
    const data = request.body;

    const user = await prisma.user.findUnique({ where: { id: data.userId } });
    if (!user) {
      return reply.status(404).send({
        success: false,
        error: 'USER_NOT_FOUND',
        message: 'User not found',
      });
    }

    const notification = await prisma.notification.create({
      data: {
        ...data,
        sentAt: new Date(),
      },
    });

    // TODO: Actually send the notification via the specified channel

    return reply.status(201).send({
      success: true,
      message: 'Notification created successfully',
      data: { notification },
    });
  });

  app.post('/bulk', {
    schema: createBulkNotificationSchema,
    preHandler: [requirePermission('notifications:write')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { userIds, type, channel, title, message, data } = request.body;

    const users = await prisma.user.findMany({
      where: { id: { in: userIds } },
      select: { id: true },
    });

    if (users.length !== userIds.length) {
      return reply.status(400).send({
        success: false,
        error: 'INVALID_USERS',
        message: 'One or more users not found',
      });
    }

    const notifications = await prisma.notification.createMany({
      data: userIds.map((userId) => ({
        userId,
        type,
        channel,
        title,
        message,
        data,
        sentAt: new Date(),
      })),
    });

    return reply.status(201).send({
      success: true,
      message: `Notifications created for ${notifications.count} users`,
      data: { count: notifications.count },
    });
  });

  app.patch('/:id/read', {
    schema: notificationParamsSchema,
  }, async (request: AuthenticatedRequest, reply) => {
    const { id } = request.params as { id: string };

    const notification = await prisma.notification.findUnique({ where: { id } });
    if (!notification) {
      return reply.status(404).send({
        success: false,
        error: 'NOTIFICATION_NOT_FOUND',
        message: 'Notification not found',
      });
    }

    // Check access
    if (request.user?.role !== 'SUPER_ADMIN' && request.user?.role !== 'ADMIN' && notification.userId !== request.user!.id) {
      return reply.status(403).send({
        success: false,
        error: 'FORBIDDEN',
        message: 'Access denied',
      });
    }

    if (notification.isRead) {
      return reply.send({
        success: true,
        message: 'Notification already marked as read',
        data: { notification },
      });
    }

    const updated = await prisma.notification.update({
      where: { id },
      data: { isRead: true, readAt: new Date() },
    });

    return reply.send({
      success: true,
      message: 'Notification marked as read',
      data: { notification: updated },
    });
  });

  app.post('/read-all', {
    schema: {
      body: z.object({ userId: z.string().uuid().optional() }),
    },
    preHandler: [async (request: AuthenticatedRequest, reply) => {}],
  }, async (request: AuthenticatedRequest, reply) => {
    const { userId } = request.body;
    const targetUserId = userId || request.user!.id;

    // Check access
    if (request.user?.role !== 'SUPER_ADMIN' && request.user?.role !== 'ADMIN' && targetUserId !== request.user!.id) {
      return reply.status(403).send({
        success: false,
        error: 'FORBIDDEN',
        message: 'Access denied',
      });
    }

    const result = await prisma.notification.updateMany({
      where: { userId: targetUserId, isRead: false },
      data: { isRead: true, readAt: new Date() },
    });

    return reply.send({
      success: true,
      message: `${result.count} notifications marked as read`,
      data: { count: result.count },
    });
  });

  app.delete('/:id', {
    schema: notificationParamsSchema,
  }, async (request: AuthenticatedRequest, reply) => {
    const { id } = request.params as { id: string };

    const notification = await prisma.notification.findUnique({ where: { id } });
    if (!notification) {
      return reply.status(404).send({
        success: false,
        error: 'NOTIFICATION_NOT_FOUND',
        message: 'Notification not found',
      });
    }

    // Check access
    if (request.user?.role !== 'SUPER_ADMIN' && request.user?.role !== 'ADMIN' && notification.userId !== request.user!.id) {
      return reply.status(403).send({
        success: false,
        error: 'FORBIDDEN',
        message: 'Access denied',
      });
    }

    await prisma.notification.delete({ where: { id } });

    return reply.send({
      success: true,
      message: 'Notification deleted successfully',
    });
  });

  // Notification preferences
  app.get('/preferences', {
    preHandler: [async (request: AuthenticatedRequest, reply) => {}],
  }, async (request: AuthenticatedRequest, reply) => {
    const user = await prisma.user.findUnique({
      where: { id: request.user!.id },
      select: { preferences: true },
    });

    const defaultPreferences = {
      email: true,
      sms: true,
      push: true,
      inApp: true,
      whatsapp: false,
      appointmentReminders: true,
      appointmentConfirmations: true,
      labResults: true,
      imagingResults: true,
      billingAlerts: true,
      medicationReminders: true,
      vaccinationReminders: true,
      systemAlerts: true,
    };

    return reply.send({
      success: true,
      data: { preferences: { ...defaultPreferences, ...(user?.preferences as object || {}) } },
    });
  });

  app.patch('/preferences', {
    schema: {
      body: z.record(z.boolean()),
    },
    preHandler: [async (request: AuthenticatedRequest, reply) => {}],
  }, async (request: AuthenticatedRequest, reply) => {
    const preferences = request.body;

    const updated = await prisma.user.update({
      where: { id: request.user!.id },
      data: { preferences: { ...(await prisma.user.findUnique({ where: { id: request.user!.id }, select: { preferences: true } })).preferences, ...preferences } },
      select: { preferences: true },
    });

    return reply.send({
      success: true,
      message: 'Notification preferences updated',
      data: { preferences: updated.preferences },
    });
  });

  app.get('/templates', {
    preHandler: [requirePermission('notifications:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const templates = [
      { type: 'APPOINTMENT_REMINDER', channel: 'EMAIL', subject: 'Appointment Reminder', template: 'Dear {{patientName}}, this is a reminder for your appointment with Dr. {{doctorName}} on {{date}} at {{time}}.' },
      { type: 'APPOINTMENT_CONFIRMATION', channel: 'EMAIL', subject: 'Appointment Confirmed', template: 'Dear {{patientName}}, your appointment with Dr. {{doctorName}} has been confirmed for {{date}} at {{time}}.' },
      { type: 'APPOINTMENT_CANCELLATION', channel: 'EMAIL', subject: 'Appointment Cancelled', template: 'Dear {{patientName}}, your appointment with Dr. {{doctorName}} scheduled for {{date}} has been cancelled. Reason: {{reason}}.' },
      { type: 'PRESCRIPTION_READY', channel: 'SMS', template: 'Your prescription {{prescriptionId}} is ready for pickup at the pharmacy.' },
      { type: 'LAB_RESULTS_READY', channel: 'EMAIL', subject: 'Lab Results Available', template: 'Dear {{patientName}}, your lab results for {{testName}} are now available. Please log in to view them.' },
      { type: 'IMAGING_RESULTS_READY', channel: 'EMAIL', subject: 'Imaging Results Available', template: 'Dear {{patientName}}, your imaging results for {{modality}} are now available.' },
      { type: 'BILL_GENERATED', channel: 'EMAIL', subject: 'New Bill Generated', template: 'Dear {{patientName}}, a new bill {{billId}} for {{amount}} has been generated. Due date: {{dueDate}}.' },
      { type: 'PAYMENT_RECEIVED', channel: 'SMS', template: 'Payment of {{amount}} received for bill {{billId}}. Thank you!' },
      { type: 'PAYMENT_OVERDUE', channel: 'EMAIL', subject: 'Payment Overdue', template: 'Dear {{patientName}}, your payment of {{amount}} for bill {{billId}} is overdue. Please make payment at your earliest convenience.' },
      { type: 'ADMISSION_CONFIRMATION', channel: 'EMAIL', subject: 'Admission Confirmed', template: 'Dear {{patientName}}, you have been admitted to {{wardName}}, Bed {{bedNumber}} under Dr. {{doctorName}}.' },
      { type: 'DISCHARGE_SUMMARY', channel: 'EMAIL', subject: 'Discharge Summary', template: 'Dear {{patientName}}, you have been discharged from {{wardName}}. Please follow the discharge instructions.' },
      { type: 'MEDICATION_REMINDER', channel: 'PUSH', template: 'Time to take your medication: {{medicationName}} {{dosage}}.' },
      { type: 'VACCINATION_REMINDER', channel: 'EMAIL', subject: 'Vaccination Due', template: 'Dear {{patientName}}, your vaccination {{vaccineName}} is due on {{dueDate}}.' },
    ];

    return reply.send({
      success: true,
      data: { templates },
    });
  });
}