import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../database/prisma';
import { LabTestStatus, UserRole } from '@prisma/client';
import { requirePermission, requireRole, AuthenticatedRequest } from '../middleware/auth';
import { logger } from '../utils/logger';

const createLabTestSchema = z.object({
  body: z.object({
    name: z.string().min(1).max(200),
    code: z.string().min(1).max(20),
    category: z.string().min(1),
    subCategory: z.string().optional(),
    description: z.string().optional(),
    preparation: z.string().optional(),
    normalRange: z.string().optional(),
    unit: z.string().optional(),
    method: z.string().optional(),
    turnaroundTime: z.coerce.number().min(0).optional(),
    price: z.coerce.number().min(0),
  }),
});

const updateLabTestSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    name: z.string().min(1).max(200).optional(),
    code: z.string().min(1).max(20).optional(),
    category: z.string().optional(),
    subCategory: z.string().optional(),
    description: z.string().optional(),
    preparation: z.string().optional(),
    normalRange: z.string().optional(),
    unit: z.string().optional(),
    method: z.string().optional(),
    turnaroundTime: z.coerce.number().min(0).optional(),
    price: z.coerce.number().min(0).optional(),
    isActive: z.boolean().optional(),
  }),
});

const createLabOrderSchema = z.object({
  body: z.object({
    patientId: z.string().uuid(),
    doctorId: z.string().uuid().optional(),
    appointmentId: z.string().uuid().optional(),
    testId: z.string().uuid(),
    priority: z.enum(['STAT', 'URGENT', 'ROUTINE']).default('ROUTINE'),
    clinicalNotes: z.string().optional(),
  }),
});

const updateLabOrderSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    status: z.nativeEnum(LabTestStatus).optional(),
    priority: z.enum(['STAT', 'URGENT', 'ROUTINE']).optional(),
    clinicalNotes: z.string().optional(),
  }),
});

const createLabResultSchema = z.object({
  params: z.object({ orderId: z.string().uuid() }),
  body: z.object({
    testId: z.string().uuid(),
    technicianId: z.string().uuid(),
    value: z.string().min(1),
    unit: z.string().optional(),
    referenceRange: z.string().optional(),
    flag: z.enum(['NORMAL', 'HIGH', 'LOW', 'CRITICAL_HIGH', 'CRITICAL_LOW', 'ABNORMAL']).optional(),
    interpretation: z.string().optional(),
    notes: z.string().optional(),
  }),
});

const labTestQuerySchema = z.object({
  query: z.object({
    page: z.coerce.number().min(1).default(1),
    limit: z.coerce.number().min(1).max(100).default(20),
    search: z.string().optional(),
    category: z.string().optional(),
    isActive: z.coerce.boolean().optional(),
    sortBy: z.enum(['name', 'code', 'category', 'price', 'createdAt']).default('name'),
    sortOrder: z.enum(['asc', 'desc']).default('asc'),
  }),
});

const labOrderQuerySchema = z.object({
  query: z.object({
    page: z.coerce.number().min(1).default(1),
    limit: z.coerce.number().min(1).max(100).default(20),
    patientId: z.string().uuid().optional(),
    doctorId: z.string().uuid().optional(),
    testId: z.string().uuid().optional(),
    status: z.nativeEnum(LabTestStatus).optional(),
    priority: z.enum(['STAT', 'URGENT', 'ROUTINE']).optional(),
    startDate: z.string().datetime().optional(),
    endDate: z.string().datetime().optional(),
    sortBy: z.enum(['orderedAt', 'collectedAt', 'completedAt', 'createdAt']).default('orderedAt'),
    sortOrder: z.enum(['asc', 'desc']).default('desc'),
  }),
});

const labParamsSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
});

