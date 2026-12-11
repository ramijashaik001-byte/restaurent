import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../database/prisma';
import { UserRole, AppointmentType, AppointmentStatus } from '@prisma/client';
import { requirePermission, requireRole, AuthenticatedRequest } from '../middleware/auth';
import { logger } from '../utils/logger';

const createTelemedicineSessionSchema = z.object({
  body: z.object({
    appointmentId: z.string().uuid(),
    providerId: z.string().uuid(),
    patientId: z.string().uuid(),
    sessionType: z.enum(['VIDEO', 'AUDIO', 'CHAT']).default('VIDEO'),
    scheduledAt: z.string().datetime(),
    duration: z.coerce.number().min(5).max(120).default(30),
    meetingUrl: z.string().url().optional(),
    meetingId: z.string().optional(),
    meetingPassword: z.string().optional(),
    notes: z.string().optional(),
  }),
});

const updateTelemedicineSessionSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    status: z.enum(['SCHEDULED', 'WAITING', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'NO_SHOW', 'TECHNICAL_ISSUE']).optional(),
    meetingUrl: z.string().url().optional(),
    meetingId: z.string().optional(),
    meetingPassword: z.string().optional(),
    startedAt: z.string().datetime().optional(),
    endedAt: z.string().datetime().optional(),
    notes: z.string().optional(),
    technicalNotes: z.string().optional(),
    recordingUrl: z.string().url().optional(),
  }),
});

const telemedicineQuerySchema = z.object({
  query: z.object({
    page: z.coerce.number().min(1).default(1),
    limit: z.coerce.number().min(1).max(100).default(20),
    patientId: z.string().uuid().optional(),
    providerId: z.string().uuid().optional(),
    status: z.enum(['SCHEDULED', 'WAITING', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'NO_SHOW', 'TECHNICAL_ISSUE']).optional(),
    sessionType: z.enum(['VIDEO', 'AUDIO', 'CHAT']).optional(),
    startDate: z.string().datetime().optional(),
    endDate: z.string().datetime().optional(),
    sortBy: z.enum(['scheduledAt', 'createdAt', 'updatedAt']).default('scheduledAt'),
    sortOrder: z.enum(['asc', 'desc']).default('asc'),
  }),
});

const telemedicineParamsSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
});

const joinSessionSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    userId: z.string().uuid(),
    role: z.enum(['PATIENT', 'PROVIDER']),
  }),
});

