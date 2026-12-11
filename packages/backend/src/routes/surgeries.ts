import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../database/prisma';
import { UserRole } from '@prisma/client';
import { requirePermission, requireRole, AuthenticatedRequest } from '../middleware/auth';
import { logger } from '../utils/logger';

const createSurgerySchema = z.object({
  body: z.object({
    admissionId: z.string().uuid(),
    patientId: z.string().uuid(),
    primarySurgeonId: z.string().uuid(),
    assistantSurgeonId: z.string().uuid().optional(),
    anesthesiologistId: z.string().uuid().optional(),
    name: z.string().min(1).max(200),
    type: z.string().min(1),
    description: z.string().optional(),
    scheduledAt: z.string().datetime(),
    preoperativeDiagnosis: z.string().optional(),
    icd10Codes: z.array(z.string()).default([]),
  }),
});

const updateSurgerySchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    primarySurgeonId: z.string().uuid().optional(),
    assistantSurgeonId: z.string().uuid().optional(),
    anesthesiologistId: z.string().uuid().optional(),
    name: z.string().min(1).max(200).optional(),
    type: z.string().optional(),
    description: z.string().optional(),
    scheduledAt: z.string().datetime().optional(),
    status: z.enum(['SCHEDULED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'POSTPONED']).optional(),
    preoperativeDiagnosis: z.string().optional(),
    postoperativeDiagnosis: z.string().optional(),
    procedureNotes: z.string().optional(),
    complications: z.string().optional(),
    icd10Codes: z.array(z.string()).optional(),
  }),
});

const surgeryQuerySchema = z.object({
  query: z.object({
    page: z.coerce.number().min(1).default(1),
    limit: z.coerce.number().min(1).max(100).default(20),
    patientId: z.string().uuid().optional(),
    surgeonId: z.string().uuid().optional(),
    status: z.enum(['SCHEDULED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'POSTPONED']).optional(),
    startDate: z.string().datetime().optional(),
    endDate: z.string().datetime().optional(),
    sortBy: z.enum(['scheduledAt', 'createdAt', 'updatedAt']).default('scheduledAt'),
    sortOrder: z.enum(['asc', 'desc']).default('asc'),
  }),
});

const surgeryParamsSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
});

const startSurgerySchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({ startedAt: z.string().datetime().optional() }),
});

const completeSurgerySchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    endedAt: z.string().datetime().optional(),
    postoperativeDiagnosis: z.string().optional(),
    procedureNotes: z.string().optional(),
    complications: z.string().optional(),
    icd10Codes: z.array(z.string()).optional(),
  }),
});

