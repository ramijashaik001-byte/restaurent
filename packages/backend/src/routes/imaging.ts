import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../database/prisma';
import { ImagingStatus, UserRole } from '@prisma/client';
import { requirePermission, requireRole, AuthenticatedRequest } from '../middleware/auth';
import { logger } from '../utils/logger';

const createImagingModalitySchema = z.object({
  body: z.object({
    name: z.string().min(1).max(100),
    code: z.string().min(1).max(20),
    description: z.string().optional(),
    price: z.coerce.number().min(0),
  }),
});

const updateImagingModalitySchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    name: z.string().min(1).max(100).optional(),
    code: z.string().min(1).max(20).optional(),
    description: z.string().optional(),
    price: z.coerce.number().min(0).optional(),
    isActive: z.boolean().optional(),
  }),
});

const createImagingOrderSchema = z.object({
  body: z.object({
    patientId: z.string().uuid(),
    doctorId: z.string().uuid().optional(),
    appointmentId: z.string().uuid().optional(),
    modalityId: z.string().uuid(),
    priority: z.enum(['STAT', 'URGENT', 'ROUTINE']).default('ROUTINE'),
    clinicalNotes: z.string().optional(),
    bodyPart: z.string().min(1),
    contrastRequired: z.boolean().default(false),
  }),
});

const updateImagingOrderSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    status: z.nativeEnum(ImagingStatus).optional(),
    priority: z.enum(['STAT', 'URGENT', 'ROUTINE']).optional(),
    clinicalNotes: z.string().optional(),
    scheduledAt: z.string().datetime().optional(),
    contrastRequired: z.boolean().optional(),
  }),
});

const createImagingResultSchema = z.object({
  params: z.object({ orderId: z.string().uuid() }),
  body: z.object({
    modalityId: z.string().uuid(),
    radiologistId: z.string().uuid().optional(),
    images: z.array(z.object({
      url: z.string().url(),
      type: z.string(),
      description: z.string().optional(),
    })).optional(),
    findings: z.string().optional(),
    impression: z.string().optional(),
    recommendations: z.string().optional(),
  }),
});

const imagingModalityQuerySchema = z.object({
  query: z.object({
    page: z.coerce.number().min(1).default(1),
    limit: z.coerce.number().min(1).max(100).default(20),
    search: z.string().optional(),
    isActive: z.coerce.boolean().optional(),
  }),
});

const imagingOrderQuerySchema = z.object({
  query: z.object({
    page: z.coerce.number().min(1).default(1),
    limit: z.coerce.number().min(1).max(100).default(20),
    patientId: z.string().uuid().optional(),
    doctorId: z.string().uuid().optional(),
    modalityId: z.string().uuid().optional(),
    status: z.nativeEnum(ImagingStatus).optional(),
    priority: z.enum(['STAT', 'URGENT', 'ROUTINE']).optional(),
    startDate: z.string().datetime().optional(),
    endDate: z.string().datetime().optional(),
    sortBy: z.enum(['orderedAt', 'scheduledAt', 'completedAt', 'createdAt']).default('orderedAt'),
    sortOrder: z.enum(['asc', 'desc']).default('desc'),
  }),
});

const imagingParamsSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
});