export async function telemedicineRoutes(app: FastifyInstance): Promise<void> {
  app.get('/', {
    schema: telemedicineQuerySchema,
    preHandler: [requirePermission('telemedicine:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { page, limit, patientId, providerId, status, sessionType, startDate, endDate, sortBy, sortOrder } = request.query as any;

    const where: any = {};
    if (patientId) where.patientId = patientId;
    if (providerId) where.providerId = providerId;
    if (status) where.status = status;
    if (sessionType) where.sessionType = sessionType;
    if (startDate || endDate) {
      where.scheduledAt = {};
      if (startDate) where.scheduledAt.gte = new Date(startDate);
      if (endDate) where.scheduledAt.lte = new Date(endDate);
    }

    if (request.user?.role === UserRole.PATIENT) {
      const patient = await prisma.patient.findUnique({ where: { userId: request.user.id } });
      if (patient) where.patientId = patient.id;
    }
    if (request.user?.role === UserRole.DOCTOR) {
      const doctor = await prisma.doctor.findUnique({ where: { userId: request.user.id } });
      if (doctor) where.providerId = doctor.id;
    }

    const [sessions, total] = await Promise.all([
      prisma.telemedicineSession.findMany({
        where,
        include: {
          patient: { include: { user: { select: { id: true, firstName: true, lastName: true, phone: true, email: true } } } },
          provider: { include: { user: { select: { firstName: true, lastName: true } } } },
          appointment: { select: { id: true, appointmentId: true, type: true } },
        },
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { [sortBy]: sortOrder },
      }),
      prisma.telemedicineSession.count({ where }),
    ]);

    return reply.send({
      success: true,
      data: {
        sessions,
        pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
      },
    });
  });

  app.get('/today', {
    preHandler: [requirePermission('telemedicine:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const today = new Date();
    const startOfDay = new Date(today.setHours(0, 0, 0, 0));
    const endOfDay = new Date(today.setHours(23, 59, 59, 999));

    const where: any = {
      scheduledAt: { gte: startOfDay, lte: endOfDay },
      status: { in: ['SCHEDULED', 'WAITING', 'IN_PROGRESS'] },
    };

    if (request.user?.role === UserRole.DOCTOR) {
      const doctor = await prisma.doctor.findUnique({ where: { userId: request.user.id } });
      if (doctor) where.providerId = doctor.id;
    }
    if (request.user?.role === UserRole.PATIENT) {
      const patient = await prisma.patient.findUnique({ where: { userId: request.user.id } });
      if (patient) where.patientId = patient.id;
    }

    const sessions = await prisma.telemedicineSession.findMany({
      where,
      include: {
        patient: { include: { user: { select: { firstName: true, lastName: true, phone: true, email: true } } } },
        provider: { include: { user: { select: { firstName: true, lastName: true } } } },
      },
      orderBy: { scheduledAt: 'asc' },
    });

    return reply.send({
      success: true,
      data: { sessions },
    });
  });

  app.get('/upcoming', {
    schema: {
      query: z.object({
        days: z.coerce.number().min(1).max(90).default(7),
        providerId: z.string().uuid().optional(),
      }),
    },
    preHandler: [requirePermission('telemedicine:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { days, providerId } = request.query as any;
    const now = new Date();
    const future = new Date(now.getTime() + days * 24 * 60 * 60 * 1000);

    const where: any = {
      scheduledAt: { gte: now, lte: future },
      status: { in: ['SCHEDULED', 'WAITING'] },
    };

    if (providerId) where.providerId = providerId;
    if (request.user?.role === UserRole.DOCTOR) {
      const doctor = await prisma.doctor.findUnique({ where: { userId: request.user.id } });
      if (doctor) where.providerId = doctor.id;
    }
    if (request.user?.role === UserRole.PATIENT) {
      const patient = await prisma.patient.findUnique({ where: { userId: request.user.id } });
      if (patient) where.patientId = patient.id;
    }

    const sessions = await prisma.telemedicineSession.findMany({
      where,
      include: {
        patient: { include: { user: { select: { firstName: true, lastName: true, phone: true } } } },
        provider: { include: { user: { select: { firstName: true, lastName: true } } } },
      },
      orderBy: { scheduledAt: 'asc' },
      take: 50,
    });

    return reply.send({
      success: true,
      data: { sessions },
    });
  });

  app.get('/:id', {
    schema: telemedicineParamsSchema,
    preHandler: [requirePermission('telemedicine:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id } = request.params as { id: string };

    const session = await prisma.telemedicineSession.findUnique({
      where: { id },
      include: {
        patient: { include: { user: true } },
        provider: { include: { user: { select: { firstName: true, lastName: true, email: true } } } },
        appointment: { select: { id: true, appointmentId: true, type: true, chiefComplaint: true } },
      },
    });

    if (!session) {
      return reply.status(404).send({
        success: false,
        error: 'SESSION_NOT_FOUND',
        message: 'Telemedicine session not found',
      });
    }

    return reply.send({
      success: true,
      data: { session },
    });
  });

  app.post('/', {
    schema: createTelemedicineSessionSchema,
    preHandler: [requirePermission('telemedicine:write')],
  }, async (request: AuthenticatedRequest, reply) => {
    const data = request.body;

    const appointment = await prisma.appointment.findUnique({ where: { id: data.appointmentId } });
    if (!appointment) {
      return reply.status(404).send({
        success: false,
        error: 'APPOINTMENT_NOT_FOUND',
        message: 'Appointment not found',
      });
    }

    if (appointment.type !== AppointmentType.TELEMEDICINE) {
      return reply.status(400).send({
        success: false,
        error: 'INVALID_APPOINTMENT_TYPE',
        message: 'Appointment must be of type TELEMEDICINE',
      });
    }

    const patient = await prisma.patient.findUnique({ where: { id: data.patientId } });
    if (!patient) {
      return reply.status(404).send({
        success: false,
        error: 'PATIENT_NOT_FOUND',
        message: 'Patient not found',
      });
    }

    const provider = await prisma.doctor.findUnique({ where: { id: data.providerId } });
    if (!provider) {
      return reply.status(404).send({
        success: false,
        error: 'PROVIDER_NOT_FOUND',
        message: 'Provider not found',
      });
    }

    const session = await prisma.telemedicineSession.create({
      data: {
        appointmentId: data.appointmentId,
        patientId: data.patientId,
        providerId: data.providerId,
        sessionType: data.sessionType,
        scheduledAt: new Date(data.scheduledAt),
        duration: data.duration,
        meetingUrl: data.meetingUrl,
        meetingId: data.meetingId,
        meetingPassword: data.meetingPassword,
        notes: data.notes,
        status: 'SCHEDULED',
      },
      include: {
        patient: { include: { user: { select: { firstName: true, lastName: true, phone: true, email: true } } } },
        provider: { include: { user: { select: { firstName: true, lastName: true } } } },
      },
    });

    await prisma.auditLog.create({
      data: {
        userId: request.user!.id,
        action: 'CREATE',
        resource: 'telemedicine_session',
        resourceId: session.id,
        newValues: { appointmentId: data.appointmentId, patientId: data.patientId, providerId: data.providerId },
        ipAddress: request.ip,
        userAgent: request.headers['user-agent'],
      },
    });

    return reply.status(201).send({
      success: true,
      message: 'Telemedicine session scheduled successfully',
      data: { session },
    });
  });

  app.patch('/:id', {
    schema: updateTelemedicineSessionSchema,
    preHandler: [requirePermission('telemedicine:write')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id } = request.params as { id: string };
    const data = request.body;

    const session = await prisma.telemedicineSession.findUnique({ where: { id } });
    if (!session) {
      return reply.status(404).send({
        success: false,
        error: 'SESSION_NOT_FOUND',
        message: 'Telemedicine session not found',
      });
    }

    const updateData: any = { ...data };
    if (data.startedAt) updateData.startedAt = new Date(data.startedAt);
    if (data.endedAt) updateData.endedAt = new Date(data.endedAt);

    const updatedSession = await prisma.telemedicineSession.update({
      where: { id },
      data: updateData,
      include: {
        patient: { include: { user: { select: { firstName: true, lastName: true, phone: true, email: true } } } },
        provider: { include: { user: { select: { firstName: true, lastName: true } } } },
      },
    });

    await prisma.auditLog.create({
      data: {
        userId: request.user!.id,
        action: 'UPDATE',
        resource: 'telemedicine_session',
        resourceId: id,
        oldValues: { status: session.status, meetingUrl: session.meetingUrl },
        newValues: data,
        ipAddress: request.ip,
        userAgent: request.headers['user-agent'],
      },
    });

    return reply.send({
      success: true,
      message: 'Telemedicine session updated successfully',
      data: { session: updatedSession },
    });
  });

  app.post('/:id/start', {
    schema: z.object({
      params: z.object({ id: z.string().uuid() }),
      body: z.object({ meetingUrl: z.string().url().optional() }),
    }),
    preHandler: [requirePermission('telemedicine:write')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id } = request.params as { id: string };
    const { meetingUrl } = request.body;

    const session = await prisma.telemedicineSession.findUnique({ where: { id } });
    if (!session) {
      return reply.status(404).send({
        success: false,
        error: 'SESSION_NOT_FOUND',
        message: 'Telemedicine session not found',
      });
    }

    if (session.status !== 'SCHEDULED' && session.status !== 'WAITING') {
      return reply.status(400).send({
        success: false,
        error: 'INVALID_STATUS',
        message: 'Session cannot be started',
      });
    }

    const updatedSession = await prisma.telemedicineSession.update({
      where: { id },
      data: {
        status: 'IN_PROGRESS',
        startedAt: new Date(),
        meetingUrl: meetingUrl || session.meetingUrl,
      },
    });

    return reply.send({
      success: true,
      message: 'Telemedicine session started',
      data: { session: updatedSession },
    });
  });

  app.post('/:id/end', {
    schema: z.object({
      params: z.object({ id: z.string().uuid() }),
      body: z.object({ notes: z.string().optional(), recordingUrl: z.string().url().optional() }),
    }),
    preHandler: [requirePermission('telemedicine:write')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id } = request.params as { id: string };
    const { notes, recordingUrl } = request.body;

    const session = await prisma.telemedicineSession.findUnique({ where: { id } });
    if (!session) {
      return reply.status(404).send({
        success: false,
        error: 'SESSION_NOT_FOUND',
        message: 'Telemedicine session not found',
      });
    }

    if (session.status !== 'IN_PROGRESS') {
      return reply.status(400).send({
        success: false,
        error: 'INVALID_STATUS',
        message: 'Session is not in progress',
      });
    }

    const updatedSession = await prisma.telemedicineSession.update({
      where: { id },
      data: {
        status: 'COMPLETED',
        endedAt: new Date(),
        notes: notes || session.notes,
        recordingUrl,
      },
    });

    // Also update the appointment status
    await prisma.appointment.update({
      where: { id: session.appointmentId },
      data: { status: AppointmentStatus.COMPLETED, endedAt: new Date() },
    });

    return reply.send({
      success: true,
      message: 'Telemedicine session ended',
      data: { session: updatedSession },
    });
  });

  app.post('/:id/cancel', {
    schema: z.object({
      params: z.object({ id: z.string().uuid() }),
      body: z.object({ reason: z.string().min(1) }),
    }),
    preHandler: [requirePermission('telemedicine:write')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id } = request.params as { id: string };
    const { reason } = request.body;

    const session = await prisma.telemedicineSession.findUnique({ where: { id } });
    if (!session) {
      return reply.status(404).send({
        success: false,
        error: 'SESSION_NOT_FOUND',
        message: 'Telemedicine session not found',
      });
    }

    if (session.status === 'COMPLETED' || session.status === 'CANCELLED') {
      return reply.status(400).send({
        success: false,
        error: 'INVALID_STATUS',
        message: 'Session cannot be cancelled',
      });
    }

    const updatedSession = await prisma.telemedicineSession.update({
      where: { id },
      data: { status: 'CANCELLED', notes: reason },
    });

    // Also update the appointment status
    await prisma.appointment.update({
      where: { id: session.appointmentId },
      data: { status: AppointmentStatus.CANCELLED, cancellationReason: reason },
    });

    return reply.send({
      success: true,
      message: 'Telemedicine session cancelled',
      data: { session: updatedSession },
    });
  });

  app.get('/stats/overview', {
    preHandler: [requirePermission('telemedicine:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const today = new Date();
    const startOfDay = new Date(today.setHours(0, 0, 0, 0));
    const startOfWeek = new Date(today.setDate(today.getDate() - today.getDay()));
    const startOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);

    const [totalSessions, todaySessions, thisWeekSessions, thisMonthSessions, byStatus, byType] = await Promise.all([
      prisma.telemedicineSession.count(),
      prisma.telemedicineSession.count({ where: { scheduledAt: { gte: startOfDay, lt: new Date(startOfDay.getTime() + 24 * 60 * 60 * 1000) } } }),
      prisma.telemedicineSession.count({ where: { scheduledAt: { gte: startOfWeek } } }),
      prisma.telemedicineSession.count({ where: { scheduledAt: { gte: startOfMonth } } }),
      prisma.telemedicineSession.groupBy({ by: ['status'], _count: true }),
      prisma.telemedicineSession.groupBy({ by: ['sessionType'], _count: true }),
    ]);

    return reply.send({
      success: true,
      data: {
        totalSessions,
        todaySessions,
        thisWeekSessions,
        thisMonthSessions,
        byStatus: byStatus.reduce((acc, s) => ({ ...acc, [s.status]: s._count }), {}),
        byType: byType.reduce((acc, t) => ({ ...acc, [t.sessionType]: t._count }), {}),
      },
    });
  });
}