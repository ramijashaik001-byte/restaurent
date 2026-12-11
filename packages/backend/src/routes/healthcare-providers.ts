import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../database/prisma';
import { UserRole } from '@prisma/client';
import { requirePermission, requireRole, AuthenticatedRequest } from '../middleware/auth';
import { logger } from '../utils/logger';

const createProviderSchema = z.object({
  body: z.object({
    name: z.string().min(1).max(200),
    code: z.string().min(1).max(20),
    type: z.enum(['HOSPITAL', 'CLINIC', 'DIAGNOSTIC_CENTER', 'PHARMACY', 'LABORATORY', 'IMAGING_CENTER', 'REHABILITATION_CENTER', 'NURSING_HOME', 'HOME_HEALTH_AGENCY', 'OTHER']),
    contactPerson: z.string().optional(),
    phone: z.string().regex(/^\+?[1-9]\d{1,14}$/).optional(),
    email: z.string().email().optional(),
    address: z.string().optional(),
    city: z.string().optional(),
    state: z.string().optional(),
    postalCode: z.string().optional(),
    country: z.string().default('India'),
    licenseNumber: z.string().optional(),
    accreditation: z.array(z.string()).default([]),
    services: z.array(z.string()).default([]),
    operatingHours: z.record(z.string()).optional(),
    website: z.string().url().optional(),
    isActive: z.boolean().default(true),
  }),
});

const updateProviderSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    name: z.string().min(1).max(200).optional(),
    code: z.string().min(1).max(20).optional(),
    type: z.enum(['HOSPITAL', 'CLINIC', 'DIAGNOSTIC_CENTER', 'PHARMACY', 'LABORATORY', 'IMAGING_CENTER', 'REHABILITATION_CENTER', 'NURSING_HOME', 'HOME_HEALTH_AGENCY', 'OTHER']).optional(),
    contactPerson: z.string().optional(),
    phone: z.string().regex(/^\+?[1-9]\d{1,14}$/).optional(),
    email: z.string().email().optional(),
    address: z.string().optional(),
    city: z.string().optional(),
    state: z.string().optional(),
    postalCode: z.string().optional(),
    country: z.string().optional(),
    licenseNumber: z.string().optional(),
    accreditation: z.array(z.string()).optional(),
    services: z.array(z.string()).optional(),
    operatingHours: z.record(z.string()).optional(),
    website: z.string().url().optional(),
    isActive: z.boolean().optional(),
  }),
});

const providerQuerySchema = z.object({
  query: z.object({
    page: z.coerce.number().min(1).default(1),
    limit: z.coerce.number().min(1).max(100).default(20),
    search: z.string().optional(),
    type: z.string().optional(),
    city: z.string().optional(),
    state: z.string().optional(),
    isActive: z.coerce.boolean().optional(),
    sortBy: z.enum(['name', 'code', 'city', 'createdAt']).default('name'),
    sortOrder: z.enum(['asc', 'desc']).default('asc'),
  }),
});

const providerParamsSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
});

