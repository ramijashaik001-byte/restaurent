import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../database/prisma';
import { UserRole } from '@prisma/client';
import { requirePermission, requireRole, AuthenticatedRequest } from '../middleware/auth';
import { logger } from '../utils/logger';

const createImmunizationSchema = z.object({
  body: z.object({
    patientId: z.string().uuid(),
    vaccineName: z.string().min(1).max(200),
    vaccineCode: z.string().optional(),
    doseNumber: z.coerce.number().min(1),
    seriesDoses: z.coerce.number().optional(),
    administeredDate: z.string().datetime(),
    administeredBy: z.string().optional(),
    lotNumber: z.string().optional(),
    expiryDate: z.string().datetime().optional(),
    site: z.string().optional(),
    route: z.string().optional(),
    manufacturer: z.string().optional(),
    notes: z.string().optional(),
    nextDueDate: z.string().datetime().optional(),
  }),
});

const updateImmunizationSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    vaccineName: z.string().min(1).max(200).optional(),
    vaccineCode: z.string().optional(),
    doseNumber: z.coerce.number().min(1).optional(),
    seriesDoses: z.coerce.number().optional(),
    administeredDate: z.string().datetime().optional(),
    administeredBy: z.string().optional(),
    lotNumber: z.string().optional(),
    expiryDate: z.string().datetime().optional(),
    site: z.string().optional(),
    route: z.string().optional(),
    manufacturer: z.string().optional(),
    notes: z.string().optional(),
    nextDueDate: z.string().datetime().optional(),
  }),
});

const immunizationQuerySchema = z.object({
  query: z.object({
    page: z.coerce.number().min(1).default(1),
    limit: z.coerce.number().min(1).max(100).default(20),
    patientId: z.string().uuid().optional(),
    vaccineName: z.string().optional(),
    startDate: z.string().datetime().optional(),
    endDate: z.string().datetime().optional(),
    overdue: z.coerce.boolean().optional(),
    dueSoon: z.coerce.boolean().optional(),
    sortBy: z.enum(['administeredDate', 'createdAt', 'nextDueDate']).default('administeredDate'),
    sortOrder: z.enum(['asc', 'desc']).default('desc'),
  }),
});

const immunizationParamsSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
});

