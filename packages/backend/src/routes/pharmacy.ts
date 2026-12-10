import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../database/prisma';
import { InventoryCategory, UserRole } from '@prisma/client';
import { requirePermission, requireRole, AuthenticatedRequest } from '../middleware/auth';
import { logger } from '../utils/logger';

const medicationQuerySchema = z.object({
  query: z.object({
    page: z.coerce.number().min(1).default(1),
    limit: z.coerce.number().min(1).max(100).default(20),
    search: z.string().optional(),
    category: z.string().optional(),
    isActive: z.coerce.boolean().optional(),
    requiresPrescription: z.coerce.boolean().optional(),
    sortBy: z.enum(['name', 'genericName', 'price', 'createdAt']).default('name'),
    sortOrder: z.enum(['asc', 'desc']).default('asc'),
  }),
});

const inventoryQuerySchema = z.object({
  query: z.object({
    page: z.coerce.number().min(1).default(1),
    limit: z.coerce.number().min(1).max(100).default(20),
    search: z.string().optional(),
    category: z.nativeEnum(InventoryCategory).optional(),
    lowStock: z.coerce.boolean().optional(),
    expiringSoon: z.coerce.boolean().optional(),
    sortBy: z.enum(['name', 'quantity', 'unitCost', 'expiryDate', 'createdAt']).default('name'),
    sortOrder: z.enum(['asc', 'desc']).default('asc'),
  }),
});

const createInventoryItemSchema = z.object({
  body: z.object({
    name: z.string().min(1).max(200),
    genericName: z.string().optional(),
    category: z.nativeEnum(InventoryCategory),
    subCategory: z.string().optional(),
    unit: z.string().min(1),
    description: z.string().optional(),
    specifications: z.record(z.unknown()).optional(),
    manufacturer: z.string().optional(),
    brand: z.string().optional(),
    model: z.string().optional(),
    unitCost: z.coerce.number().min(0),
    sellingPrice: z.coerce.number().min(0),
    taxRate: z.coerce.number().min(0).max(100).default(0),
    minimumStock: z.coerce.number().min(0).default(10),
    maximumStock: z.coerce.number().min(0).default(1000),
    reorderLevel: z.coerce.number().min(0).default(20),
    reorderQuantity: z.coerce.number().min(0).default(50),
    location: z.string().optional(),
    binLocation: z.string().optional(),
    isControlled: z.boolean().default(false),
    requiresColdChain: z.boolean().default(false),
    medicationId: z.string().uuid().optional(),
  }),
});

const updateInventoryItemSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    name: z.string().min(1).max(200).optional(),
    genericName: z.string().optional(),
    subCategory: z.string().optional(),
    unit: z.string().optional(),
    description: z.string().optional(),
    specifications: z.record(z.unknown()).optional(),
    manufacturer: z.string().optional(),
    brand: z.string().optional(),
    model: z.string().optional(),
    unitCost: z.coerce.number().min(0).optional(),
    sellingPrice: z.coerce.number().min(0).optional(),
    taxRate: z.coerce.number().min(0).max(100).optional(),
    minimumStock: z.coerce.number().min(0).optional(),
    maximumStock: z.coerce.number().min(0).optional(),
    reorderLevel: z.coerce.number().min(0).optional(),
    reorderQuantity: z.coerce.number().min(0).optional(),
    location: z.string().optional(),
    binLocation: z.string().optional(),
    isActive: z.boolean().optional(),
    isControlled: z.boolean().optional(),
    requiresColdChain: z.boolean().optional(),
  }),
});

const stockMovementSchema = z.object({
  body: z.object({
    itemId: z.string().uuid(),
    type: z.enum(['PURCHASE', 'SALE', 'TRANSFER_IN', 'TRANSFER_OUT', 'ADJUSTMENT', 'RETURN', 'EXPIRED', 'DAMAGED', 'CONSUMPTION']),
    quantity: z.coerce.number().int().min(1),
    unitCost: z.coerce.number().min(0),
    referenceId: z.string().optional(),
    referenceType: z.string().optional(),
    fromLocation: z.string().optional(),
    toLocation: z.string().optional(),
    batchNumber: z.string().optional(),
    expiryDate: z.string().datetime().optional(),
    notes: z.string().optional(),
  }),
});

