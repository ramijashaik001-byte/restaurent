import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../database/prisma';
import { InventoryCategory, StockMovementType, OrderStatus, UserRole } from '@prisma/client';
import { requirePermission, requireRole, AuthenticatedRequest } from '../middleware/auth';
import { logger } from '../utils/logger';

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
    serialNumber: z.string().optional(),
    batchNumber: z.string().optional(),
    expiryDate: z.string().datetime().optional(),
    minimumStock: z.coerce.number().min(0).default(10),
    maximumStock: z.coerce.number().min(0).default(1000),
    reorderLevel: z.coerce.number().min(0).default(20),
    reorderQuantity: z.coerce.number().min(0).default(50),
    unitCost: z.coerce.number().min(0),
    sellingPrice: z.coerce.number().min(0),
    taxRate: z.coerce.number().min(0).max(100).default(0),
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
    serialNumber: z.string().optional(),
    batchNumber: z.string().optional(),
    expiryDate: z.string().datetime().optional(),
    minimumStock: z.coerce.number().min(0).optional(),
    maximumStock: z.coerce.number().min(0).optional(),
    reorderLevel: z.coerce.number().min(0).optional(),
    reorderQuantity: z.coerce.number().min(0).optional(),
    unitCost: z.coerce.number().min(0).optional(),
    sellingPrice: z.coerce.number().min(0).optional(),
    taxRate: z.coerce.number().min(0).max(100).optional(),
    location: z.string().optional(),
    binLocation: z.string().optional(),
    isActive: z.boolean().optional(),
    isControlled: z.boolean().optional(),
    requiresColdChain: z.boolean().optional(),
  }),
});

const createStockMovementSchema = z.object({
  body: z.object({
    itemId: z.string().uuid(),
    type: z.nativeEnum(StockMovementType),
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
    type: z.nativeEnum(StockMovementType).optional(),
    startDate: z.string().datetime().optional(),
    endDate: z.string().datetime().optional(),
    sortBy: z.enum(['createdAt', 'type', 'quantity']).default('createdAt'),
    sortOrder: z.enum(['asc', 'desc']).default('desc'),
  }),
});

const createVendorSchema = z.object({
  body: z.object({
    name: z.string().min(1).max(200),
    contactPerson: z.string().optional(),
    phone: z.string().regex(/^\+?[1-9]\d{1,14}$/).optional(),
    email: z.string().email().optional(),
    address: z.string().optional(),
    city: z.string().optional(),
    state: z.string().optional(),
    postalCode: z.string().optional(),
    gstNumber: z.string().optional(),
    panNumber: z.string().optional(),
    bankDetails: z.record(z.unknown()).optional(),
    paymentTerms: z.coerce.number().min(0).default(30),
  }),
});

const updateVendorSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    name: z.string().min(1).max(200).optional(),
    contactPerson: z.string().optional(),
    phone: z.string().regex(/^\+?[1-9]\d{1,14}$/).optional(),
    email: z.string().email().optional(),
    address: z.string().optional(),
    city: z.string().optional(),
    state: z.string().optional(),
    postalCode: z.string().optional(),
    gstNumber: z.string().optional(),
    panNumber: z.string().optional(),
    bankDetails: z.record(z.unknown()).optional(),
    paymentTerms: z.coerce.number().min(0).optional(),
    isActive: z.boolean().optional(),
    rating: z.coerce.number().min(0).max(5).optional(),
  }),
});

const createPurchaseOrderSchema = z.object({
  body: z.object({
    vendorId: z.string().uuid(),
    managerId: z.string().uuid().optional(),
    expectedAt: z.string().datetime().optional(),
    notes: z.string().optional(),
    items: z.array(z.object({
      itemId: z.string().uuid(),
      quantity: z.coerce.number().min(1),
      unitCost: z.coerce.number().min(0),
      notes: z.string().optional(),
    })).min(1),
  }),
});

const updatePurchaseOrderSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    status: z.nativeEnum(OrderStatus).optional(),
    expectedAt: z.string().datetime().optional(),
    notes: z.string().optional(),
  }),
});

const receivePurchaseOrderSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    items: z.array(z.object({
      purchaseOrderItemId: z.string().uuid(),
      receivedQuantity: z.coerce.number().min(0),
      batchNumber: z.string().optional(),
      expiryDate: z.string().datetime().optional(),
      notes: z.string().optional(),
    })).min(1),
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
    isActive: z.coerce.boolean().optional(),
    sortBy: z.enum(['name', 'category', 'quantity', 'unitCost', 'expiryDate', 'createdAt']).default('name'),
    sortOrder: z.enum(['asc', 'desc']).default('asc'),
  }),
});

