import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../database/prisma';
import { WardType, BedStatus } from '@prisma/client';
import { requirePermission, requireRole, AuthenticatedRequest } from '../middleware/auth';
import { logger } from '../utils/logger';

const createWardSchema = z.object({
  body: z.object({
    name: z.string().min(1).max(100),
    type: z.nativeEnum(WardType),
    floor: z.coerce.number().min(0).max(50),
    capacity: z.coerce.number().min(1).max(100),
    description: z.string().optional(),
  }),
});

const updateWardSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    name: z.string().min(1).max(100).optional(),
    type: z.nativeEnum(WardType).optional(),
    floor: z.coerce.number().min(0).max(50).optional(),
    capacity: z.coerce.number().min(1).max(100).optional(),
    description: z.string().optional(),
    isActive: z.boolean().optional(),
  }),
});

const createBedSchema = z.object({
  params: z.object({ wardId: z.string().uuid() }),
  body: z.object({
    number: z.string().min(1).max(20),
    type: z.enum(['STANDARD', 'PRIVATE', 'ICU', 'SEMI_PRIVATE']).default('STANDARD'),
    features: z.record(z.unknown()).optional(),
  }),
});

const updateBedSchema = z.object({
  params: z.object({ wardId: z.string().uuid(), bedId: z.string().uuid() }),
  body: z.object({
    number: z.string().min(1).max(20).optional(),
    type: z.enum(['STANDARD', 'PRIVATE', 'ICU', 'SEMI_PRIVATE']).optional(),
    status: z.nativeEnum(BedStatus).optional(),
    features: z.record(z.unknown()).optional(),
  }),
});

const bulkCreateBedsSchema = z.object({
  params: z.object({ wardId: z.string().uuid() }),
  body: z.object({
    startNumber: z.coerce.number().min(1),
    count: z.coerce.number().min(1).max(100),
    type: z.enum(['STANDARD', 'PRIVATE', 'ICU', 'SEMI_PRIVATE']).default('STANDARD'),
    prefix: z.string().optional(),
  }),
});

const wardQuerySchema = z.object({
  query: z.object({
    page: z.coerce.number().min(1).default(1),
    limit: z.coerce.number().min(1).max(100).default(20),
    type: z.nativeEnum(WardType).optional(),
    floor: z.coerce.number().optional(),
    isActive: z.coerce.boolean().optional(),
  }),
});

const wardParamsSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
});

