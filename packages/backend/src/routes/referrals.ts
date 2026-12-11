import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../database/prisma';
import { UserRole } from '@prisma/client';
import { requirePermission, requireRole, AuthenticatedRequest } from '../middleware/auth';
import { logger } from '../utils/logger';

const createReferralSchema = z.object({
  body: z.object({
    patientId: z.string().uuid(),
    fromDoctorId: z.string().uuid().optional(),
    toDoctorId: z.string().uuid(),
    reason: z.string().min(1),
    urgency: z.enum(['ROUTINE', 'URGENT', 'EMERGENCY']).default('ROUTINE'),
    notes: z.string().optional(),
    validUntil: z.string().datetime().optional(),
  }),
});

const updateReferralSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    toDoctorId: z.string().uuid().optional(),
    reason: z.string().optional(),
    urgency: z.enum(['ROUTINE', 'URGENT', 'EMERGENCY']).optional(),
    status: z.enum(['PENDING', 'ACCEPTED', 'REJECTED', 'COMPLETED', 'CANCELLED', 'EXPIRED']).optional(),
    notes: z.string().optional(),
    responseNotes: z.string().optional(),
    validUntil: z.string().datetime().optional(),
  }),
});

const referralQuerySchema = z.object({
  query: z.object({
    page: z.coerce.number().min(1).default(1),
    limit: z.coerce.number().min(1).max(100).default(20),
    patientId: z.string().uuid().optional(),
    fromDoctorId: z.string().uuid().optional(),
    toDoctorId: z.string().uuid().optional(),
    status: z.enum(['PENDING', 'ACCEPTED', 'REJECTED', 'COMPLETED', 'CANCELLED', 'EXPIRED']).optional(),
    urgency: z.enum(['ROUTINE', 'URGENT', 'EMERGENCY']).optional(),
    startDate: z.string().datetime().optional(),
    endDate: z.string().datetime().optional(),
    sortBy: z.enum(['createdAt', 'updatedAt']).default('createdAt'),
    sortOrder: z.enum(['asc', 'desc']).default('desc'),
  }),
});

const referralParamsSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
});

