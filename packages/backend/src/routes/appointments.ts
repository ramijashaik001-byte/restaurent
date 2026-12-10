import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../database/prisma';
import { AppointmentStatus, AppointmentType, UserRole } from '@prisma/client';
import { requirePermission, requireRole, AuthenticatedRequest } from '../middleware/auth';
import { logger } from '../utils/logger';

const createAppointmentSchema = z.object({
  body: z.object({
    patientId: z.string().uuid(),
    doctorId: z.string().uuid(),
    receptionistId: z.string().uuid().optional(),
    type: z.nativeEnum(AppointmentType).default(AppointmentType.CONSULTATION),
    scheduledAt: z.string().datetime(),
    duration: z.coerce.number().min(5).max(480).default(30),
    chiefComplaint: z.string().optional(),
    notes: z.string().optional(),
  }),
});

const updateAppointmentSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    doctorId: z.string().uuid().optional(),
    receptionistId: z.string().uuid().optional(),
    type: z.nativeEnum(AppointmentType).optional(),
    scheduledAt: z.string().datetime().optional(),
    duration: z.coerce.number().min(5).max(480).optional(),
    chiefComplaint: z.string().optional(),
    notes: z.string().optional(),
  }),
});

const cancelAppointmentSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({ reason: z.string().min(1) }),
});

const checkInSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
});

const completeSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
});

const appointmentQuerySchema = z.object({
  query: z.object({
    page: z.coerce.number().min(1).default(1),
    limit: z.coerce.number().min(1).max(100).default(20),
    patientId: z.string().uuid().optional(),
    doctorId: z.string().uuid().optional(),
    status: z.nativeEnum(AppointmentStatus).optional(),
    type: z.nativeEnum(AppointmentType).optional(),
    startDate: z.string().datetime().optional(),
    endDate: z.string().datetime().optional(),
    sortBy: z.enum(['scheduledAt', 'createdAt', 'updatedAt']).default('scheduledAt'),
    sortOrder: z.enum(['asc', 'desc']).default('asc'),
  }),
});

const appointmentParamsSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
});

const doctorScheduleQuerySchema = z.object({
  params: z.object({ doctorId: z.string().uuid() }),
  query: z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }),
});