const stockMovementQuerySchema = z.object({
  query: z.object({
    page: z.coerce.number().min(1).default(1),
    limit: z.coerce.number().min(1).max(100).default(20),
    itemId: z.string().uuid().optional(),
    type: z.enum(['PURCHASE', 'SALE', 'TRANSFER_IN', 'TRANSFER_OUT', 'ADJUSTMENT', 'RETURN', 'EXPIRED', 'DAMAGED', 'CONSUMPTION']).optional(),
    startDate: z.string().datetime().optional(),
    endDate: z.string().datetime().optional(),
  }),
});

const dispensingLogQuerySchema = z.object({
  query: z.object({
    page: z.coerce.number().min(1).default(1),
    limit: z.coerce.number().min(1).max(100).default(20),
    prescriptionId: z.string().uuid().optional(),
    pharmacistId: z.string().uuid().optional(),
    startDate: z.string().datetime().optional(),
    endDate: z.string().datetime().optional(),
  }),
});

const inventoryParamsSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
});

export async function pharmacyRoutes(app: FastifyInstance): Promise<void> {
  app.get('/medications', {
    schema: medicationQuerySchema,
    preHandler: [requirePermission('pharmacy:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { page, limit, search, category, isActive, requiresPrescription, sortBy, sortOrder } = request.query as any;

    const where: any = {};
    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { genericName: { contains: search, mode: 'insensitive' } },
        { brandName: { contains: search, mode: 'insensitive' } },
      ];
    }
    if (category) where.category = category;
    if (isActive !== undefined) where.isActive = isActive;
    if (requiresPrescription !== undefined) where.requiresPrescription = requiresPrescription;

    const [medications, total] = await Promise.all([
      prisma.medication.findMany({
        where,
        include: { inventoryItems: { select: { id: true, quantity: true } } },
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { [sortBy]: sortOrder },
      }),
      prisma.medication.count({ where }),
    ]);

    return reply.send({
      success: true,
      data: { medications, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } },
    });
  });

  app.get('/inventory', {
    schema: inventoryQuerySchema,
    preHandler: [requirePermission('inventory:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { page, limit, search, category, lowStock, expiringSoon, sortBy, sortOrder } = request.query as any;

    const where: any = { isActive: true };
    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { genericName: { contains: search, mode: 'insensitive' } },
        { itemId: { contains: search } },
      ];
    }
    if (category) where.category = category;

    if (lowStock) {
      where.quantity = { lte: prisma.inventoryItem.fields.minimumStock };
    }

    if (expiringSoon) {
      const thirtyDaysFromNow = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
      where.expiryDate = { lte: thirtyDaysFromNow, gt: new Date() };
    }

    const [items, total] = await Promise.all([
      prisma.inventoryItem.findMany({
        where,
        include: { medication: { select: { id: true, name: true, requiresPrescription: true } } },
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { [sortBy]: sortOrder },
      }),
      prisma.inventoryItem.count({ where }),
    ]);

    return reply.send({
      success: true,
      data: { items, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } },
    });
  });

  app.get('/inventory/low-stock', {
    preHandler: [requirePermission('inventory:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const items = await prisma.$queryRaw`
      SELECT i.*, m.name as medication_name
      FROM inventory_items i
      LEFT JOIN medications m ON i.medication_id = m.id
      WHERE i.is_active = true
      AND i.quantity <= i.minimum_stock
      ORDER BY (i.minimum_stock - i.quantity) DESC
      LIMIT 50
    `;

    return reply.send({
      success: true,
      data: { items },
    });
  });

  app.get('/inventory/expiring', {
    schema: {
      query: z.object({ days: z.coerce.number().min(1).max(365).default(30) }),
    },
    preHandler: [requirePermission('inventory:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { days } = request.query as any;
    const expiryDate = new Date(Date.now() + days * 24 * 60 * 60 * 1000);

    const items = await prisma.inventoryItem.findMany({
      where: {
        isActive: true,
        expiryDate: { lte: expiryDate, gt: new Date() },
      },
      include: { medication: { select: { name: true } } },
      orderBy: { expiryDate: 'asc' },
    });

    return reply.send({
      success: true,
      data: { items },
    });
  });

  app.get('/inventory/:id', {
    schema: inventoryParamsSchema,
    preHandler: [requirePermission('inventory:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id } = request.params as { id: string };

    const item = await prisma.inventoryItem.findUnique({
      where: { id },
      include: {
        medication: true,
        stockMovements: {
          orderBy: { createdAt: 'desc' },
          take: 20,
        },
        purchaseOrderItems: {
          include: { order: { select: { id: true, orderId: true, status: true, orderedAt: true } } },
          orderBy: { createdAt: 'desc' },
          take: 10,
        },
      },
    });

    if (!item) {
      return reply.status(404).send({
        success: false,
        error: 'ITEM_NOT_FOUND',
        message: 'Inventory item not found',
      });
    }

    return reply.send({
      success: true,
      data: { item },
    });
  });

  app.post('/inventory', {
    schema: createInventoryItemSchema,
    preHandler: [requirePermission('inventory:write')],
  }, async (request: AuthenticatedRequest, reply) => {
    const data = request.body;

    const itemId = `INV-${data.name.toUpperCase().replace(/\s+/g, '-').substring(0, 30)}-${Date.now().toString(36).toUpperCase()}`;

    const item = await prisma.inventoryItem.create({
      data: {
        itemId,
        ...data,
      },
    });

    await prisma.auditLog.create({
      data: {
        userId: request.user!.id,
        action: 'CREATE',
        resource: 'inventory_item',
        resourceId: item.id,
        newValues: { itemId, name: data.name, category: data.category },
        ipAddress: request.ip,
        userAgent: request.headers['user-agent'],
      },
    });

    return reply.status(201).send({
      success: true,
      message: 'Inventory item created successfully',
      data: { item },
    });
  });

  app.patch('/inventory/:id', {
    schema: updateInventoryItemSchema,
    preHandler: [requirePermission('inventory:write')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id } = request.params as { id: string };
    const data = request.body;

    const item = await prisma.inventoryItem.findUnique({ where: { id } });
    if (!item) {
      return reply.status(404).send({
        success: false,
        error: 'ITEM_NOT_FOUND',
        message: 'Inventory item not found',
      });
    }

    const updatedItem = await prisma.inventoryItem.update({
      where: { id },
      data,
    });

    await prisma.auditLog.create({
      data: {
        userId: request.user!.id,
        action: 'UPDATE',
        resource: 'inventory_item',
        resourceId: id,
        newValues: data,
        ipAddress: request.ip,
        userAgent: request.headers['user-agent'],
      },
    });

    return reply.send({
      success: true,
      message: 'Inventory item updated successfully',
      data: { item: updatedItem },
    });
  });

  app.delete('/inventory/:id', {
    schema: inventoryParamsSchema,
    preHandler: [requireRole('SUPER_ADMIN', 'ADMIN', 'INVENTORY_MANAGER')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id } = request.params as { id: string };

    await prisma.inventoryItem.update({
      where: { id },
      data: { isActive: false },
    });

    return reply.send({
      success: true,
      message: 'Inventory item deactivated',
    });
  });

  app.post('/stock-movements', {
    schema: stockMovementSchema,
    preHandler: [requirePermission('inventory:write')],
  }, async (request: AuthenticatedRequest, reply) => {
    const data = request.body;

    const item = await prisma.inventoryItem.findUnique({ where: { id: data.itemId } });
    if (!item) {
      return reply.status(404).send({
        success: false,
        error: 'ITEM_NOT_FOUND',
        message: 'Inventory item not found',
      });
    }

    const totalCost = data.quantity * data.unitCost;

    const movement = await prisma.$transaction(async (tx) => {
      const mov = await tx.stockMovement.create({
        data: {
          itemId: data.itemId,
          type: data.type,
          quantity: data.quantity,
          unitCost: data.unitCost,
          totalCost,
          referenceId: data.referenceId,
          referenceType: data.referenceType,
          fromLocation: data.fromLocation,
          toLocation: data.toLocation,
          batchNumber: data.batchNumber,
          expiryDate: data.expiryDate ? new Date(data.expiryDate) : null,
          performedById: request.user!.id,
          notes: data.notes,
        },
      });

      let qtyChange = 0;
      switch (data.type) {
        case 'PURCHASE':
        case 'TRANSFER_IN':
        case 'RETURN':
          qtyChange = data.quantity;
          break;
        case 'SALE':
        case 'TRANSFER_OUT':
        case 'CONSUMPTION':
        case 'EXPIRED':
        case 'DAMAGED':
          qtyChange = -data.quantity;
          break;
        case 'ADJUSTMENT':
          qtyChange = data.quantity;
          break;
      }

      if (qtyChange !== 0) {
        await tx.inventoryItem.update({
          where: { id: data.itemId },
          data: { quantity: { increment: qtyChange } },
        });
      }

      return mov;
    });

    return reply.status(201).send({
      success: true,
      message: 'Stock movement recorded successfully',
      data: { movement },
    });
  });

  app.get('/stock-movements', {
    schema: stockMovementQuerySchema,
    preHandler: [requirePermission('inventory:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { page, limit, itemId, type, startDate, endDate } = request.query as any;

    const where: any = {};
    if (itemId) where.itemId = itemId;
    if (type) where.type = type;
    if (startDate || endDate) {
      where.createdAt = {};
      if (startDate) where.createdAt.gte = new Date(startDate);
      if (endDate) where.createdAt.lte = new Date(endDate);
    }

    const [movements, total] = await Promise.all([
      prisma.stockMovement.findMany({
        where,
        include: {
          item: { select: { id: true, name: true, itemId: true, unit: true } },
        },
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),
      prisma.stockMovement.count({ where }),
    ]);

    return reply.send({
      success: true,
      data: { movements, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } },
    });
  });

  app.get('/dispensing-logs', {
    schema: dispensingLogQuerySchema,
    preHandler: [requirePermission('pharmacy:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { page, limit, prescriptionId, pharmacistId, startDate, endDate } = request.query as any;

    const where: any = {};
    if (prescriptionId) where.prescriptionId = prescriptionId;
    if (pharmacistId) where.pharmacistId = pharmacistId;
    if (startDate || endDate) {
      where.dispensedAt = {};
      if (startDate) where.dispensedAt.gte = new Date(startDate);
      if (endDate) where.dispensedAt.lte = new Date(endDate);
    }

    if (request.user?.role === UserRole.PHARMACIST) {
      const pharmacist = await prisma.pharmacist.findUnique({ where: { userId: request.user.id } });
      if (pharmacist) where.pharmacistId = pharmacist.id;
    }

    const [logs, total] = await Promise.all([
      prisma.dispensingLog.findMany({
        where,
        include: {
          prescription: { select: { id: true, prescriptionId: true, patient: { include: { user: { select: { firstName: true, lastName: true } } } } } },
          medication: { select: { id: true, name: true } },
          pharmacist: { include: { user: { select: { firstName: true, lastName: true } } } },
        },
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { dispensedAt: 'desc' },
      }),
      prisma.dispensingLog.count({ where }),
    ]);

    return reply.send({
      success: true,
      data: { logs, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } },
    });
  });

  app.get('/stats/overview', {
    preHandler: [requirePermission('pharmacy:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const [totalMedications, totalInventoryItems, lowStockItems, expiringItems, todayDispensing, inventoryValue] = await Promise.all([
      prisma.medication.count({ where: { isActive: true } }),
      prisma.inventoryItem.count({ where: { isActive: true } }),
      prisma.inventoryItem.count({ where: { isActive: true, quantity: { lte: prisma.inventoryItem.fields.minimumStock } } }),
      prisma.inventoryItem.count({
        where: { isActive: true, expiryDate: { lte: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000), gt: new Date() } },
      }),
      prisma.dispensingLog.count({
        where: { dispensedAt: { gte: new Date(new Date().setHours(0, 0, 0, 0)) } },
      }),
      prisma.inventoryItem.aggregate({
        where: { isActive: true },
        _sum: { sellingPrice: true },
      }),
    ]);

    return reply.send({
      success: true,
      data: {
        totalMedications,
        totalInventoryItems,
        lowStockItems,
        expiringItems,
        todayDispensing,
        inventoryValue: inventoryValue._sum.sellingPrice || 0,
      },
    });
  });
}