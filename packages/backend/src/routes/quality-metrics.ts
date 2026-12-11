import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../database/prisma';
import { UserRole } from '@prisma/client';
import { requirePermission, requireRole, AuthenticatedRequest } from '../middleware/auth';
import { logger } from '../utils/logger';

const createQualityMetricSchema = z.object({
  body: z.object({
    name: z.string().min(1).max(200),
    code: z.string().min(1).max(50),
    category: z.enum(['PATIENT_SAFETY', 'CLINICAL_EFFECTIVENESS', 'PATIENT_EXPERIENCE', 'OPERATIONAL_EFFICIENCY', 'FINANCIAL_PERFORMANCE', 'STAFF_SATISFACTION', 'REGULATORY_COMPLIANCE']),
    description: z.string().optional(),
    numeratorDescription: z.string(),
    denominatorDescription: z.string(),
    targetValue: z.number(),
    targetDirection: z.enum(['HIGHER_IS_BETTER', 'LOWER_IS_BETTER', 'TARGET_RANGE']),
    unit: z.string(),
    dataSource: z.string(),
    frequency: z.enum(['DAILY', 'WEEKLY', 'MONTHLY', 'QUARTERLY', 'ANNUALLY']),
    responsibleRole: z.string().optional(),
    benchmark: z.number().optional(),
    benchmarkSource: z.string().optional(),
  }),
});

const updateQualityMetricSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    name: z.string().min(1).max(200).optional(),
    code: z.string().min(1).max(50).optional(),
    category: z.enum(['PATIENT_SAFETY', 'CLINICAL_EFFECTIVENESS', 'PATIENT_EXPERIENCE', 'OPERATIONAL_EFFICIENCY', 'FINANCIAL_PERFORMANCE', 'STAFF_SATISFACTION', 'REGULATORY_COMPLIANCE']).optional(),
    description: z.string().optional(),
    numeratorDescription: z.string().optional(),
    denominatorDescription: z.string().optional(),
    targetValue: z.number().optional(),
    targetDirection: z.enum(['HIGHER_IS_BETTER', 'LOWER_IS_BETTER', 'TARGET_RANGE']).optional(),
    unit: z.string().optional(),
    dataSource: z.string().optional(),
    frequency: z.enum(['DAILY', 'WEEKLY', 'MONTHLY', 'QUARTERLY', 'ANNUALLY']).optional(),
    responsibleRole: z.string().optional(),
    benchmark: z.number().optional(),
    benchmarkSource: z.string().optional(),
    isActive: z.boolean().optional(),
  }),
};

const recordMetricValueSchema = z.object({
  body: z.object({
    metricId: z.string().uuid(),
    periodStart: z.string().datetime(),
    periodEnd: z.string().datetime(),
    numeratorValue: z.number(),
    denominatorValue: z.number(),
    calculatedValue: z.number(),
    notes: z.string().optional(),
    dataSource: z.string().optional(),
  }),
});

const qualityMetricQuerySchema = z.object({
  query: z.object({
    page: z.coerce.number().min(1).default(1),
    limit: z.coerce.number().min(1).max(100).default(20),
    category: z.string().optional(),
    isActive: z.coerce.boolean().optional(),
    sortBy: z.enum(['name', 'code', 'category', 'createdAt']).default('name'),
    sortOrder: z.enum(['asc', 'desc']).default('asc'),
  }),
};

const metricValueQuerySchema = z.object({
  query: z.object({
    page: z.coerce.number().min(1).default(1),
    limit: z.coerce.number().min(1).max(100).default(20),
    metricId: z.string().uuid().optional(),
    startDate: z.string().datetime().optional(),
    endDate: z.string().datetime().optional(),
  }),
});

const metricParamsSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
});