export async function appointmentRoutes(app: FastifyInstance): Promise<void> {
  app.get('/', {
    schema: appointmentQuerySchema,
    preHandler: [requirePermission('appointments:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { page, limit, patientId, doctorId, status, type, startDate, endDate, sortBy, sortOrder } = request.query as any;

    const where: any = {};

    if (patientId) where.patientId = patientId;
    if (doctorId) where.doctorId = doctorId;
    if (status) where.status = status;
    if (type) where.type = type;

    if (startDate || endDate) {
      where.scheduledAt = {};
      if (startDate) where.scheduledAt.gte = new Date(startDate);
      if (endDate) where.scheduledAt.lte = new Date(endDate);
    }

    // Patient role filtering
    if (request.user?.role === UserRole.PATIENT) {
      const patient = await prisma.patient.findUnique({ where: { userId: request.user.id } });
      if (patient) where.patientId = patient.id;
    }

    const [appointments, total] = await Promise.all([
      prisma.appointment.findMany({
        where,
        include: {
          patient: {
            include: { user: { select: { id: true, firstName: true, lastName: true, phone: true, email: true } } },
          },
          doctor: {
            include: { user: { select: { id: true, firstName: true, lastName: true, avatarUrl: true } } },
          },
          receptionist: {
            include: { user: { select: { firstName: true, lastName: true } } },
          },
          _count: { select: { prescriptions: true, labOrders: true, imagingOrders: true, vitalSigns: true } },
        },
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { [sortBy]: sortOrder },
      }),
      prisma.appointment.count({ where }),
    ]);

    return reply.send({
      success: true,
      data: {
        appointments,
        pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
      },
    });
  });

  app.get('/today', {
    schema: {
      query: z.object({
        doctorId: z.string().uuid().optional(),
        status: z.nativeEnum(AppointmentStatus).optional(),
      }),
    },
    preHandler: [requirePermission('appointments:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { doctorId, status } = request.query as any;
    const today = new Date();
    const startOfDay = new Date(today.setHours(0, 0, 0, 0));
    const endOfDay = new Date(today.setHours(23, 59, 59, 999));

    const where: any = {
      scheduledAt: { gte: startOfDay, lte: endOfDay },
    };

    if (doctorId) where.doctorId = doctorId;
    if (status) where.status = status;

    if (request.user?.role === UserRole.DOCTOR) {
      const doctor = await prisma.doctor.findUnique({ where: { userId: request.user.id } });
      if (doctor) where.doctorId = doctor.id;
    }

    const appointments = await prisma.appointment.findMany({
      where,
      include: {
        patient: {
          include: { user: { select: { id: true, firstName: true, lastName: true, phone: true, dateOfBirth: true, gender: true } } },
        },
        doctor: {
          include: { user: { select: { firstName: true, lastName: true } } },
        },
        vitalSigns: { orderBy: { recordedAt: 'desc' }, take: 1 },
      },
      orderBy: { scheduledAt: 'asc' },
    });

    return reply.send({
      success: true,
      data: { appointments },
    });
  });

  app.get('/upcoming', {
    schema: {
      query: z.object({
        days: z.coerce.number().min(1).max(90).default(7),
        doctorId: z.string().uuid().optional(),
      }),
    },
    preHandler: [requirePermission('appointments:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { days, doctorId } = request.query as any;
    const now = new Date();
    const future = new Date(now.getTime() + days * 24 * 60 * 60 * 1000);

    const where: any = {
      scheduledAt: { gte: now, lte: future },
      status: { in: ['SCHEDULED', 'CONFIRMED'] },
    };

    if (doctorId) where.doctorId = doctorId;
    if (request.user?.role === UserRole.DOCTOR) {
      const doctor = await prisma.doctor.findUnique({ where: { userId: request.user.id } });
      if (doctor) where.doctorId = doctor.id;
    }
    if (request.user?.role === UserRole.PATIENT) {
      const patient = await prisma.patient.findUnique({ where: { userId: request.user.id } });
      if (patient) where.patientId = patient.id;
    }

    const appointments = await prisma.appointment.findMany({
      where,
      include: {
        patient: { include: { user: { select: { firstName: true, lastName: true, phone: true } } } },
        doctor: { include: { user: { select: { firstName: true, lastName: true } } } },
      },
      orderBy: { scheduledAt: 'asc' },
      take: 50,
    });

    return reply.send({
      success: true,
      data: { appointments },
    });
  });

  app.get('/:id', {
    schema: appointmentParamsSchema,
    preHandler: [requirePermission('appointments:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id } = request.params as { id: string };

    const appointment = await prisma.appointment.findUnique({
      where: { id },
      include: {
        patient: { include: { user: true, allergies: true, currentMedications: true } },
        doctor: { include: { user: true } },
        receptionist: { include: { user: { select: { firstName: true, lastName: true } } } },
        prescriptions: { include: { medications: { include: { medication: true } } } },
        labOrders: { include: { test: true, results: true } },
        imagingOrders: { include: { modality: true, results: true } },
        vitalSigns: { orderBy: { recordedAt: 'desc' } },
        patientNotes: { orderBy: { createdAt: 'desc' } },
        bills: { orderBy: { generatedAt: 'desc' } },
      },
    });

    if (!appointment) {
      return reply.status(404).send({
        success: false,
        error: 'APPOINTMENT_NOT_FOUND',
        message: 'Appointment not found',
      });
    }

    // Check access for patient role
    if (request.user?.role === UserRole.PATIENT) {
      const patient = await prisma.patient.findUnique({ where: { userId: request.user.id } });
      if (patient && appointment.patientId !== patient.id) {
        return reply.status(403).send({
          success: false,
          error: 'FORBIDDEN',
          message: 'Access denied',
        });
      }
    }

    return reply.send({
      success: true,
      data: { appointment },
    });
  });

  app.post('/', {
    schema: createAppointmentSchema,
    preHandler: [requirePermission('appointments:write')],
  }, async (request: AuthenticatedRequest, reply) => {
    const data = request.body;

    const patient = await prisma.patient.findUnique({ where: { id: data.patientId } });
    if (!patient) {
      return reply.status(404).send({
        success: false,
        error: 'PATIENT_NOT_FOUND',
        message: 'Patient not found',
      });
    }

    const doctor = await prisma.doctor.findUnique({ where: { id: data.doctorId } });
    if (!doctor) {
      return reply.status(404).send({
        success: false,
        error: 'DOCTOR_NOT_FOUND',
        message: 'Doctor not found',
      });
    }

    if (!doctor.isAvailable) {
      return reply.status(400).send({
        success: false,
        error: 'DOCTOR_UNAVAILABLE',
        message: 'Doctor is not available for appointments',
      });
    }

    const scheduledAt = new Date(data.scheduledAt);
    const dayOfWeek = scheduledAt.getDay();
    const timeStr = `${String(scheduledAt.getHours()).padStart(2, '0')}:${String(scheduledAt.getMinutes()).padStart(2, '0')}`;

    const schedule = await prisma.doctorSchedule.findFirst({
      where: {
        doctorId: data.doctorId,
        dayOfWeek,
        startTime: { lte: timeStr },
        endTime: { gte: timeStr },
        isActive: true,
      },
    });

    if (!schedule) {
      return reply.status(400).send({
        success: false,
        error: 'DOCTOR_NOT_AVAILABLE',
        message: 'Doctor is not available at the selected time',
      });
    }

    const existingAppointments = await prisma.appointment.count({
      where: {
        doctorId: data.doctorId,
        scheduledAt: { gte: new Date(scheduledAt.getTime() - data.duration * 60 * 1000), lt: new Date(scheduledAt.getTime() + data.duration * 60 * 1000) },
        status: { in: ['SCHEDULED', 'CONFIRMED', 'CHECKED_IN', 'IN_PROGRESS'] },
      },
    });

    if (existingAppointments >= schedule.maxPatients) {
      return reply.status(409).send({
        success: false,
        error: 'SLOT_FULL',
        message: 'No available slots at this time',
      });
    }

    const appointmentId = `APT-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;

    const appointment = await prisma.appointment.create({
      data: {
        appointmentId,
        patientId: data.patientId,
        doctorId: data.doctorId,
        receptionistId: data.receptionistId || (await prisma.receptionist.findFirst())?.id,
        type: data.type,
        status: AppointmentStatus.SCHEDULED,
        scheduledAt,
        duration: data.duration,
        chiefComplaint: data.chiefComplaint,
        notes: data.notes,
      },
      include: {
        patient: { include: { user: { select: { firstName: true, lastName: true, phone: true, email: true } } } },
        doctor: { include: { user: { select: { firstName: true, lastName: true } } } },
      },
    });

    await prisma.auditLog.create({
      data: {
        userId: request.user!.id,
        action: 'CREATE',
        resource: 'appointment',
        resourceId: appointment.id,
        newValues: { appointmentId, patientId: data.patientId, doctorId: data.doctorId, scheduledAt: data.scheduledAt },
        ipAddress: request.ip,
        userAgent: request.headers['user-agent'],
      },
    });

    // TODO: Send appointment confirmation notification

    logger.info({ appointmentId: appointment.id, createdBy: request.user?.id }, 'Appointment created');

    return reply.status(201).send({
      success: true,
      message: 'Appointment scheduled successfully',
      data: { appointment },
    });
  });

  app.patch('/:id', {
    schema: updateAppointmentSchema,
    preHandler: [requirePermission('appointments:write')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id } = request.params as { id: string };
    const data = request.body;

    const appointment = await prisma.appointment.findUnique({ where: { id } });
    if (!appointment) {
      return reply.status(404).send({
        success: false,
        error: 'APPOINTMENT_NOT_FOUND',
        message: 'Appointment not found',
      });
    }

    if (appointment.status === AppointmentStatus.COMPLETED || appointment.status === AppointmentStatus.CANCELLED) {
      return reply.status(400).send({
        success: false,
        error: 'INVALID_STATUS',
        message: 'Cannot modify completed or cancelled appointment',
      });
    }

    const updatedAppointment = await prisma.appointment.update({
      where: { id },
      data: {
        ...data,
        scheduledAt: data.scheduledAt ? new Date(data.scheduledAt) : undefined,
      },
      include: {
        patient: { include: { user: { select: { firstName: true, lastName: true, phone: true, email: true } } } },
        doctor: { include: { user: { select: { firstName: true, lastName: true } } } },
      },
    });

    await prisma.auditLog.create({
      data: {
        userId: request.user!.id,
        action: 'UPDATE',
        resource: 'appointment',
        resourceId: id,
        oldValues: { status: appointment.status, scheduledAt: appointment.scheduledAt },
        newValues: data,
        ipAddress: request.ip,
        userAgent: request.headers['user-agent'],
      },
    });

    return reply.send({
      success: true,
      message: 'Appointment updated successfully',
      data: { appointment: updatedAppointment },
    });
  });

  app.patch('/:id/cancel', {
    schema: cancelAppointmentSchema,
    preHandler: [requirePermission('appointments:write')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id } = request.params as { id: string };
    const { reason } = request.body;

    const appointment = await prisma.appointment.findUnique({ where: { id } });
    if (!appointment) {
      return reply.status(404).send({
        success: false,
        error: 'APPOINTMENT_NOT_FOUND',
        message: 'Appointment not found',
      });
    }

    if (appointment.status === AppointmentStatus.COMPLETED) {
      return reply.status(400).send({
        success: false,
        error: 'INVALID_STATUS',
        message: 'Cannot cancel completed appointment',
      });
    }

    if (appointment.status === AppointmentStatus.CANCELLED) {
      return reply.status(400).send({
        success: false,
        error: 'ALREADY_CANCELLED',
        message: 'Appointment is already cancelled',
      });
    }

    const updatedAppointment = await prisma.appointment.update({
      where: { id },
      data: {
        status: AppointmentStatus.CANCELLED,
        cancellationReason: reason,
        cancelledBy: request.user!.id,
        cancelledAt: new Date(),
      },
    });

    await prisma.auditLog.create({
      data: {
        userId: request.user!.id,
        action: 'UPDATE',
        resource: 'appointment',
        resourceId: id,
        oldValues: { status: appointment.status },
        newValues: { status: AppointmentStatus.CANCELLED, reason },
        ipAddress: request.ip,
        userAgent: request.headers['user-agent'],
      },
    });

    // TODO: Send cancellation notification

    return reply.send({
      success: true,
      message: 'Appointment cancelled successfully',
      data: { appointment: updatedAppointment },
    });
  });

  app.post('/:id/check-in', {
    schema: checkInSchema,
    preHandler: [requirePermission('appointments:write')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id } = request.params as { id: string };

    const appointment = await prisma.appointment.findUnique({ where: { id } });
    if (!appointment) {
      return reply.status(404).send({
        success: false,
        error: 'APPOINTMENT_NOT_FOUND',
        message: 'Appointment not found',
      });
    }

    if (appointment.status !== AppointmentStatus.SCHEDULED && appointment.status !== AppointmentStatus.CONFIRMED) {
      return reply.status(400).send({
        success: false,
        error: 'INVALID_STATUS',
        message: 'Appointment cannot be checked in',
      });
    }

    const updatedAppointment = await prisma.appointment.update({
      where: { id },
      data: { status: AppointmentStatus.CHECKED_IN, startedAt: new Date() },
    });

    await prisma.auditLog.create({
      data: {
        userId: request.user!.id,
        action: 'UPDATE',
        resource: 'appointment',
        resourceId: id,
        oldValues: { status: appointment.status },
        newValues: { status: AppointmentStatus.CHECKED_IN },
        ipAddress: request.ip,
        userAgent: request.headers['user-agent'],
      },
    });

    return reply.send({
      success: true,
      message: 'Patient checked in successfully',
      data: { appointment: updatedAppointment },
    });
  });

  app.post('/:id/complete', {
    schema: completeSchema,
    preHandler: [requirePermission('appointments:write')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id } = request.params as { id: string };

    const appointment = await prisma.appointment.findUnique({ where: { id } });
    if (!appointment) {
      return reply.status(404).send({
        success: false,
        error: 'APPOINTMENT_NOT_FOUND',
        message: 'Appointment not found',
      });
    }

    if (appointment.status === AppointmentStatus.COMPLETED) {
      return reply.status(400).send({
        success: false,
        error: 'ALREADY_COMPLETED',
        message: 'Appointment is already completed',
      });
    }

    if (appointment.status === AppointmentStatus.CANCELLED) {
      return reply.status(400).send({
        success: false,
        error: 'CANCELLED',
        message: 'Cannot complete cancelled appointment',
      });
    }

    const updatedAppointment = await prisma.appointment.update({
      where: { id },
      data: { status: AppointmentStatus.COMPLETED, endedAt: new Date() },
    });

    await prisma.auditLog.create({
      data: {
        userId: request.user!.id,
        action: 'UPDATE',
        resource: 'appointment',
        resourceId: id,
        oldValues: { status: appointment.status },
        newValues: { status: AppointmentStatus.COMPLETED },
        ipAddress: request.ip,
        userAgent: request.headers['user-agent'],
      },
    });

    return reply.send({
      success: true,
      message: 'Appointment marked as completed',
      data: { appointment: updatedAppointment },
    });
  });

  app.delete('/:id', {
    schema: appointmentParamsSchema,
    preHandler: [requireRole('SUPER_ADMIN', 'ADMIN')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id } = request.params as { id: string };

    const appointment = await prisma.appointment.findUnique({ where: { id } });
    if (!appointment) {
      return reply.status(404).send({
        success: false,
        error: 'APPOINTMENT_NOT_FOUND',
        message: 'Appointment not found',
      });
    }

    await prisma.appointment.delete({ where: { id } });

    await prisma.auditLog.create({
      data: {
        userId: request.user!.id,
        action: 'DELETE',
        resource: 'appointment',
        resourceId: id,
        oldValues: { appointmentId: appointment.appointmentId },
        ipAddress: request.ip,
        userAgent: request.headers['user-agent'],
      },
    });

    return reply.send({
      success: true,
      message: 'Appointment deleted successfully',
    });
  });

  app.get('/doctor/:doctorId/schedule', {
    schema: doctorScheduleQuerySchema,
    preHandler: [requirePermission('appointments:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { doctorId } = request.params as { doctorId: string };
    const { date } = request.query as { date: string };

    const targetDate = new Date(date);
    const dayOfWeek = targetDate.getDay();
    const timeStr = `${String(targetDate.getHours()).padStart(2, '0')}:${String(targetDate.getMinutes()).padStart(2, '0')}`;

    const schedules = await prisma.doctorSchedule.findMany({
      where: { doctorId, dayOfWeek, isActive: true },
      orderBy: { startTime: 'asc' },
    });

    const appointments = await prisma.appointment.findMany({
      where: {
        doctorId,
        scheduledAt: { gte: new Date(targetDate.setHours(0, 0, 0, 0)), lt: new Date(targetDate.setHours(23, 59, 59, 999)) },
        status: { in: ['SCHEDULED', 'CONFIRMED', 'CHECKED_IN', 'IN_PROGRESS'] },
      },
      select: { scheduledAt: true, duration: true, status: true, patient: { include: { user: { select: { firstName: true, lastName: true } } } } },
    });

    return reply.send({
      success: true,
      data: { schedules, appointments },
    });
  });

  app.get('/stats/overview', {
    preHandler: [requirePermission('appointments:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const today = new Date();
    const startOfDay = new Date(today.setHours(0, 0, 0, 0));
    const endOfDay = new Date(today.setHours(23, 59, 59, 999));
    const startOfWeek = new Date(today.setDate(today.getDate() - today.getDay()));
    const startOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);

    const [todayAppointments, weekAppointments, monthAppointments, byStatus, byType] = await Promise.all([
      prisma.appointment.count({ where: { scheduledAt: { gte: startOfDay, lte: endOfDay } } }),
      prisma.appointment.count({ where: { scheduledAt: { gte: startOfWeek } } }),
      prisma.appointment.count({ where: { scheduledAt: { gte: startOfMonth } } }),
      prisma.appointment.groupBy({ by: ['status'], _count: true }),
      prisma.appointment.groupBy({ by: ['type'], _count: true }),
    ]);

    return reply.send({
      success: true,
      data: {
        todayAppointments,
        weekAppointments,
        monthAppointments,
        byStatus: byStatus.reduce((acc, s) => ({ ...acc, [s.status]: s._count }), {}),
        byType: byType.reduce((acc, t) => ({ ...acc, [t.type]: t._count }), {}),
      },
    });
  });
}