export async function surgeryRoutes(app: FastifyInstance): Promise<void> {
  app.get('/', {
    schema: surgeryQuerySchema,
    preHandler: [requirePermission('surgeries:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { page, limit, patientId, surgeonId, status, startDate, endDate, sortBy, sortOrder } = request.query as any;

    const where: any = {};
    if (patientId) where.patientId = patientId;
    if (surgeonId) where.primarySurgeonId = surgeonId;
    if (status) where.status = status;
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
      if (doctor) where.primarySurgeonId = doctor.id;
    }

    const [surgeries, total] = await Promise.all([
      prisma.surgery.findMany({
        where,
        include: {
          patient: { include: { user: { select: { id: true, firstName: true, lastName: true, phone: true, dateOfBirth: true, gender: true } } } },
          primarySurgeon: { include: { user: { select: { firstName: true, lastName: true } } } },
          assistantSurgeon: { include: { user: { select: { firstName: true, lastName: true } } } },
          anesthesiologist: { include: { user: { select: { firstName: true, lastName: true } } } },
          admission: { select: { id: true, admissionId: true } },
        },
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { [sortBy]: sortOrder },
      }),
      prisma.surgery.count({ where }),
    ]);

    return reply.send({
      success: true,
      data: {
        surgeries,
        pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
      },
    });
  });

  app.get('/today', {
    preHandler: [requirePermission('surgeries:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const today = new Date();
    const startOfDay = new Date(today.setHours(0, 0, 0, 0));
    const endOfDay = new Date(today.setHours(23, 59, 59, 999));

    const where: any = {
      scheduledAt: { gte: startOfDay, lte: endOfDay },
      status: { in: ['SCHEDULED', 'IN_PROGRESS'] },
    };

    if (request.user?.role === UserRole.DOCTOR) {
      const doctor = await prisma.doctor.findUnique({ where: { userId: request.user.id } });
      if (doctor) where.primarySurgeonId = doctor.id;
    }

    const surgeries = await prisma.surgery.findMany({
      where,
      include: {
        patient: { include: { user: { select: { firstName: true, lastName: true, phone: true, dateOfBirth: true, gender: true } } } },
        primarySurgeon: { include: { user: { select: { firstName: true, lastName: true } } } },
      },
      orderBy: { scheduledAt: 'asc' },
    });

    return reply.send({
      success: true,
      data: { surgeries },
    });
  });

  app.get('/upcoming', {
    schema: {
      query: z.object({
        days: z.coerce.number().min(1).max(90).default(7),
        surgeonId: z.string().uuid().optional(),
      }),
    },
    preHandler: [requirePermission('surgeries:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { days, surgeonId } = request.query as any;
    const now = new Date();
    const future = new Date(now.getTime() + days * 24 * 60 * 60 * 1000);

    const where: any = {
      scheduledAt: { gte: now, lte: future },
      status: { in: ['SCHEDULED'] },
    };

    if (surgeonId) where.primarySurgeonId = surgeonId;
    if (request.user?.role === UserRole.DOCTOR) {
      const doctor = await prisma.doctor.findUnique({ where: { userId: request.user.id } });
      if (doctor) where.primarySurgeonId = doctor.id;
    }

    const surgeries = await prisma.surgery.findMany({
      where,
      include: {
        patient: { include: { user: { select: { firstName: true, lastName: true, phone: true } } } },
        primarySurgeon: { include: { user: { select: { firstName: true, lastName: true } } } },
      },
      orderBy: { scheduledAt: 'asc' },
      take: 50,
    });

    return reply.send({
      success: true,
      data: { surgeries },
    });
  });

  app.get('/:id', {
    schema: surgeryParamsSchema,
    preHandler: [requirePermission('surgeries:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id } = request.params as { id: string };

    const surgery = await prisma.surgery.findUnique({
      where: { id },
      include: {
        patient: { include: { user: true, allergies: { where: { isActive: true } } } },
        primarySurgeon: { include: { user: { select: { firstName: true, lastName: true, email: true } } } },
        assistantSurgeon: { include: { user: { select: { firstName: true, lastName: true } } } },
        anesthesiologist: { include: { user: { select: { firstName: true, lastName: true } } } },
        admission: { select: { id: true, admissionId: true, ward: true, bed: true } },
      },
    });

    if (!surgery) {
      return reply.status(404).send({
        success: false,
        error: 'SURGERY_NOT_FOUND',
        message: 'Surgery not found',
      });
    }

    return reply.send({
      success: true,
      data: { surgery },
    });
  });

  app.post('/', {
    schema: createSurgerySchema,
    preHandler: [requirePermission('surgeries:write')],
  }, async (request: AuthenticatedRequest, reply) => {
    const data = request.body;

    const admission = await prisma.admission.findUnique({ where: { id: data.admissionId } });
    if (!admission) {
      return reply.status(404).send({
        success: false,
        error: 'ADMISSION_NOT_FOUND',
        message: 'Admission not found',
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

    if (admission.patientId !== patient.id) {
      return reply.status(400).send({
        success: false,
        error: 'ADMISSION_PATIENT_MISMATCH',
        message: 'Admission does not belong to the specified patient',
      });
    }

    const surgeon = await prisma.doctor.findUnique({ where: { id: data.primarySurgeonId } });
    if (!surgeon) {
      return reply.status(404).send({
        success: false,
        error: 'SURGEON_NOT_FOUND',
        message: 'Primary surgeon not found',
      });
    }

    if (data.assistantSurgeonId) {
      const assistant = await prisma.doctor.findUnique({ where: { id: data.assistantSurgeonId } });
      if (!assistant) {
        return reply.status(404).send({
          success: false,
          error: 'ASSISTANT_SURGEON_NOT_FOUND',
          message: 'Assistant surgeon not found',
        });
      }
    }

    if (data.anesthesiologistId) {
      const anesthesiologist = await prisma.doctor.findUnique({ where: { id: data.anesthesiologistId } });
      if (!anesthesiologist) {
        return reply.status(404).send({
          success: false,
          error: 'ANESTHESIOLOGIST_NOT_FOUND',
          message: 'Anesthesiologist not found',
        });
      }
    }

    const surgeryId = `SUR-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;

    const surgery = await prisma.surgery.create({
      data: {
        surgeryId,
        admissionId: data.admissionId,
        patientId: data.patientId,
        primarySurgeonId: data.primarySurgeonId,
        assistantSurgeonId: data.assistantSurgeonId,
        anesthesiologistId: data.anesthesiologistId,
        name: data.name,
        type: data.type,
        description: data.description,
        scheduledAt: new Date(data.scheduledAt),
        preoperativeDiagnosis: data.preoperativeDiagnosis,
        icd10Codes: data.icd10Codes,
      },
      include: {
        patient: { include: { user: { select: { firstName: true, lastName: true, phone: true, email: true } } } },
        primarySurgeon: { include: { user: { select: { firstName: true, lastName: true } } } },
      },
    });

    await prisma.auditLog.create({
      data: {
        userId: request.user!.id,
        action: 'CREATE',
        resource: 'surgery',
        resourceId: surgery.id,
        newValues: { surgeryId, patientId: data.patientId, primarySurgeonId: data.primarySurgeonId, scheduledAt: data.scheduledAt },
        ipAddress: request.ip,
        userAgent: request.headers['user-agent'],
      },
    });

    return reply.status(201).send({
      success: true,
      message: 'Surgery scheduled successfully',
      data: { surgery },
    });
  });

  app.patch('/:id', {
    schema: updateSurgerySchema,
    preHandler: [requirePermission('surgeries:write')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id } = request.params as { id: string };
    const data = request.body;

    const surgery = await prisma.surgery.findUnique({ where: { id } });
    if (!surgery) {
      return reply.status(404).send({
        success: false,
        error: 'SURGERY_NOT_FOUND',
        message: 'Surgery not found',
      });
    }

    if (surgery.status === 'COMPLETED' || surgery.status === 'CANCELLED') {
      return reply.status(400).send({
        success: false,
        error: 'INVALID_STATUS',
        message: 'Cannot modify completed or cancelled surgery',
      });
    }

    const updatedSurgery = await prisma.surgery.update({
      where: { id },
      data: {
        ...data,
        scheduledAt: data.scheduledAt ? new Date(data.scheduledAt) : undefined,
      },
      include: {
        patient: { include: { user: { select: { firstName: true, lastName: true, phone: true, email: true } } } },
        primarySurgeon: { include: { user: { select: { firstName: true, lastName: true } } } },
      },
    });

    await prisma.auditLog.create({
      data: {
        userId: request.user!.id,
        action: 'UPDATE',
        resource: 'surgery',
        resourceId: id,
        oldValues: { status: surgery.status, scheduledAt: surgery.scheduledAt },
        newValues: data,
        ipAddress: request.ip,
        userAgent: request.headers['user-agent'],
      },
    });

    return reply.send({
      success: true,
      message: 'Surgery updated successfully',
      data: { surgery: updatedSurgery },
    });
  });

  app.post('/:id/start', {
    schema: startSurgerySchema,
    preHandler: [requirePermission('surgeries:write')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id } = request.params as { id: string };
    const { startedAt } = request.body;

    const surgery = await prisma.surgery.findUnique({ where: { id } });
    if (!surgery) {
      return reply.status(404).send({
        success: false,
        error: 'SURGERY_NOT_FOUND',
        message: 'Surgery not found',
      });
    }

    if (surgery.status !== 'SCHEDULED') {
      return reply.status(400).send({
        success: false,
        error: 'INVALID_STATUS',
        message: 'Surgery cannot be started',
      });
    }

    const updatedSurgery = await prisma.surgery.update({
      where: { id },
      data: {
        status: 'IN_PROGRESS',
        startedAt: startedAt ? new Date(startedAt) : new Date(),
      },
    });

    return reply.send({
      success: true,
      message: 'Surgery started',
      data: { surgery: updatedSurgery },
    });
  });

  app.post('/:id/complete', {
    schema: completeSurgerySchema,
    preHandler: [requirePermission('surgeries:write')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id } = request.params as { id: string };
    const { endedAt, postoperativeDiagnosis, procedureNotes, complications, icd10Codes } = request.body;

    const surgery = await prisma.surgery.findUnique({ where: { id } });
    if (!surgery) {
      return reply.status(404).send({
        success: false,
        error: 'SURGERY_NOT_FOUND',
        message: 'Surgery not found',
      });
    }

    if (surgery.status !== 'IN_PROGRESS') {
      return reply.status(400).send({
        success: false,
        error: 'INVALID_STATUS',
        message: 'Surgery is not in progress',
      });
    }

    const updatedSurgery = await prisma.surgery.update({
      where: { id },
      data: {
        status: 'COMPLETED',
        endedAt: endedAt ? new Date(endedAt) : new Date(),
        postoperativeDiagnosis,
        procedureNotes,
        complications,
        icd10Codes,
      },
    });

    return reply.send({
      success: true,
      message: 'Surgery completed',
      data: { surgery: updatedSurgery },
    });
  });

  app.patch('/:id/cancel', {
    schema: z.object({
      params: z.object({ id: z.string().uuid() }),
      body: z.object({ reason: z.string().min(1) }),
    }),
    preHandler: [requirePermission('surgeries:write')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id } = request.params as { id: string };
    const { reason } = request.body;

    const surgery = await prisma.surgery.findUnique({ where: { id } });
    if (!surgery) {
      return reply.status(404).send({
        success: false,
        error: 'SURGERY_NOT_FOUND',
        message: 'Surgery not found',
      });
    }

    if (surgery.status === 'COMPLETED') {
      return reply.status(400).send({
        success: false,
        error: 'INVALID_STATUS',
        message: 'Cannot cancel completed surgery',
      });
    }

    const updatedSurgery = await prisma.surgery.update({
      where: { id },
      data: { status: 'CANCELLED', procedureNotes: reason },
    });

    return reply.send({
      success: true,
      message: 'Surgery cancelled',
      data: { surgery: updatedSurgery },
    });
  });

  app.get('/stats/overview', {
    preHandler: [requirePermission('surgeries:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const today = new Date();
    const startOfDay = new Date(today.setHours(0, 0, 0, 0));
    const startOfWeek = new Date(today.setDate(today.getDate() - today.getDay()));
    const startOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);

    const [totalSurgeries, scheduledSurgeries, inProgressSurgeries, completedToday, completedThisWeek, completedThisMonth, byStatus, byType, bySurgeon] = await Promise.all([
      prisma.surgery.count(),
      prisma.surgery.count({ where: { status: 'SCHEDULED' } }),
      prisma.surgery.count({ where: { status: 'IN_PROGRESS' } }),
      prisma.surgery.count({ where: { status: 'COMPLETED', endedAt: { gte: startOfDay } } }),
      prisma.surgery.count({ where: { status: 'COMPLETED', endedAt: { gte: startOfWeek } } }),
      prisma.surgery.count({ where: { status: 'COMPLETED', endedAt: { gte: startOfMonth } } }),
      prisma.surgery.groupBy({ by: ['status'], _count: true }),
      prisma.surgery.groupBy({ by: ['type'], _count: true }),
      prisma.surgery.groupBy({ by: ['primarySurgeonId'], _count: true }),
    ]);

    const surgeonNames = await prisma.doctor.findMany({
      where: { id: { in: bySurgeon.map((s) => s.primarySurgeonId) } },
      select: { id: true, user: { select: { firstName: true, lastName: true } } },
    });

    return reply.send({
      success: true,
      data: {
        totalSurgeries,
        scheduledSurgeries,
        inProgressSurgeries,
        completedToday,
        completedThisWeek,
        completedThisMonth,
        byStatus: byStatus.reduce((acc, s) => ({ ...acc, [s.status]: s._count }), {}),
        byType: byType.reduce((acc, t) => ({ ...acc, [t.type]: t._count }), {}),
        bySurgeon: bySurgeon.reduce((acc, s) => {
          const surgeon = surgeonNames.find((sn) => sn.id === s.primarySurgeonId);
          return { ...acc, [`Dr. ${surgeon?.user?.firstName} ${surgeon?.user?.lastName}`]: s._count };
        }, {}),
      },
    });
  });
}