export async function referralRoutes(app: FastifyInstance): Promise<void> {
  app.get('/', {
    schema: referralQuerySchema,
    preHandler: [requirePermission('referrals:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { page, limit, patientId, fromDoctorId, toDoctorId, status, urgency, startDate, endDate, sortBy, sortOrder } = request.query as any;

    const where: any = {};
    if (patientId) where.patientId = patientId;
    if (fromDoctorId) where.fromDoctorId = fromDoctorId;
    if (toDoctorId) where.toDoctorId = toDoctorId;
    if (status) where.status = status;
    if (urgency) where.urgency = urgency;
    if (startDate || endDate) {
      where.createdAt = {};
      if (startDate) where.createdAt.gte = new Date(startDate);
      if (endDate) where.createdAt.lte = new Date(endDate);
    }

    if (request.user?.role === UserRole.PATIENT) {
      const patient = await prisma.patient.findUnique({ where: { userId: request.user.id } });
      if (patient) where.patientId = patient.id;
    }
    if (request.user?.role === UserRole.DOCTOR) {
      const doctor = await prisma.doctor.findUnique({ where: { userId: request.user.id } });
      if (doctor) {
        where.OR = [{ fromDoctorId: doctor.id }, { toDoctorId: doctor.id }];
      }
    }

    const [referrals, total] = await Promise.all([
      prisma.referral.findMany({
        where,
        include: {
          patient: { include: { user: { select: { id: true, firstName: true, lastName: true } } } },
          fromDoctor: { include: { user: { select: { firstName: true, lastName: true } } } },
          toDoctor: { include: { user: { select: { firstName: true, lastName: true } } } },
        },
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { [sortBy]: sortOrder },
      }),
      prisma.referral.count({ where }),
    ]);

    return reply.send({
      success: true,
      data: {
        referrals,
        pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
      },
    });
  });

  app.get('/patient/:patientId', {
    schema: z.object({
      params: z.object({ patientId: z.string().uuid() }),
      query: z.object({
        page: z.coerce.number().min(1).default(1),
        limit: z.coerce.number().min(1).max(100).default(20),
        status: z.string().optional(),
      }),
    }),
    preHandler: [requirePermission('referrals:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { patientId } = request.params as { patientId: string };
    const { page, limit, status } = request.query as any;

    const where: any = { patientId };
    if (status) where.status = status;

    const [referrals, total] = await Promise.all([
      prisma.referral.findMany({
        where,
        include: {
          fromDoctor: { include: { user: { select: { firstName: true, lastName: true } } } },
          toDoctor: { include: { user: { select: { firstName: true, lastName: true } } } },
        },
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),
      prisma.referral.count({ where }),
    ]);

    return reply.send({
      success: true,
      data: { referrals, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } },
    });
  });

  app.get('/:id', {
    schema: referralParamsSchema,
    preHandler: [requirePermission('referrals:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id } = request.params as { id: string };

    const referral = await prisma.referral.findUnique({
      where: { id },
      include: {
        patient: { include: { user: true } },
        fromDoctor: { include: { user: { select: { firstName: true, lastName: true } } } },
        toDoctor: { include: { user: { select: { firstName: true, lastName: true } } } },
      },
    });

    if (!referral) {
      return reply.status(404).send({
        success: false,
        error: 'REFERRAL_NOT_FOUND',
        message: 'Referral not found',
      });
    }

    return reply.send({
      success: true,
      data: { referral },
    });
  });

  app.post('/', {
    schema: createReferralSchema,
    preHandler: [requirePermission('referrals:write')],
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

    let fromDoctorId = data.fromDoctorId;
    if (!fromDoctorId && request.user?.role === UserRole.DOCTOR) {
      const doctor = await prisma.doctor.findUnique({ where: { userId: request.user.id } });
      if (doctor) fromDoctorId = doctor.id;
    }

    const toDoctor = await prisma.doctor.findUnique({ where: { id: data.toDoctorId } });
    if (!toDoctor) {
      return reply.status(404).send({
        success: false,
        error: 'TO_DOCTOR_NOT_FOUND',
        message: 'Referring doctor not found',
      });
    }

    const referral = await prisma.referral.create({
      data: {
        patientId: data.patientId,
        fromDoctorId,
        toDoctorId: data.toDoctorId,
        reason: data.reason,
        urgency: data.urgency,
        notes: data.notes,
        validUntil: data.validUntil ? new Date(data.validUntil) : null,
        status: 'PENDING',
      },
      include: {
        patient: { include: { user: { select: { firstName: true, lastName: true } } } },
        fromDoctor: { include: { user: { select: { firstName: true, lastName: true } } } },
        toDoctor: { include: { user: { select: { firstName: true, lastName: true } } } },
      },
    });

    await prisma.auditLog.create({
      data: {
        userId: request.user!.id,
        action: 'CREATE',
        resource: 'referral',
        resourceId: referral.id,
        newValues: { patientId: data.patientId, toDoctorId: data.toDoctorId, urgency: data.urgency },
        ipAddress: request.ip,
        userAgent: request.headers['user-agent'],
      },
    });

    // TODO: Send notification to receiving doctor

    return reply.status(201).send({
      success: true,
      message: 'Referral created successfully',
      data: { referral },
    });
  });

  app.patch('/:id', {
    schema: updateReferralSchema,
    preHandler: [requirePermission('referrals:write')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id } = request.params as { id: string };
    const data = request.body;

    const referral = await prisma.referral.findUnique({ where: { id } });
    if (!referral) {
      return reply.status(404).send({
        success: false,
        error: 'REFERRAL_NOT_FOUND',
        message: 'Referral not found',
      });
    }

    if (referral.status === 'COMPLETED' || referral.status === 'CANCELLED' || referral.status === 'REJECTED') {
      return reply.status(400).send({
        success: false,
        error: 'INVALID_STATUS',
        message: 'Cannot modify completed/cancelled/rejected referral',
      });
    }

    const updateData: any = { ...data };
    if (data.validUntil) updateData.validUntil = new Date(data.validUntil);

    const updatedReferral = await prisma.referral.update({
      where: { id },
      data: updateData,
      include: {
        patient: { include: { user: { select: { firstName: true, lastName: true } } } },
        fromDoctor: { include: { user: { select: { firstName: true, lastName: true } } } },
        toDoctor: { include: { user: { select: { firstName: true, lastName: true } } } },
      },
    });

    await prisma.auditLog.create({
      data: {
        userId: request.user!.id,
        action: 'UPDATE',
        resource: 'referral',
        resourceId: id,
        oldValues: { status: referral.status, urgency: referral.urgency },
        newValues: data,
        ipAddress: request.ip,
        userAgent: request.headers['user-agent'],
      },
    });

    return reply.send({
      success: true,
      message: 'Referral updated successfully',
      data: { referral: updatedReferral },
    });
  });

  app.post('/:id/accept', {
    schema: z.object({
      params: z.object({ id: z.string().uuid() }),
      body: z.object({ responseNotes: z.string().optional() }),
    }),
    preHandler: [requirePermission('referrals:write')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id } = request.params as { id: string };
    const { responseNotes } = request.body;

    const referral = await prisma.referral.findUnique({ where: { id } });
    if (!referral) {
      return reply.status(404).send({
        success: false,
        error: 'REFERRAL_NOT_FOUND',
        message: 'Referral not found',
      });
    }

    if (referral.status !== 'PENDING') {
      return reply.status(400).send({
        success: false,
        error: 'INVALID_STATUS',
        message: 'Referral is not pending',
      });
    }

    const updated = await prisma.referral.update({
      where: { id },
      data: { status: 'ACCEPTED', responseNotes },
    });

    return reply.send({
      success: true,
      message: 'Referral accepted',
      data: { referral: updated },
    });
  });

  app.post('/:id/reject', {
    schema: z.object({
      params: z.object({ id: z.string().uuid() }),
      body: z.object({ responseNotes: z.string().min(1) }),
    }),
    preHandler: [requirePermission('referrals:write')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id } = request.params as { id: string };
    const { responseNotes } = request.body;

    const referral = await prisma.referral.findUnique({ where: { id } });
    if (!referral) {
      return reply.status(404).send({
        success: false,
        error: 'REFERRAL_NOT_FOUND',
        message: 'Referral not found',
      });
    }

    if (referral.status !== 'PENDING') {
      return reply.status(400).send({
        success: false,
        error: 'INVALID_STATUS',
        message: 'Referral is not pending',
      });
    }

    const updated = await prisma.referral.update({
      where: { id },
      data: { status: 'REJECTED', responseNotes },
    });

    return reply.send({
      success: true,
      message: 'Referral rejected',
      data: { referral: updated },
    });
  });

  app.post('/:id/complete', {
    schema: z.object({
      params: z.object({ id: z.string().uuid() }),
      body: z.object({ responseNotes: z.string().optional() }),
    }),
    preHandler: [requirePermission('referrals:write')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id } = request.params as { id: string };
    const { responseNotes } = request.body;

    const referral = await prisma.referral.findUnique({ where: { id } });
    if (!referral) {
      return reply.status(404).send({
        success: false,
        error: 'REFERRAL_NOT_FOUND',
        message: 'Referral not found',
      });
    }

    if (referral.status !== 'ACCEPTED') {
      return reply.status(400).send({
        success: false,
        error: 'INVALID_STATUS',
        message: 'Referral must be accepted first',
      });
    }

    const updated = await prisma.referral.update({
      where: { id },
      data: { status: 'COMPLETED', responseNotes },
    });

    return reply.send({
      success: true,
      message: 'Referral completed',
      data: { referral: updated },
    });
  });

  app.get('/stats/overview', {
    preHandler: [requirePermission('referrals:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const [totalReferrals, pending, accepted, rejected, completed, byUrgency] = await Promise.all([
      prisma.referral.count(),
      prisma.referral.count({ where: { status: 'PENDING' } }),
      prisma.referral.count({ where: { status: 'ACCEPTED' } }),
      prisma.referral.count({ where: { status: 'REJECTED' } }),
      prisma.referral.count({ where: { status: 'COMPLETED' } }),
      prisma.referral.groupBy({ by: ['urgency'], _count: true }),
    ]);

    return reply.send({
      success: true,
      data: {
        totalReferrals,
        pending,
        accepted,
        rejected,
        completed,
        byUrgency: byUrgency.reduce((acc, u) => ({ ...acc, [u.urgency]: u._count }), {}),
      },
    });
  });
}