export async function labRoutes(app: FastifyInstance): Promise<void> {
  app.get('/tests', {
    schema: labTestQuerySchema,
    preHandler: [requirePermission('laboratory:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { page, limit, search, category, isActive, sortBy, sortOrder } = request.query as any;

    const where: any = {};
    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { code: { contains: search, mode: 'insensitive' } },
      ];
    }
    if (category) where.category = category;
    if (isActive !== undefined) where.isActive = isActive;

    const [tests, total] = await Promise.all([
      prisma.labTest.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { [sortBy]: sortOrder },
      }),
      prisma.labTest.count({ where }),
    ]);

    return reply.send({
      success: true,
      data: { tests, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } },
    });
  });

  app.post('/tests', {
    schema: createLabTestSchema,
    preHandler: [requirePermission('laboratory:write')],
  }, async (request: AuthenticatedRequest, reply) => {
    const data = request.body;

    const existingTest = await prisma.labTest.findUnique({ where: { code: data.code } });
    if (existingTest) {
      return reply.status(409).send({
        success: false,
        error: 'TEST_CODE_EXISTS',
        message: 'Test code already exists',
      });
    }

    const testId = `TEST-${data.code.toUpperCase()}`;

    const test = await prisma.labTest.create({
      data: {
        testId,
        ...data,
      },
    });

    return reply.status(201).send({
      success: true,
      message: 'Lab test created successfully',
      data: { test },
    });
  });

  app.patch('/tests/:id', {
    schema: updateLabTestSchema,
    preHandler: [requirePermission('laboratory:write')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id } = request.params as { id: string };
    const data = request.body;

    const test = await prisma.labTest.findUnique({ where: { id } });
    if (!test) {
      return reply.status(404).send({
        success: false,
        error: 'TEST_NOT_FOUND',
        message: 'Lab test not found',
      });
    }

    if (data.code && data.code !== test.code) {
      const existing = await prisma.labTest.findUnique({ where: { code: data.code } });
      if (existing) {
        return reply.status(409).send({
          success: false,
          error: 'TEST_CODE_EXISTS',
          message: 'Test code already exists',
        });
      }
    }

    const updatedTest = await prisma.labTest.update({
      where: { id },
      data,
    });

    return reply.send({
      success: true,
      message: 'Lab test updated successfully',
      data: { test: updatedTest },
    });
  });

  app.get('/orders', {
    schema: labOrderQuerySchema,
    preHandler: [requirePermission('laboratory:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { page, limit, patientId, doctorId, testId, status, priority, startDate, endDate, sortBy, sortOrder } = request.query as any;

    const where: any = {};
    if (patientId) where.patientId = patientId;
    if (doctorId) where.doctorId = doctorId;
    if (testId) where.testId = testId;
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
    if (request.user?.role === UserRole.LAB_TECHNICIAN) {
      // Lab techs see all orders
    }

    const [orders, total] = await Promise.all([
      prisma.labOrder.findMany({
        where,
        include: {
          patient: { include: { user: { select: { id: true, firstName: true, lastName: true, phone: true, dateOfBirth: true, gender: true } } } },
          doctor: { include: { user: { select: { firstName: true, lastName: true } } } },
          appointment: { select: { id: true, scheduledAt: true } },
          test: true,
          results: { orderBy: { createdAt: 'desc' } },
        },
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { [sortBy]: sortOrder },
      }),
      prisma.labOrder.count({ where }),
    ]);

    return reply.send({
      success: true,
      data: { orders, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } },
    });
  });

  app.post('/orders', {
    schema: createLabOrderSchema,
    preHandler: [requirePermission('laboratory:write')],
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

    const test = await prisma.labTest.findUnique({ where: { id: data.testId } });
    if (!test) {
      return reply.status(404).send({
        success: false,
        error: 'TEST_NOT_FOUND',
        message: 'Lab test not found',
      });
    }

    const orderId = `LAB-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;

    const order = await prisma.labOrder.create({
      data: {
        orderId,
        patientId: data.patientId,
        doctorId,
        appointmentId: data.appointmentId,
        testId: data.testId,
        priority: data.priority,
        clinicalNotes: data.clinicalNotes,
      },
      include: {
        patient: { include: { user: { select: { firstName: true, lastName: true, phone: true, email: true } } } },
        doctor: { include: { user: { select: { firstName: true, lastName: true } } } },
        test: true,
      },
    });

    await prisma.auditLog.create({
      data: {
        userId: request.user!.id,
        action: 'CREATE',
        resource: 'lab_order',
        resourceId: order.id,
        newValues: { orderId, patientId: data.patientId, testId: data.testId },
        ipAddress: request.ip,
        userAgent: request.headers['user-agent'],
      },
    });

    return reply.status(201).send({
      success: true,
      message: 'Lab order created successfully',
      data: { order },
    });
  });

  app.get('/orders/:id', {
    schema: labParamsSchema,
    preHandler: [requirePermission('laboratory:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id } = request.params as { id: string };

    const order = await prisma.labOrder.findUnique({
      where: { id },
      include: {
        patient: { include: { user: true } },
        doctor: { include: { user: { select: { firstName: true, lastName: true } } } },
        appointment: true,
        test: true,
        results: {
          include: { technician: { include: { user: { select: { firstName: true, lastName: true } } } } },
          orderBy: { createdAt: 'desc' },
        },
      },
    });

    if (!order) {
      return reply.status(404).send({
        success: false,
        error: 'ORDER_NOT_FOUND',
        message: 'Lab order not found',
      });
    }

    return reply.send({
      success: true,
      data: { order },
    });
  });

  app.patch('/orders/:id', {
    schema: updateLabOrderSchema,
    preHandler: [requirePermission('laboratory:write')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id } = request.params as { id: string };
    const data = request.body;

    const order = await prisma.labOrder.findUnique({ where: { id } });
    if (!order) {
      return reply.status(404).send({
        success: false,
        error: 'ORDER_NOT_FOUND',
        message: 'Lab order not found',
      });
    }

    const updateData: any = { ...data };
    if (data.status === LabTestStatus.SAMPLE_COLLECTED && !order.collectedAt) {
      updateData.collectedAt = new Date();
    }
    if (data.status === LabTestStatus.COMPLETED && !order.completedAt) {
      updateData.completedAt = new Date();
    }

    const updatedOrder = await prisma.labOrder.update({
      where: { id },
      data: updateData,
      include: { test: true, results: true },
    });

    return reply.send({
      success: true,
      message: 'Lab order updated successfully',
      data: { order: updatedOrder },
    });
  });

  app.post('/orders/:orderId/results', {
    schema: createLabResultSchema,
    preHandler: [requirePermission('laboratory:write')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { orderId } = request.params as { orderId: string };
    const data = request.body;

    const order = await prisma.labOrder.findUnique({ where: { id: orderId } });
    if (!order) {
      return reply.status(404).send({
        success: false,
        error: 'ORDER_NOT_FOUND',
        message: 'Lab order not found',
      });
    }

    if (order.status === LabTestStatus.CANCELLED || order.status === LabTestStatus.REJECTED) {
      return reply.status(400).send({
        success: false,
        error: 'INVALID_ORDER_STATUS',
        message: 'Cannot add results to cancelled or rejected order',
      });
    }

    const technician = await prisma.labTechnician.findUnique({ where: { id: data.technicianId } });
    if (!technician) {
      return reply.status(404).send({
        success: false,
        error: 'TECHNICIAN_NOT_FOUND',
        message: 'Lab technician not found',
      });
    }

    const result = await prisma.labResult.create({
      data: {
        orderId,
        testId: data.testId,
        technicianId: data.technicianId,
        value: data.value,
        unit: data.unit,
        referenceRange: data.referenceRange,
        flag: data.flag,
        interpretation: data.interpretation,
        notes: data.notes,
      },
      include: {
        test: true,
        technician: { include: { user: { select: { firstName: true, lastName: true } } } },
      },
    });

    await prisma.labOrder.update({
      where: { id: orderId },
      data: { status: LabTestStatus.COMPLETED, completedAt: new Date() },
    });

    await prisma.auditLog.create({
      data: {
        userId: request.user!.id,
        action: 'CREATE',
        resource: 'lab_result',
        resourceId: result.id,
        newValues: { orderId, testId: data.testId, value: data.value },
        ipAddress: request.ip,
        userAgent: request.headers['user-agent'],
      },
    });

    return reply.status(201).send({
      success: true,
      message: 'Lab result added successfully',
      data: { result },
    });
  });

  app.get('/results', {
    schema: {
      query: z.object({
        page: z.coerce.number().min(1).default(1),
        limit: z.coerce.number().min(1).max(100).default(20),
        patientId: z.string().uuid().optional(),
        testId: z.string().uuid().optional(),
        flag: z.string().optional(),
        startDate: z.string().datetime().optional(),
        endDate: z.string().datetime().optional(),
      }),
    },
    preHandler: [requirePermission('laboratory:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { page, limit, patientId, testId, flag, startDate, endDate } = request.query as any;

    const where: any = {};
    if (patientId) where.order = { patientId };
    if (testId) where.testId = testId;
    if (flag) where.flag = flag;
    if (startDate || endDate) {
      where.createdAt = {};
      if (startDate) where.createdAt.gte = new Date(startDate);
      if (endDate) where.createdAt.lte = new Date(endDate);
    }

    const [results, total] = await Promise.all([
      prisma.labResult.findMany({
        where,
        include: {
          order: { include: { patient: { include: { user: { select: { firstName: true, lastName: true } } } } } },
          test: true,
          technician: { include: { user: { select: { firstName: true, lastName: true } } } },
        },
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),
      prisma.labResult.count({ where }),
    ]);

    return reply.send({
      success: true,
      data: { results, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } },
    });
  });

  app.patch('/results/:id/verify', {
    schema: z.object({
      params: z.object({ id: z.string().uuid() }),
      body: z.object({ verifiedBy: z.string().optional(), notes: z.string().optional() }),
    }),
    preHandler: [requireRole('SUPER_ADMIN', 'ADMIN', 'DOCTOR', 'LAB_TECHNICIAN')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id } = request.params as { id: string };
    const { verifiedBy, notes } = request.body;

    const result = await prisma.labResult.findUnique({ where: { id } });
    if (!result) {
      return reply.status(404).send({
        success: false,
        error: 'RESULT_NOT_FOUND',
        message: 'Lab result not found',
      });
    }

    const updated = await prisma.labResult.update({
      where: { id },
      data: {
        verifiedBy: verifiedBy || request.user!.id,
        verifiedAt: new Date(),
        notes: notes ? `${result.notes || ''}\nVerification: ${notes}` : result.notes,
      },
    });

    return reply.send({
      success: true,
      message: 'Lab result verified',
      data: { result: updated },
    });
  });

  app.get('/stats/overview', {
    preHandler: [requirePermission('laboratory:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const today = new Date();
    const startOfDay = new Date(today.setHours(0, 0, 0, 0));

    const [totalTests, totalOrders, pendingOrders, completedToday, byStatus, byCategory] = await Promise.all([
      prisma.labTest.count({ where: { isActive: true } }),
      prisma.labOrder.count(),
      prisma.labOrder.count({ where: { status: { in: [LabTestStatus.ORDERED, LabTestStatus.SAMPLE_COLLECTED, LabTestStatus.IN_PROGRESS] } } }),
      prisma.labOrder.count({ where: { status: LabTestStatus.COMPLETED, completedAt: { gte: startOfDay } } }),
      prisma.labOrder.groupBy({ by: ['status'], _count: true }),
      prisma.labOrder.groupBy({ by: ['testId'], _count: true }),
    ]);

    const testNames = await prisma.labTest.findMany({
      where: { id: { in: byCategory.map((c) => c.testId) } },
      select: { id: true, name: true, category: true },
    });

    return reply.send({
      success: true,
      data: {
        totalTests,
        totalOrders,
        pendingOrders,
        completedToday,
        byStatus: byStatus.reduce((acc, s) => ({ ...acc, [s.status]: s._count }), {}),
        byCategory: byCategory.reduce((acc, c) => {
          const test = testNames.find((t) => t.id === c.testId);
          return { ...acc, [test?.category || test?.name || c.testId]: c._count };
        }, {}),
      },
    });
  });
}