export async function imagingRoutes(app: FastifyInstance): Promise<void> {
  app.get('/modalities', {
    schema: imagingModalityQuerySchema,
    preHandler: [requirePermission('imaging:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { page, limit, search, isActive } = request.query as any;

    const where: any = {};
    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { code: { contains: search, mode: 'insensitive' } },
      ];
    }
    if (isActive !== undefined) where.isActive = isActive;

    const [modalities, total] = await Promise.all([
      prisma.imagingModality.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { name: 'asc' },
      }),
      prisma.imagingModality.count({ where }),
    ]);

    return reply.send({
      success: true,
      data: { modalities, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } },
    });
  });

  app.post('/modalities', {
    schema: createImagingModalitySchema,
    preHandler: [requirePermission('imaging:write')],
  }, async (request: AuthenticatedRequest, reply) => {
    const data = request.body;

    const existingModality = await prisma.imagingModality.findUnique({ where: { code: data.code } });
    if (existingModality) {
      return reply.status(409).send({
        success: false,
        error: 'MODALITY_CODE_EXISTS',
        message: 'Modality code already exists',
      });
    }

    const modalityId = `MOD-${data.code.toUpperCase()}`;

    const modality = await prisma.imagingModality.create({
      data: {
        modalityId,
        ...data,
      },
    });

    return reply.status(201).send({
      success: true,
      message: 'Imaging modality created successfully',
      data: { modality },
    });
  });

  app.patch('/modalities/:id', {
    schema: updateImagingModalitySchema,
    preHandler: [requirePermission('imaging:write')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id } = request.params as { id: string };
    const data = request.body;

    const modality = await prisma.imagingModality.findUnique({ where: { id } });
    if (!modality) {
      return reply.status(404).send({
        success: false,
        error: 'MODALITY_NOT_FOUND',
        message: 'Imaging modality not found',
      });
    }

    if (data.code && data.code !== modality.code) {
      const existing = await prisma.imagingModality.findUnique({ where: { code: data.code } });
      if (existing) {
        return reply.status(409).send({
          success: false,
          error: 'MODALITY_CODE_EXISTS',
          message: 'Modality code already exists',
        });
      }
    }

    const updatedModality = await prisma.imagingModality.update({
      where: { id },
      data,
    });

    return reply.send({
      success: true,
      message: 'Imaging modality updated successfully',
      data: { modality: updatedModality },
    });
  });

  app.get('/orders', {
    schema: imagingOrderQuerySchema,
    preHandler: [requirePermission('imaging:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { page, limit, patientId, doctorId, modalityId, status, priority, startDate, endDate, sortBy, sortOrder } = request.query as any;

    const where: any = {};
    if (patientId) where.patientId = patientId;
    if (doctorId) where.doctorId = doctorId;
    if (modalityId) where.modalityId = modalityId;
    if (status) where.status = status;
    if (priority) where.priority = priority;
    if (startDate || endDate) {
      where.orderedAt = {};
      if (startDate) where.orderedAt.gte = new Date(startDate);
      if (endDate) where.orderedAt.lte = new Date(endDate);
    }

    if (request.user?.role === UserRole.PATIENT) {
      const patient = await prisma.patient.findUnique({ where: { userId: request.user.id } });
      if (patient) where.patientId = patient.id;
    }
    if (request.user?.role === UserRole.DOCTOR) {
      const doctor = await prisma.doctor.findUnique({ where: { userId: request.user.id } });
      if (doctor) where.doctorId = doctor.id;
    }

    const [orders, total] = await Promise.all([
      prisma.imagingOrder.findMany({
        where,
        include: {
          patient: { include: { user: { select: { id: true, firstName: true, lastName: true, phone: true, dateOfBirth: true, gender: true } } } },
          doctor: { include: { user: { select: { firstName: true, lastName: true } } } },
          appointment: { select: { id: true, scheduledAt: true } },
          modality: true,
          results: { orderBy: { createdAt: 'desc' } },
        },
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { [sortBy]: sortOrder },
      }),
      prisma.imagingOrder.count({ where }),
    ]);

    return reply.send({
      success: true,
      data: { orders, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } },
    });
  });

  app.post('/orders', {
    schema: createImagingOrderSchema,
    preHandler: [requirePermission('imaging:write')],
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

    let doctorId = data.doctorId;
    if (!doctorId && request.user?.role === UserRole.DOCTOR) {
      const doctor = await prisma.doctor.findUnique({ where: { userId: request.user.id } });
      if (doctor) doctorId = doctor.id;
    }

    if (!doctorId) {
      return reply.status(400).send({
        success: false,
        error: 'DOCTOR_REQUIRED',
        message: 'Doctor ID is required',
      });
    }

    const doctor = await prisma.doctor.findUnique({ where: { id: doctorId } });
    if (!doctor) {
      return reply.status(404).send({
        success: false,
        error: 'DOCTOR_NOT_FOUND',
        message: 'Doctor not found',
      });
    }

    const modality = await prisma.imagingModality.findUnique({ where: { id: data.modalityId } });
    if (!modality) {
      return reply.status(404).send({
        success: false,
        error: 'MODALITY_NOT_FOUND',
        message: 'Imaging modality not found',
      });
    }

    const orderId = `IMG-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;

    const order = await prisma.imagingOrder.create({
      data: {
        orderId,
        patientId: data.patientId,
        doctorId,
        appointmentId: data.appointmentId,
        modalityId: data.modalityId,
        priority: data.priority,
        clinicalNotes: data.clinicalNotes,
        bodyPart: data.bodyPart,
        contrastRequired: data.contrastRequired,
      },
      include: {
        patient: { include: { user: { select: { firstName: true, lastName: true, phone: true, email: true } } } },
        doctor: { include: { user: { select: { firstName: true, lastName: true } } } },
        modality: true,
      },
    });

    await prisma.auditLog.create({
      data: {
        userId: request.user!.id,
        action: 'CREATE',
        resource: 'imaging_order',
        resourceId: order.id,
        newValues: { orderId, patientId: data.patientId, modalityId: data.modalityId, bodyPart: data.bodyPart },
        ipAddress: request.ip,
        userAgent: request.headers['user-agent'],
      },
    });

    return reply.status(201).send({
      success: true,
      message: 'Imaging order created successfully',
      data: { order },
    });
  });

  app.get('/orders/:id', {
    schema: imagingParamsSchema,
    preHandler: [requirePermission('imaging:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id } = request.params as { id: string };

    const order = await prisma.imagingOrder.findUnique({
      where: { id },
      include: {
        patient: { include: { user: true } },
        doctor: { include: { user: { select: { firstName: true, lastName: true } } } },
        appointment: true,
        modality: true,
        results: {
          include: { modality: true },
          orderBy: { createdAt: 'desc' },
        },
      },
    });

    if (!order) {
      return reply.status(404).send({
        success: false,
        error: 'ORDER_NOT_FOUND',
        message: 'Imaging order not found',
      });
    }

    return reply.send({
      success: true,
      data: { order },
    });
  });

  app.patch('/orders/:id', {
    schema: updateImagingOrderSchema,
    preHandler: [requirePermission('imaging:write')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id } = request.params as { id: string };
    const data = request.body;

    const order = await prisma.imagingOrder.findUnique({ where: { id } });
    if (!order) {
      return reply.status(404).send({
        success: false,
        error: 'ORDER_NOT_FOUND',
        message: 'Imaging order not found',
      });
    }

    const updateData: any = { ...data };
    if (data.scheduledAt) updateData.scheduledAt = new Date(data.scheduledAt);
    if (data.status === ImagingStatus.COMPLETED && !order.completedAt) {
      updateData.completedAt = new Date();
    }

    const updatedOrder = await prisma.imagingOrder.update({
      where: { id },
      data: updateData,
      include: { modality: true, results: true },
    });

    return reply.send({
      success: true,
      message: 'Imaging order updated successfully',
      data: { order: updatedOrder },
    });
  });

  app.post('/orders/:orderId/results', {
    schema: createImagingResultSchema,
    preHandler: [requirePermission('imaging:write')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { orderId } = request.params as { orderId: string };
    const data = request.body;

    const order = await prisma.imagingOrder.findUnique({ where: { id: orderId } });
    if (!order) {
      return reply.status(404).send({
        success: false,
        error: 'ORDER_NOT_FOUND',
        message: 'Imaging order not found',
      });
    }

    if (order.status === ImagingStatus.CANCELLED) {
      return reply.status(400).send({
        success: false,
        error: 'INVALID_ORDER_STATUS',
        message: 'Cannot add results to cancelled order',
      });
    }

    const result = await prisma.imagingResult.create({
      data: {
        orderId,
        modalityId: data.modalityId,
        radiologistId: data.radiologistId,
        images: data.images,
        findings: data.findings,
        impression: data.impression,
        recommendations: data.recommendations,
        reportStatus: data.findings ? 'REPORTED' : 'PENDING',
        reportedAt: data.findings ? new Date() : null,
      },
      include: { modality: true },
    });

    await prisma.imagingOrder.update({
      where: { id: orderId },
      data: { status: ImagingStatus.COMPLETED, completedAt: new Date() },
    });

    return reply.status(201).send({
      success: true,
      message: 'Imaging result added successfully',
      data: { result },
    });
  });

  app.get('/results', {
    schema: {
      query: z.object({
        page: z.coerce.number().min(1).default(1),
        limit: z.coerce.number().min(1).max(100).default(20),
        patientId: z.string().uuid().optional(),
        modalityId: z.string().uuid().optional(),
        reportStatus: z.string().optional(),
        startDate: z.string().datetime().optional(),
        endDate: z.string().datetime().optional(),
      }),
    },
    preHandler: [requirePermission('imaging:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { page, limit, patientId, modalityId, reportStatus, startDate, endDate } = request.query as any;

    const where: any = {};
    if (patientId) where.order = { patientId };
    if (modalityId) where.modalityId = modalityId;
    if (reportStatus) where.reportStatus = reportStatus;
    if (startDate || endDate) {
      where.createdAt = {};
      if (startDate) where.createdAt.gte = new Date(startDate);
      if (endDate) where.createdAt.lte = new Date(endDate);
    }

    const [results, total] = await Promise.all([
      prisma.imagingResult.findMany({
        where,
        include: {
          order: { include: { patient: { include: { user: { select: { firstName: true, lastName: true } } } } } },
          modality: true,
        },
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),
      prisma.imagingResult.count({ where }),
    ]);

    return reply.send({
      success: true,
      data: { results, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } },
    });
  });

  app.patch('/results/:id/report', {
    schema: z.object({
      params: z.object({ id: z.string().uuid() }),
      body: z.object({ findings: z.string().optional(), impression: z.string().optional(), recommendations: z.string().optional() }),
    }),
    preHandler: [requireRole('SUPER_ADMIN', 'ADMIN', 'DOCTOR')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id } = request.params as { id: string };
    const { findings, impression, recommendations } = request.body;

    const result = await prisma.imagingResult.findUnique({ where: { id } });
    if (!result) {
      return reply.status(404).send({
        success: false,
        error: 'RESULT_NOT_FOUND',
        message: 'Imaging result not found',
      });
    }

    const updated = await prisma.imagingResult.update({
      where: { id },
      data: {
        findings: findings ?? result.findings,
        impression: impression ?? result.impression,
        recommendations: recommendations ?? result.recommendations,
        reportStatus: 'REPORTED',
        reportedAt: new Date(),
      },
    });

    return reply.send({
      success: true,
      message: 'Imaging report updated',
      data: { result: updated },
    });
  });

  app.get('/stats/overview', {
    preHandler: [requirePermission('imaging:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const today = new Date();
    const startOfDay = new Date(today.setHours(0, 0, 0, 0));

    const [totalModalities, totalOrders, pendingOrders, completedToday, byStatus, byModality] = await Promise.all([
      prisma.imagingModality.count({ where: { isActive: true } }),
      prisma.imagingOrder.count(),
      prisma.imagingOrder.count({ where: { status: { in: [ImagingStatus.ORDERED, ImagingStatus.SCHEDULED, ImagingStatus.IN_PROGRESS] } } }),
      prisma.imagingOrder.count({ where: { status: ImagingStatus.COMPLETED, completedAt: { gte: startOfDay } } }),
      prisma.imagingOrder.groupBy({ by: ['status'], _count: true }),
      prisma.imagingOrder.groupBy({ by: ['modalityId'], _count: true }),
    ]);

    const modalities = await prisma.imagingModality.findMany({
      where: { id: { in: byModality.map((m) => m.modalityId) } },
      select: { id: true, name: true },
    });

    return reply.send({
      success: true,
      data: {
        totalModalities,
        totalOrders,
        pendingOrders,
        completedToday,
        byStatus: byStatus.reduce((acc, s) => ({ ...acc, [s.status]: s._count }), {}),
        byModality: byModality.reduce((acc, m) => {
          const modality = modalities.find((md) => md.id === m.modalityId);
          return { ...acc, [modality?.name || m.modalityId]: m._count };
        }, {}),
      },
    });
  });
}