export async function qualityMetricsRoutes(app: FastifyInstance): Promise<void> {
  app.get('/', {
    schema: qualityMetricQuerySchema,
    preHandler: [requirePermission('quality-metrics:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { page, limit, category, isActive, sortBy, sortOrder } = request.query as any;

    const where: any = {};
    if (category) where.category = category;
    if (isActive !== undefined) where.isActive = isActive;

    const [metrics, total] = await Promise.all([
      prisma.qualityMetric.findMany({
        where,
        include: { values: { take: 1, orderBy: { periodEnd: 'desc' } } },
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { [sortBy]: sortOrder },
      }),
      prisma.qualityMetric.count({ where }),
    ]);

    return reply.send({
      success: true,
      data: { metrics, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } },
    });
  });

  app.get('/:id', {
    schema: metricParamsSchema,
    preHandler: [requirePermission('quality-metrics:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id } = request.params as { id: string };

    const metric = await prisma.qualityMetric.findUnique({
      where: { id },
      include: {
        values: { orderBy: { periodEnd: 'desc' }, take: 20 },
        responsibleUser: { select: { id: true, firstName: true, lastName: true } },
      },
    });

    if (!metric) {
      return reply.status(404).send({
        success: false,
        error: 'METRIC_NOT_FOUND',
        message: 'Quality metric not found',
      });
    }

    return reply.send({
      success: true,
      data: { metric },
    });
  });

  app.post('/', {
    schema: createQualityMetricSchema,
    preHandler: [requirePermission('quality-metrics:write')],
  }, async (request: AuthenticatedRequest, reply) => {
    const data = request.body;

    const existingMetric = await prisma.qualityMetric.findUnique({ where: { code: data.code } });
    if (existingMetric) {
      return reply.status(409).send({
        success: false,
        error: 'METRIC_CODE_EXISTS',
        message: 'Metric code already exists',
      });
    }

    const metric = await prisma.qualityMetric.create({
      data: {
        ...data,
        targetValue: data.targetValue,
      },
    });

    return reply.status(201).send({
      success: true,
      message: 'Quality metric created successfully',
      data: { metric },
    });
  });

  app.patch('/:id', {
    schema: updateQualityMetricSchema,
    preHandler: [requirePermission('quality-metrics:write')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id } = request.params as { id: string };
    const data = request.body;

    const metric = await prisma.qualityMetric.findUnique({ where: { id } });
    if (!metric) {
      return reply.status(404).send({
        success: false,
        error: 'METRIC_NOT_FOUND',
        message: 'Quality metric not found',
      });
    }

    if (data.code && data.code !== metric.code) {
      const existing = await prisma.qualityMetric.findUnique({ where: { code: data.code } });
      if (existing) {
        return reply.status(409).send({
          success: false,
          error: 'METRIC_CODE_EXISTS',
          message: 'Metric code already exists',
        });
      }
    }

    const updated = await prisma.qualityMetric.update({
      where: { id },
      data,
    });

    return reply.send({
      success: true,
      message: 'Quality metric updated successfully',
      data: { metric: updated },
    });
  });

  app.post('/values', {
    schema: recordMetricValueSchema,
    preHandler: [requirePermission('quality-metrics:write')],
  }, async (request: AuthenticatedRequest, reply) => {
    const data = request.body;

    const metric = await prisma.qualityMetric.findUnique({ where: { id: data.metricId } });
    if (!metric) {
      return reply.status(404).send({
        success: false,
        error: 'METRIC_NOT_FOUND',
        message: 'Quality metric not found',
      });
    }

    const calculatedValue = data.denominatorValue !== 0 ? (data.numeratorValue / data.denominatorValue) * 100 : 0;

    const value = await prisma.qualityMetricValue.create({
      data: {
        metricId: data.metricId,
        periodStart: new Date(data.periodStart),
        periodEnd: new Date(data.periodEnd),
        numeratorValue: data.numeratorValue,
        denominatorValue: data.denominatorValue,
        calculatedValue: calculatedValue,
        notes: data.notes,
        dataSource: data.dataSource,
        recordedById: request.user!.id,
      },
    });

    // Check if metric meets target
    const meetsTarget = metric.targetDirection === 'HIGHER_IS_BETTER' 
      ? calculatedValue >= metric.targetValue
      : metric.targetDirection === 'LOWER_IS_BETTER'
        ? calculatedValue <= metric.targetValue
        : calculatedValue >= metric.targetValue * 0.9 && calculatedValue <= metric.targetValue * 1.1;

    await prisma.auditLog.create({
      data: {
        userId: request.user!.id,
        action: 'CREATE',
        resource: 'quality_metric_value',
        resourceId: value.id,
        newValues: { metricId: data.metricId, calculatedValue, meetsTarget },
        ipAddress: request.ip,
        userAgent: request.headers['user-agent'],
      },
    });

    return reply.status(201).send({
      success: true,
      message: 'Metric value recorded successfully',
      data: { value: { ...value, meetsTarget } },
    });
  });

  app.get('/:id/values', {
    schema: z.object({
      params: z.object({ id: z.string().uuid() }),
      query: z.object({
        page: z.coerce.number().min(1).default(1),
        limit: z.coerce.number().min(1).max(100).default(20),
        startDate: z.string().datetime().optional(),
        endDate: z.string().datetime().optional(),
      }),
    }),
    preHandler: [requirePermission('quality-metrics:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id } = request.params as { id: string };
    const { page, limit, startDate, endDate } = request.query as any;

    const where: any = { metricId: id };
    if (startDate || endDate) {
      where.periodEnd = {};
      if (startDate) where.periodEnd.gte = new Date(startDate);
      if (endDate) where.periodEnd.lte = new Date(endDate);
    }

    const [values, total] = await Promise.all([
      prisma.qualityMetricValue.findMany({
        where,
        include: { recordedBy: { select: { firstName: true, lastName: true } } },
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { periodEnd: 'desc' },
      }),
      prisma.qualityMetricValue.count({ where }),
    ]);

    return reply.send({
      success: true,
      data: { values, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } },
    });
  });

  app.get('/dashboard/kpis', {
    preHandler: [requirePermission('quality-metrics:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const metrics = await prisma.qualityMetric.findMany({
      where: { isActive: true },
      include: { values: { take: 1, orderBy: { periodEnd: 'desc' } } },
    });

    const kpis = metrics.map(metric => {
      const latestValue = metric.values[0];
      const meetsTarget = latestValue ? (
        metric.targetDirection === 'HIGHER_IS_BETTER'
          ? latestValue.calculatedValue >= metric.targetValue
          : metric.targetDirection === 'LOWER_IS_BETTER'
            ? latestValue.calculatedValue <= metric.targetValue
            : latestValue.calculatedValue >= metric.targetValue * 0.9 && latestValue.calculatedValue <= metric.targetValue * 1.1
      ) : null;

      return {
        id: metric.id,
        name: metric.name,
        code: metric.code,
        category: metric.category,
        targetValue: metric.targetValue,
        currentValue: latestValue?.calculatedValue ?? null,
        unit: metric.unit,
        meetsTarget,
        trend: 'stable', // Would calculate from historical data
      };
    });

    const byCategory = kpis.reduce((acc, kpi) => {
      if (!acc[kpi.category]) acc[kpi.category] = { total: 0, meeting: 0 };
      acc[kpi.category].total++;
      if (kpi.meetsTarget) acc[kpi.category].meeting++;
      return acc;
    }, {} as Record<string, { total: number; meeting: number }>);

    return reply.send({
      success: true,
      data: { kpis, byCategory },
    });
  });
}