const vendorQuerySchema = z.object({
  query: z.object({
    page: z.coerce.number().min(1).default(1),
    limit: z.coerce.number().min(1).max(100).default(20),
    search: z.string().optional(),
    isActive: z.coerce.boolean().optional(),
  }),
});

const purchaseOrderQuerySchema = z.object({
  query: z.object({
    page: z.coerce.number().min(1).default(1),
    limit: z.coerce.number().min(1).max(100).default(20),
    vendorId: z.string().uuid().optional(),
    status: z.nativeEnum(OrderStatus).optional(),
    startDate: z.string().datetime().optional(),
    endDate: z.string().datetime().optional(),
  }),
});

const inventoryParamsSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
});

export async function inventoryRoutes(app: FastifyInstance): Promise<void> {
  app.get('/items', {
    schema: inventoryQuerySchema,
    preHandler: [requirePermission('inventory:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { page, limit, search, category, lowStock, expiringSoon, isActive, sortBy, sortOrder } = request.query as any;

    const where: any = {};
    if (isActive !== undefined) where.isActive = isActive;
    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { genericName: { contains: search, mode: 'insensitive' } },
        { itemId: { contains: search } },
        { batchNumber: { contains: search } },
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

  app.get('/items/low-stock', {
    preHandler: [requirePermission('inventory:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const items = await prisma.$queryRaw`
      SELECT i.*, m.name as medication_name
      FROM inventory_items i
      LEFT JOIN medications m ON i.medication_id = m.id
      WHERE i.is_active = true
      AND i.quantity <= i.minimum_stock
      ORDER BY (i.minimum_stock - i.quantity) DESC
      LIMIT 100
    `;

    return reply.send({
      success: true,
      data: { items },
    });
  });

  app.get('/items/expiring', {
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

  app.get('/items/:id', {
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
          take: 50,
        },
        purchaseOrderItems: {
          include: { order: { select: { id: true, orderId: true, status: true, orderedAt: true, vendor: { select: { name: true } } } } },
          orderBy: { createdAt: 'desc' },
          take: 20,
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

  app.post('/items', {
    schema: createInventoryItemSchema,
    preHandler: [requirePermission('inventory:write')],
  }, async (request: AuthenticatedRequest, reply) => {
    const data = request.body;

    const itemId = `INV-${data.name.toUpperCase().replace(/\s+/g, '-').substring(0, 30)}-${Date.now().toString(36).toUpperCase()}`;

    const item = await prisma.inventoryItem.create({
      data: {
        itemId,
        ...data,
        expiryDate: data.expiryDate ? new Date(data.expiryDate) : null,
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

  app.patch('/items/:id', {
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

    const updateData: any = { ...data };
    if (data.expiryDate) updateData.expiryDate = new Date(data.expiryDate);

    const updatedItem = await prisma.inventoryItem.update({
      where: { id },
      data: updateData,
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

  app.delete('/items/:id', {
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
    schema: createStockMovementSchema,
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
    const { page, limit, itemId, type, startDate, endDate, sortBy, sortOrder } = request.query as any;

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
        include: { item: { select: { id: true, name: true, itemId: true, unit: true } } },
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { [sortBy]: sortOrder },
      }),
      prisma.stockMovement.count({ where }),
    ]);

    return reply.send({
      success: true,
      data: { movements, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } },
    });
  });

  app.get('/vendors', {
    schema: vendorQuerySchema,
    preHandler: [requirePermission('inventory:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { page, limit, search, isActive } = request.query as any;

    const where: any = {};
    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { vendorId: { contains: search } },
      ];
    }
    if (isActive !== undefined) where.isActive = isActive;

    const [vendors, total] = await Promise.all([
      prisma.vendor.findMany({
        where,
        include: { _count: { select: { purchaseOrders: true } } },
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { name: 'asc' },
      }),
      prisma.vendor.count({ where }),
    ]);

    return reply.send({
      success: true,
      data: { vendors, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } },
    });
  });

  app.post('/vendors', {
    schema: createVendorSchema,
    preHandler: [requirePermission('inventory:write')],
  }, async (request: AuthenticatedRequest, reply) => {
    const data = request.body;

    const vendorId = `VEN-${data.name.toUpperCase().replace(/\s+/g, '-').substring(0, 20)}-${Date.now().toString(36).toUpperCase()}`;

    const vendor = await prisma.vendor.create({
      data: {
        vendorId,
        ...data,
      },
    });

    return reply.status(201).send({
      success: true,
      message: 'Vendor created successfully',
      data: { vendor },
    });
  });

  app.patch('/vendors/:id', {
    schema: updateVendorSchema,
    preHandler: [requirePermission('inventory:write')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id } = request.params as { id: string };
    const data = request.body;

    const vendor = await prisma.vendor.findUnique({ where: { id } });
    if (!vendor) {
      return reply.status(404).send({
        success: false,
        error: 'VENDOR_NOT_FOUND',
        message: 'Vendor not found',
      });
    }

    const updatedVendor = await prisma.vendor.update({
      where: { id },
      data,
    });

    return reply.send({
      success: true,
      message: 'Vendor updated successfully',
      data: { vendor: updatedVendor },
    });
  });

  app.get('/purchase-orders', {
    schema: purchaseOrderQuerySchema,
    preHandler: [requirePermission('inventory:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { page, limit, vendorId, status, startDate, endDate } = request.query as any;

    const where: any = {};
    if (vendorId) where.vendorId = vendorId;
    if (status) where.status = status;
    if (startDate || endDate) {
      where.orderedAt = {};
      if (startDate) where.orderedAt.gte = new Date(startDate);
      if (endDate) where.orderedAt.lte = new Date(endDate);
    }

    const [orders, total] = await Promise.all([
      prisma.purchaseOrder.findMany({
        where,
        include: {
          vendor: { select: { id: true, name: true, vendorId: true } },
          manager: { include: { user: { select: { firstName: true, lastName: true } } } },
          items: { include: { item: { select: { id: true, name: true, itemId: true } } } },
        },
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { orderedAt: 'desc' },
      }),
      prisma.purchaseOrder.count({ where }),
    ]);

    return reply.send({
      success: true,
      data: { orders, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } },
    });
  });

  app.post('/purchase-orders', {
    schema: createPurchaseOrderSchema,
    preHandler: [requirePermission('inventory:write')],
  }, async (request: AuthenticatedRequest, reply) => {
    const data = request.body;

    const vendor = await prisma.vendor.findUnique({ where: { id: data.vendorId } });
    if (!vendor) {
      return reply.status(404).send({
        success: false,
        error: 'VENDOR_NOT_FOUND',
        message: 'Vendor not found',
      });
    }

    let managerId = data.managerId;
    if (!managerId) {
      const manager = await prisma.inventoryManager.findFirst();
      if (manager) managerId = manager.id;
    }

    const subtotal = data.items.reduce((sum, item) => sum + item.quantity * item.unitCost, 0);
    const orderId = `PO-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;

    const order = await prisma.purchaseOrder.create({
      data: {
        orderId,
        vendorId: data.vendorId,
        managerId: managerId!,
        subtotal,
        totalAmount: subtotal,
        notes: data.notes,
        expectedAt: data.expectedAt ? new Date(data.expectedAt) : null,
        items: {
          create: data.items.map((item) => ({
            itemId: item.itemId,
            quantity: item.quantity,
            unitCost: item.unitCost,
            totalCost: item.quantity * item.unitCost,
            notes: item.notes,
          })),
        },
      },
      include: {
        vendor: { select: { id: true, name: true, vendorId: true } },
        items: { include: { item: { select: { id: true, name: true, itemId: true } } } },
      },
    });

    return reply.status(201).send({
      success: true,
      message: 'Purchase order created successfully',
      data: { order },
    });
  });

  app.patch('/purchase-orders/:id', {
    schema: updatePurchaseOrderSchema,
    preHandler: [requirePermission('inventory:write')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id } = request.params as { id: string };
    const data = request.body;

    const order = await prisma.purchaseOrder.findUnique({ where: { id } });
    if (!order) {
      return reply.status(404).send({
        success: false,
        error: 'ORDER_NOT_FOUND',
        message: 'Purchase order not found',
      });
    }

    const updateData: any = { ...data };
    if (data.expectedAt) updateData.expectedAt = new Date(data.expectedAt);

    const updatedOrder = await prisma.purchaseOrder.update({
      where: { id },
      data: updateData,
      include: { items: { include: { item: true } } },
    });

    return reply.send({
      success: true,
      message: 'Purchase order updated successfully',
      data: { order: updatedOrder },
    });
  });

  app.post('/purchase-orders/:id/receive', {
    schema: receivePurchaseOrderSchema,
    preHandler: [requirePermission('inventory:write')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id } = request.params as { id: string };
    const { items } = request.body;

    const order = await prisma.purchaseOrder.findUnique({
      where: { id },
      include: { items: true },
    });

    if (!order) {
      return reply.status(404).send({
        success: false,
        error: 'ORDER_NOT_FOUND',
        message: 'Purchase order not found',
      });
    }

    if (order.status === OrderStatus.CANCELLED) {
      return reply.status(400).send({
        success: false,
        error: 'ORDER_CANCELLED',
        message: 'Cannot receive cancelled order',
      });
    }

    const result = await prisma.$transaction(async (tx) => {
      const receivedItems = [];
      for (const item of items) {
        const poItem = await tx.purchaseOrderItem.findUnique({
          where: { id: item.purchaseOrderItemId },
        });

        if (!poItem || poItem.orderId !== id) {
          throw new Error(`Invalid item for this purchase order`);
        }

        const receivedQty = await tx.purchaseOrderItem.update({
          where: { id: item.purchaseOrderItemId },
          data: { receivedQuantity: { increment: item.receivedQuantity } },
        });

        // Create stock movement
        if (item.receivedQuantity > 0) {
          await tx.stockMovement.create({
            data: {
              itemId: poItem.itemId,
              type: 'PURCHASE',
              quantity: item.receivedQuantity,
              unitCost: poItem.unitCost,
              totalCost: item.receivedQuantity * poItem.unitCost,
              referenceId: id,
              referenceType: 'PURCHASE_ORDER',
              batchNumber: item.batchNumber,
              expiryDate: item.expiryDate ? new Date(item.expiryDate) : null,
              performedById: request.user!.id,
              notes: item.notes,
            },
          });

          await tx.inventoryItem.update({
            where: { id: poItem.itemId },
            data: { quantity: { increment: item.receivedQuantity } },
          });
        }

        receivedItems.push(receivedQty);
      }

      // Check if fully received
      const updatedOrder = await tx.purchaseOrder.findUnique({
        where: { id },
        include: { items: true },
      });

      const fullyReceived = updatedOrder!.items.every((i) => i.receivedQuantity >= i.quantity);
      if (fullyReceived) {
        await tx.purchaseOrder.update({
          where: { id },
          data: { status: OrderStatus.COMPLETED, receivedAt: new Date() },
        });
      } else if (updatedOrder!.items.some((i) => i.receivedQuantity > 0)) {
        await tx.purchaseOrder.update({
          where: { id },
          data: { status: OrderStatus.IN_PROGRESS },
        });
      }

      return receivedItems;
    });

    return reply.send({
      success: true,
      message: 'Items received successfully',
      data: { receivedItems: result },
    });
  });

  app.get('/stats/overview', {
    preHandler: [requirePermission('inventory:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const [totalItems, lowStockItems, expiringItems, outOfStockItems, totalValue, pendingOrders, byCategory] = await Promise.all([
      prisma.inventoryItem.count({ where: { isActive: true } }),
      prisma.inventoryItem.count({ where: { isActive: true, quantity: { lte: prisma.inventoryItem.fields.minimumStock } } }),
      prisma.inventoryItem.count({
        where: { isActive: true, expiryDate: { lte: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000), gt: new Date() } },
      }),
      prisma.inventoryItem.count({ where: { isActive: true, quantity: { lte: 0 } } }),
      prisma.inventoryItem.aggregate({
        where: { isActive: true },
        _sum: { sellingPrice: true },
      }),
      prisma.purchaseOrder.count({ where: { status: { in: [OrderStatus.PENDING, OrderStatus.APPROVED, OrderStatus.IN_PROGRESS] } } }),
      prisma.inventoryItem.groupBy({ by: ['category'], _count: true, _sum: { quantity: true } }),
    ]);

    return reply.send({
      success: true,
      data: {
        totalItems,
        lowStockItems,
        expiringItems,
        outOfStockItems,
        totalValue: totalValue._sum.sellingPrice || 0,
        pendingOrders,
        byCategory: byCategory.reduce((acc, c) => ({ ...acc, [c.category]: { count: c._count, totalQuantity: c._sum.quantity || 0 } }), {}),
      },
    });
  });
}