export async function healthcareProviderRoutes(app: FastifyInstance): Promise<void> {
  app.get('/', {
    schema: providerQuerySchema,
    preHandler: [requirePermission('healthcare-providers:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { page, limit, search, type, city, state, isActive, sortBy, sortOrder } = request.query as any;

    const where: any = {};
    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { code: { contains: search, mode: 'insensitive' } },
        { city: { contains: search, mode: 'insensitive' } },
      ];
    }
    if (type) where.type = type;
    if (city) where.city = { contains: city, mode: 'insensitive' };
    if (state) where.state = { contains: state, mode: 'insensitive' };
    if (isActive !== undefined) where.isActive = isActive;

    const [providers, total] = await Promise.all([
      prisma.healthcareProvider.findMany({
        where,
        include: { _count: { select: { doctors: true, patients: true } } },
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { [sortBy]: sortOrder },
      }),
      prisma.healthcareProvider.count({ where }),
    ]);

    return reply.send({
      success: true,
      data: { providers, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } },
    });
  });

  app.get('/search', {
    schema: {
      query: z.object({
        q: z.string().min(1),
        type: z.string().optional(),
        limit: z.coerce.number().min(1).max(50).default(10),
      }),
    },
    preHandler: [requirePermission('healthcare-providers:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { q, type, limit } = request.query as any;

    const providers = await prisma.healthcareProvider.findMany({
      where: {
        isActive: true,
        OR: [
          { name: { contains: q, mode: 'insensitive' } },
          { code: { contains: q, mode: 'insensitive' } },
        ],
        ...(type ? { type } : {}),
      },
      take: limit,
      orderBy: { name: 'asc' },
    });

    return reply.send({
      success: true,
      data: { providers },
    });
  });

  app.get('/:id', {
    schema: providerParamsSchema,
    preHandler: [requirePermission('healthcare-providers:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id } = request.params as { id: string };

    const provider = await prisma.healthcareProvider.findUnique({
      where: { id },
      include: {
        doctors: { include: { user: { select: { firstName: true, lastName: true } } }, take: 10 },
        patients: { include: { user: { select: { firstName: true, lastName: true } } }, take: 10 },
      },
    });

    if (!provider) {
      return reply.status(404).send({
        success: false,
        error: 'PROVIDER_NOT_FOUND',
        message: 'Healthcare provider not found',
      });
    }

    return reply.send({
      success: true,
      data: { provider },
    });
  });

  app.post('/', {
    schema: createProviderSchema,
    preHandler: [requirePermission('healthcare-providers:write')],
  }, async (request: AuthenticatedRequest, reply) => {
    const data = request.body;

    const existingProvider = await prisma.healthcareProvider.findUnique({ where: { code: data.code } });
    if (existingProvider) {
      return reply.status(409).send({
        success: false,
        error: 'PROVIDER_CODE_EXISTS',
        message: 'Provider code already exists',
      });
    }

    const provider = await prisma.healthcareProvider.create({
      data: {
        ...data,
        operatingHours: data.operatingHours || {},
      },
    });

    await prisma.auditLog.create({
      data: {
        userId: request.user!.id,
        action: 'CREATE',
        resource: 'healthcare_provider',
        resourceId: provider.id,
        newValues: { code: data.code, name: data.name, type: data.type },
        ipAddress: request.ip,
        userAgent: request.headers['user-agent'],
      },
    });

    return reply.status(201).send({
      success: true,
      message: 'Healthcare provider created successfully',
      data: { provider },
    });
  });

  app.patch('/:id', {
    schema: updateProviderSchema,
    preHandler: [requirePermission('healthcare-providers:write')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id } = request.params as { id: string };
    const data = request.body;

    const provider = await prisma.healthcareProvider.findUnique({ where: { id } });
    if (!provider) {
      return reply.status(404).send({
        success: false,
        error: 'PROVIDER_NOT_FOUND',
        message: 'Healthcare provider not found',
      });
    }

    if (data.code && data.code !== provider.code) {
      const existing = await prisma.healthcareProvider.findUnique({ where: { code: data.code } });
      if (existing) {
        return reply.status(409).send({
          success: false,
          error: 'PROVIDER_CODE_EXISTS',
          message: 'Provider code already exists',
        });
      }
    }

    const updatedProvider = await prisma.healthcareProvider.update({
      where: { id },
      data: {
        ...data,
        operatingHours: data.operatingHours,
      },
    });

    return reply.send({
      success: true,
      message: 'Healthcare provider updated successfully',
      data: { provider: updatedProvider },
    });
  });

  app.delete('/:id', {
    schema: providerParamsSchema,
    preHandler: [requireRole('SUPER_ADMIN', 'ADMIN')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id } = request.params as { id: string };

    const provider = await prisma.healthcareProvider.findUnique({ where: { id } });
    if (!provider) {
      return reply.status(404).send({
        success: false,
        error: 'PROVIDER_NOT_FOUND',
        message: 'Healthcare provider not found',
      });
    }

    await prisma.healthcareProvider.delete({ where: { id } });

    return reply.send({
      success: true,
      message: 'Healthcare provider deleted successfully',
    });
  });

  app.get('/stats/overview', {
    preHandler: [requirePermission('healthcare-providers:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const [totalProviders, byType, byCity, activeProviders] = await Promise.all([
      prisma.healthcareProvider.count(),
      prisma.healthcareProvider.groupBy({ by: ['type'], _count: true }),
      prisma.healthcareProvider.groupBy({ by: ['city'], _count: true, orderBy: { _count: { city: 'desc' } }, take: 10 }),
      prisma.healthcareProvider.count({ where: { isActive: true } }),
    ]);

    return reply.send({
      success: true,
      data: {
        totalProviders,
        activeProviders,
        byType: byType.reduce((acc, t) => ({ ...acc, [t.type]: t._count }), {}),
        topCities: byCity.reduce((acc, c) => ({ ...acc, [c.city]: c._count }), {}),
      },
    });
  });
}