export async function wardRoutes(app: FastifyInstance): Promise<void> {
  app.get('/', {
    schema: wardQuerySchema,
    preHandler: [requirePermission('wards:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { page, limit, type, floor, isActive } = request.query as any;

    const where: any = {};
    if (type) where.type = type;
    if (floor !== undefined) where.floor = floor;
    if (isActive !== undefined) where.isActive = isActive;

    const [wards, total] = await Promise.all([
      prisma.ward.findMany({
        where,
        include: {
          beds: {
            select: { status: true },
          },
          _count: { select: { admissions: true, beds: true } },
        },
        skip: (page - 1) * limit,
        take: limit,
        orderBy: [{ floor: 'asc' }, { name: 'asc' }],
      }),
      prisma.ward.count({ where }),
    ]);

    const wardsWithStats = wards.map((ward) => ({
      ...ward,
      occupiedBeds: ward.beds.filter((b) => b.status === BedStatus.OCCUPIED).length,
      availableBeds: ward.beds.filter((b) => b.status === BedStatus.AVAILABLE).length,
      cleaningBeds: ward.beds.filter((b) => b.status === BedStatus.CLEANING).length,
      maintenanceBeds: ward.beds.filter((b) => b.status === BedStatus.MAINTENANCE).length,
    }));

    return reply.send({
      success: true,
      data: {
        wards: wardsWithStats,
        pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
      },
    });
  });

  app.get('/:id', {
    schema: wardParamsSchema,
    preHandler: [requirePermission('wards:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id } = request.params as { id: string };

    const ward = await prisma.ward.findUnique({
      where: { id },
      include: {
        beds: {
          orderBy: { number: 'asc' },
        },
        admissions: {
          where: { status: 'INPATIENT' },
          include: {
            patient: { include: { user: { select: { firstName: true, lastName: true } } } },
            bed: true,
          },
        },
      },
    });

    if (!ward) {
      return reply.status(404).send({
        success: false,
        error: 'WARD_NOT_FOUND',
        message: 'Ward not found',
      });
    }

    return reply.send({
      success: true,
      data: { ward },
    });
  });

  app.post('/', {
    schema: createWardSchema,
    preHandler: [requirePermission('wards:write')],
  }, async (request: AuthenticatedRequest, reply) => {
    const data = request.body;

    const existingWard = await prisma.ward.findFirst({
      where: { name: data.name, floor: data.floor },
    });

    if (existingWard) {
      return reply.status(409).send({
        success: false,
        error: 'WARD_EXISTS',
        message: 'Ward with this name already exists on this floor',
      });
    }

    const wardId = `WRD-${data.name.toUpperCase().replace(/\s+/g, '-')}-${data.floor}`;

    const ward = await prisma.ward.create({
      data: {
        wardId,
        ...data,
      },
    });

    return reply.status(201).send({
      success: true,
      message: 'Ward created successfully',
      data: { ward },
    });
  });

  app.patch('/:id', {
    schema: updateWardSchema,
    preHandler: [requirePermission('wards:write')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id } = request.params as { id: string };
    const data = request.body;

    const ward = await prisma.ward.findUnique({ where: { id } });
    if (!ward) {
      return reply.status(404).send({
        success: false,
        error: 'WARD_NOT_FOUND',
        message: 'Ward not found',
      });
    }

    if (data.capacity && data.capacity < ward._count?.beds) {
      return reply.status(400).send({
        success: false,
        error: 'INVALID_CAPACITY',
        message: 'Cannot reduce capacity below current bed count',
      });
    }

    const updatedWard = await prisma.ward.update({
      where: { id },
      data,
    });

    return reply.send({
      success: true,
      message: 'Ward updated successfully',
      data: { ward: updatedWard },
    });
  });

  app.delete('/:id', {
    schema: wardParamsSchema,
    preHandler: [requireRole('SUPER_ADMIN', 'ADMIN')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id } = request.params as { id: string };

    const ward = await prisma.ward.findUnique({ where: { id } });
    if (!ward) {
      return reply.status(404).send({
        success: false,
        error: 'WARD_NOT_FOUND',
        message: 'Ward not found',
      });
    }

    const occupiedBeds = await prisma.bed.count({
      where: { wardId: id, status: BedStatus.OCCUPIED },
    });

    if (occupiedBeds > 0) {
      return reply.status(400).send({
        success: false,
        error: 'BEDS_OCCUPIED',
        message: 'Cannot delete ward with occupied beds',
      });
    }

    await prisma.ward.delete({ where: { id } });

    return reply.send({
      success: true,
      message: 'Ward deleted successfully',
    });
  });

  app.get('/:id/beds', {
    schema: wardParamsSchema,
    preHandler: [requirePermission('wards:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id } = request.params as { id: string };

    const ward = await prisma.ward.findUnique({ where: { id } });
    if (!ward) {
      return reply.status(404).send({
        success: false,
        error: 'WARD_NOT_FOUND',
        message: 'Ward not found',
      });
    }

    const beds = await prisma.bed.findMany({
      where: { wardId: id },
      include: {
        admissions: {
          where: { status: 'INPATIENT' },
          include: {
            patient: { include: { user: { select: { firstName: true, lastName: true } } } },
          },
        },
      },
      orderBy: { number: 'asc' },
    });

    return reply.send({
      success: true,
      data: { beds },
    });
  });

  app.post('/:wardId/beds', {
    schema: createBedSchema,
    preHandler: [requirePermission('wards:write')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { wardId } = request.params as { wardId: string };
    const data = request.body;

    const ward = await prisma.ward.findUnique({ where: { id: wardId } });
    if (!ward) {
      return reply.status(404).send({
        success: false,
        error: 'WARD_NOT_FOUND',
        message: 'Ward not found',
      });
    }

    const existingBed = await prisma.bed.findUnique({
      where: { wardId_number: { wardId, number: data.number } },
    });

    if (existingBed) {
      return reply.status(409).send({
        success: false,
        error: 'BED_EXISTS',
        message: 'Bed with this number already exists in this ward',
      });
    }

    const bedId = `BED-${ward.wardId}-${data.number.padStart(3, '0')}`;

    const bed = await prisma.bed.create({
      data: {
        bedId,
        wardId,
        ...data,
      },
    });

    return reply.status(201).send({
      success: true,
      message: 'Bed created successfully',
      data: { bed },
    });
  });

  app.post('/:wardId/beds/bulk', {
    schema: bulkCreateBedsSchema,
    preHandler: [requirePermission('wards:write')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { wardId } = request.params as { wardId: string };
    const { startNumber, count, type, prefix } = request.body;

    const ward = await prisma.ward.findUnique({ where: { id: wardId } });
    if (!ward) {
      return reply.status(404).send({
        success: false,
        error: 'WARD_NOT_FOUND',
        message: 'Ward not found',
      });
    }

    const existingNumbers = await prisma.bed.findMany({
      where: { wardId },
      select: { number: true },
    });

    const existingSet = new Set(existingNumbers.map((b) => b.number));
    const bedsToCreate = [];

    for (let i = 0; i < count; i++) {
      const num = startNumber + i;
      const number = `${prefix || ''}${String(num).padStart(3, '0')}`;

      if (!existingSet.has(number)) {
        bedsToCreate.push({
          bedId: `BED-${ward.wardId}-${number}`,
          wardId,
          number,
          type,
          status: BedStatus.AVAILABLE,
        });
      }
    }

    if (bedsToCreate.length === 0) {
      return reply.status(400).send({
        success: false,
        error: 'NO_BEDS_CREATED',
        message: 'All bed numbers already exist',
      });
    }

    await prisma.bed.createMany({ data: bedsToCreate });

    return reply.status(201).send({
      success: true,
      message: `${bedsToCreate.length} beds created successfully`,
      data: { created: bedsToCreate.length },
    });
  });

  app.patch('/:wardId/beds/:bedId', {
    schema: updateBedSchema,
    preHandler: [requirePermission('wards:write')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { wardId, bedId } = request.params as { wardId: string; bedId: string };
    const data = request.body;

    const bed = await prisma.bed.findFirst({ where: { id: bedId, wardId } });
    if (!bed) {
      return reply.status(404).send({
        success: false,
        error: 'BED_NOT_FOUND',
        message: 'Bed not found',
      });
    }

    if (data.number && data.number !== bed.number) {
      const existing = await prisma.bed.findUnique({
        where: { wardId_number: { wardId, number: data.number } },
      });
      if (existing) {
        return reply.status(409).send({
          success: false,
          error: 'BED_NUMBER_EXISTS',
          message: 'Bed with this number already exists',
        });
      }
    }

    const updatedBed = await prisma.bed.update({
      where: { id: bedId },
      data,
    });

    return reply.send({
      success: true,
      message: 'Bed updated successfully',
      data: { bed: updatedBed },
    });
  });

  app.delete('/:wardId/beds/:bedId', {
    schema: z.object({ params: z.object({ wardId: z.string().uuid(), bedId: z.string().uuid() }) }),
    preHandler: [requireRole('SUPER_ADMIN', 'ADMIN')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { wardId, bedId } = request.params as { wardId: string; bedId: string };

    const bed = await prisma.bed.findFirst({ where: { id: bedId, wardId } });
    if (!bed) {
      return reply.status(404).send({
        success: false,
        error: 'BED_NOT_FOUND',
        message: 'Bed not found',
      });
    }

    if (bed.status === BedStatus.OCCUPIED) {
      return reply.status(400).send({
        success: false,
        error: 'BED_OCCUPIED',
        message: 'Cannot delete occupied bed',
      });
    }

    await prisma.bed.delete({ where: { id: bedId } });

    return reply.send({
      success: true,
      message: 'Bed deleted successfully',
    });
  });

  app.get('/stats/overview', {
    preHandler: [requirePermission('wards:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const [totalWards, totalBeds, occupiedBeds, availableBeds, byType, byFloor] = await Promise.all([
      prisma.ward.count({ where: { isActive: true } }),
      prisma.bed.count(),
      prisma.bed.count({ where: { status: BedStatus.OCCUPIED } }),
      prisma.bed.count({ where: { status: BedStatus.AVAILABLE } }),
      prisma.ward.groupBy({ by: ['type'], where: { isActive: true }, _count: true, _sum: { capacity: true } }),
      prisma.ward.groupBy({ by: ['floor'], where: { isActive: true }, _count: true, _sum: { capacity: true } }),
    ]);

    return reply.send({
      success: true,
      data: {
        totalWards,
        totalBeds,
        occupiedBeds,
        availableBeds,
        occupancyRate: totalBeds > 0 ? Math.round((occupiedBeds / totalBeds) * 100) : 0,
        byType: byType.reduce((acc, t) => ({ ...acc, [t.type]: { wards: t._count, capacity: t._sum.capacity || 0 } }), {}),
        byFloor: byFloor.reduce((acc, f) => ({ ...acc, [f.floor]: { wards: f._count, capacity: f._sum.capacity || 0 } }), {}),
      },
    });
  });
}