export async function immunizationRoutes(app: FastifyInstance): Promise<void> {
  app.get('/', {
    schema: immunizationQuerySchema,
    preHandler: [requirePermission('immunizations:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { page, limit, patientId, vaccineName, startDate, endDate, overdue, dueSoon, sortBy, sortOrder } = request.query as any;

    const where: any = {};
    if (patientId) where.patientId = patientId;
    if (vaccineName) where.vaccineName = { contains: vaccineName, mode: 'insensitive' };
    if (startDate || endDate) {
      where.administeredDate = {};
      if (startDate) where.administeredDate.gte = new Date(startDate);
      if (endDate) where.administeredDate.lte = new Date(endDate);
    }
    if (overdue) {
      where.nextDueDate = { lt: new Date() };
    }
    if (dueSoon) {
      const thirtyDaysFromNow = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
      where.nextDueDate = { gte: new Date(), lte: thirtyDaysFromNow };
    }

    if (request.user?.role === UserRole.PATIENT) {
      const patient = await prisma.patient.findUnique({ where: { userId: request.user.id } });
      if (patient) where.patientId = patient.id;
    }

    const [immunizations, total] = await Promise.all([
      prisma.immunization.findMany({
        where,
        include: {
          patient: { include: { user: { select: { id: true, firstName: true, lastName: true } } } },
        },
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { [sortBy]: sortOrder },
      }),
      prisma.immunization.count({ where }),
    ]);

    return reply.send({
      success: true,
      data: {
        immunizations,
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
      }),
    }),
    preHandler: [requirePermission('immunizations:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { patientId } = request.params as { patientId: string };
    const { page, limit } = request.query as any;

    const [immunizations, total] = await Promise.all([
      prisma.immunization.findMany({
        where: { patientId },
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { administeredDate: 'desc' },
      }),
      prisma.immunization.count({ where: { patientId } }),
    ]);

    return reply.send({
      success: true,
      data: { immunizations, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } },
    });
  });

  app.get('/due', {
    schema: z.object({
      query: z.object({
        days: z.coerce.number().min(1).max(365).default(30),
        page: z.coerce.number().min(1).default(1),
        limit: z.coerce.number().min(1).max(100).default(50),
      }),
    }),
    preHandler: [requirePermission('immunizations:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { days, page, limit } = request.query as any;
    const dueDate = new Date(Date.now() + days * 24 * 60 * 60 * 1000);

    const where: any = {
      nextDueDate: { lte: dueDate, gte: new Date() },
    };

    if (request.user?.role === UserRole.PATIENT) {
      const patient = await prisma.patient.findUnique({ where: { userId: request.user.id } });
      if (patient) where.patientId = patient.id;
    }

    const [immunizations, total] = await Promise.all([
      prisma.immunization.findMany({
        where,
        include: { patient: { include: { user: { select: { firstName: true, lastName: true } } } } },
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { nextDueDate: 'asc' },
      }),
      prisma.immunization.count({ where }),
    ]);

    return reply.send({
      success: true,
      data: { immunizations, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } },
    });
  });

  app.get('/overdue', {
    schema: z.object({
      query: z.object({
        page: z.coerce.number().min(1).default(1),
        limit: z.coerce.number().min(1).max(100).default(50),
      }),
    }),
    preHandler: [requirePermission('immunizations:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { page, limit } = request.query as any;

    const where: any = {
      nextDueDate: { lt: new Date() },
    };

    if (request.user?.role === UserRole.PATIENT) {
      const patient = await prisma.patient.findUnique({ where: { userId: request.user.id } });
      if (patient) where.patientId = patient.id;
    }

    const [immunizations, total] = await Promise.all([
      prisma.immunization.findMany({
        where,
        include: { patient: { include: { user: { select: { firstName: true, lastName: true } } } } },
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { nextDueDate: 'asc' },
      }),
      prisma.immunization.count({ where }),
    ]);

    return reply.send({
      success: true,
      data: { immunizations, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } },
    });
  });

  app.get('/:id', {
    schema: immunizationParamsSchema,
    preHandler: [requirePermission('immunizations:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id } = request.params as { id: string };

    const immunization = await prisma.immunization.findUnique({
      where: { id },
      include: { patient: { include: { user: true } } },
    });

    if (!immunization) {
      return reply.status(404).send({
        success: false,
        error: 'IMMUNIZATION_NOT_FOUND',
        message: 'Immunization record not found',
      });
    }

    return reply.send({
      success: true,
      data: { immunization },
    });
  });

  app.post('/', {
    schema: createImmunizationSchema,
    preHandler: [requirePermission('immunizations:write')],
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

    const immunization = await prisma.immunization.create({
      data: {
        patientId: data.patientId,
        vaccineName: data.vaccineName,
        vaccineCode: data.vaccineCode,
        doseNumber: data.doseNumber,
        seriesDoses: data.seriesDoses,
        administeredDate: new Date(data.administeredDate),
        administeredBy: data.administeredBy,
        lotNumber: data.lotNumber,
        expiryDate: data.expiryDate ? new Date(data.expiryDate) : null,
        site: data.site,
        route: data.route,
        manufacturer: data.manufacturer,
        notes: data.notes,
        nextDueDate: data.nextDueDate ? new Date(data.nextDueDate) : null,
      },
      include: { patient: { include: { user: { select: { firstName: true, lastName: true } } } } },
    });

    await prisma.auditLog.create({
      data: {
        userId: request.user!.id,
        action: 'CREATE',
        resource: 'immunization',
        resourceId: immunization.id,
        newValues: { patientId: data.patientId, vaccineName: data.vaccineName, doseNumber: data.doseNumber },
        ipAddress: request.ip,
        userAgent: request.headers['user-agent'],
      },
    });

    return reply.status(201).send({
      success: true,
      message: 'Immunization recorded successfully',
      data: { immunization },
    });
  });

  app.patch('/:id', {
    schema: updateImmunizationSchema,
    preHandler: [requirePermission('immunizations:write')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id } = request.params as { id: string };
    const data = request.body;

    const immunization = await prisma.immunization.findUnique({ where: { id } });
    if (!immunization) {
      return reply.status(404).send({
        success: false,
        error: 'IMMUNIZATION_NOT_FOUND',
        message: 'Immunization record not found',
      });
    }

    const updateData: any = { ...data };
    if (data.administeredDate) updateData.administeredDate = new Date(data.administeredDate);
    if (data.expiryDate) updateData.expiryDate = new Date(data.expiryDate);
    if (data.nextDueDate) updateData.nextDueDate = new Date(data.nextDueDate);

    const updated = await prisma.immunization.update({
      where: { id },
      data: updateData,
      include: { patient: { include: { user: { select: { firstName: true, lastName: true } } } } },
    });

    await prisma.auditLog.create({
      data: {
        userId: request.user!.id,
        action: 'UPDATE',
        resource: 'immunization',
        resourceId: id,
        oldValues: { vaccineName: immunization.vaccineName, doseNumber: immunization.doseNumber },
        newValues: data,
        ipAddress: request.ip,
        userAgent: request.headers['user-agent'],
      },
    });

    return reply.send({
      success: true,
      message: 'Immunization updated successfully',
      data: { immunization: updated },
    });
  });

  app.delete('/:id', {
    schema: immunizationParamsSchema,
    preHandler: [requireRole('SUPER_ADMIN', 'ADMIN')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id } = request.params as { id: string };

    const immunization = await prisma.immunization.findUnique({ where: { id } });
    if (!immunization) {
      return reply.status(404).send({
        success: false,
        error: 'IMMUNIZATION_NOT_FOUND',
        message: 'Immunization record not found',
      });
    }

    await prisma.immunization.delete({ where: { id } });

    return reply.send({
      success: true,
      message: 'Immunization record deleted successfully',
    });
  });

  app.get('/stats/overview', {
    preHandler: [requirePermission('immunizations:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const [totalImmunizations, dueSoon, overdue, byVaccine] = await Promise.all([
      prisma.immunization.count(),
      prisma.immunization.count({
        where: { nextDueDate: { gte: new Date(), lte: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000) } },
      }),
      prisma.immunization.count({ where: { nextDueDate: { lt: new Date() } } }),
      prisma.immunization.groupBy({ by: ['vaccineName'], _count: true }),
    ]);

    return reply.send({
      success: true,
      data: {
        totalImmunizations,
        dueSoon,
        overdue,
        byVaccine: byVaccine.reduce((acc, v) => ({ ...acc, [v.vaccineName]: v._count }), {}),
      },
    });
  });
}