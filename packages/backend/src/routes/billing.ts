import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../database/prisma';
import { BillingStatus, PaymentMethod, UserRole } from '@prisma/client';
import { requirePermission, requireRole, AuthenticatedRequest } from '../middleware/auth';
import { logger } from '../utils/logger';

const createBillSchema = z.object({
  body: z.object({
    patientId: z.string().uuid(),
    admissionId: z.string().uuid().optional(),
    appointmentId: z.string().uuid().optional(),
    billingOfficerId: z.string().uuid().optional(),
    dueDate: z.string().datetime().optional(),
    notes: z.string().optional(),
    items: z.array(z.object({
      description: z.string().min(1),
      category: z.string().min(1),
      quantity: z.coerce.number().min(1).default(1),
      unitPrice: z.coerce.number().min(0),
      taxRate: z.coerce.number().min(0).max(100).default(0),
      discount: z.coerce.number().min(0).default(0),
      referenceId: z.string().optional(),
      referenceType: z.string().optional(),
    })).min(1),
  }),
});

const updateBillSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    dueDate: z.string().datetime().optional(),
    notes: z.string().optional(),
    status: z.nativeEnum(BillingStatus).optional(),
  }),
});

const addBillItemSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    description: z.string().min(1),
    category: z.string().min(1),
    quantity: z.coerce.number().min(1).default(1),
    unitPrice: z.coerce.number().min(0),
    taxRate: z.coerce.number().min(0).max(100).default(0),
    discount: z.coerce.number().min(0).default(0),
    referenceId: z.string().optional(),
    referenceType: z.string().optional(),
  }),
});

const createPaymentSchema = z.object({
  params: z.object({ billId: z.string().uuid() }),
  body: z.object({
    amount: z.coerce.number().min(0.01),
    method: z.nativeEnum(PaymentMethod),
    transactionId: z.string().optional(),
    referenceNumber: z.string().optional(),
    notes: z.string().optional(),
  }),
});

const billQuerySchema = z.object({
  query: z.object({
    page: z.coerce.number().min(1).default(1),
    limit: z.coerce.number().min(1).max(100).default(20),
    patientId: z.string().uuid().optional(),
    admissionId: z.string().uuid().optional(),
    appointmentId: z.string().uuid().optional(),
    status: z.nativeEnum(BillingStatus).optional(),
    startDate: z.string().datetime().optional(),
    endDate: z.string().datetime().optional(),
    sortBy: z.enum(['generatedAt', 'dueDate', 'totalAmount', 'balanceAmount']).default('generatedAt'),
    sortOrder: z.enum(['asc', 'desc']).default('desc'),
  }),
});

const billParamsSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
});

export async function billingRoutes(app: FastifyInstance): Promise<void> {
  app.get('/', {
    schema: billQuerySchema,
    preHandler: [requirePermission('billing:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { page, limit, patientId, admissionId, appointmentId, status, startDate, endDate, sortBy, sortOrder } = request.query as any;

    const where: any = {};
    if (patientId) where.patientId = patientId;
    if (admissionId) where.admissionId = admissionId;
    if (appointmentId) where.appointmentId = appointmentId;
    if (status) where.status = status;
    if (startDate || endDate) {
      where.generatedAt = {};
      if (startDate) where.generatedAt.gte = new Date(startDate);
      if (endDate) where.generatedAt.lte = new Date(endDate);
    }

    if (request.user?.role === UserRole.PATIENT) {
      const patient = await prisma.patient.findUnique({ where: { userId: request.user.id } });
      if (patient) where.patientId = patient.id;
    }

    const [bills, total] = await Promise.all([
      prisma.bill.findMany({
        where,
        include: {
          patient: { include: { user: { select: { id: true, firstName: true, lastName: true, phone: true, email: true } } } },
          admission: { select: { id: true, admissionId: true } },
          appointment: { select: { id: true, appointmentId: true, scheduledAt: true } },
          billingOfficer: { include: { user: { select: { firstName: true, lastName: true } } } },
          items: true,
          payments: { orderBy: { paidAt: 'desc' } },
        },
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { [sortBy]: sortOrder },
      }),
      prisma.bill.count({ where }),
    ]);

    return reply.send({
      success: true,
      data: { bills, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } },
    });
  });

  app.get('/pending', {
    preHandler: [requirePermission('billing:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const bills = await prisma.bill.findMany({
      where: { status: { in: [BillingStatus.PENDING, BillingStatus.PARTIAL, BillingStatus.OVERDUE] } },
      include: {
        patient: { include: { user: { select: { firstName: true, lastName: true, phone: true, email: true } } } },
        items: true,
        payments: { orderBy: { paidAt: 'desc' } },
      },
      orderBy: { dueDate: 'asc' },
      take: 100,
    });

    return reply.send({
      success: true,
      data: { bills },
    });
  });

  app.get('/overdue', {
    preHandler: [requirePermission('billing:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const bills = await prisma.bill.findMany({
      where: { status: { in: [BillingStatus.OVERDUE] } },
      include: {
        patient: { include: { user: { select: { firstName: true, lastName: true, phone: true, email: true } } } },
        items: true,
        payments: { orderBy: { paidAt: 'desc' } },
      },
      orderBy: { dueDate: 'asc' },
    });

    return reply.send({
      success: true,
      data: { bills },
    });
  });

  app.get('/:id', {
    schema: billParamsSchema,
    preHandler: [requirePermission('billing:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id } = request.params as { id: string };

    const bill = await prisma.bill.findUnique({
      where: { id },
      include: {
        patient: { include: { user: true } },
        admission: { select: { id: true, admissionId: true } },
        appointment: { select: { id: true, appointmentId: true, scheduledAt: true } },
        billingOfficer: { include: { user: { select: { firstName: true, lastName: true } } } },
        items: true,
        payments: { orderBy: { paidAt: 'desc' } },
      },
    });

    if (!bill) {
      return reply.status(404).send({
        success: false,
        error: 'BILL_NOT_FOUND',
        message: 'Bill not found',
      });
    }

    return reply.send({
      success: true,
      data: { bill },
    });
  });

  app.post('/', {
    schema: createBillSchema,
    preHandler: [requirePermission('billing:write')],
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

    let billingOfficerId = data.billingOfficerId;
    if (!billingOfficerId) {
      const officer = await prisma.billingOfficer.findFirst();
      if (officer) billingOfficerId = officer.id;
    }

    const billId = `BILL-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;

    const subtotal = data.items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);
    const taxAmount = data.items.reduce((sum, item) => sum + (item.quantity * item.unitPrice * item.taxRate / 100), 0);
    const discountAmount = data.items.reduce((sum, item) => sum + item.discount, 0);
    const totalAmount = subtotal + taxAmount - discountAmount;

    const bill = await prisma.bill.create({
      data: {
        billId,
        patientId: data.patientId,
        admissionId: data.admissionId,
        appointmentId: data.appointmentId,
        billingOfficerId,
        dueDate: data.dueDate ? new Date(data.dueDate) : null,
        notes: data.notes,
        subtotal,
        taxAmount,
        discountAmount,
        totalAmount,
        balanceAmount: totalAmount,
        items: {
          create: data.items.map((item) => ({
            description: item.description,
            category: item.category,
            quantity: item.quantity,
            unitPrice: item.unitPrice,
            totalPrice: item.quantity * item.unitPrice,
            taxRate: item.taxRate,
            taxAmount: item.quantity * item.unitPrice * item.taxRate / 100,
            discount: item.discount,
            referenceId: item.referenceId,
            referenceType: item.referenceType,
          })),
        },
      },
      include: {
        patient: { include: { user: { select: { firstName: true, lastName: true, phone: true, email: true } } } },
        items: true,
      },
    });

    await prisma.auditLog.create({
      data: {
        userId: request.user!.id,
        action: 'CREATE',
        resource: 'bill',
        resourceId: bill.id,
        newValues: { billId, patientId: data.patientId, totalAmount },
        ipAddress: request.ip,
        userAgent: request.headers['user-agent'],
      },
    });

    return reply.status(201).send({
      success: true,
      message: 'Bill created successfully',
      data: { bill },
    });
  });

  app.patch('/:id', {
    schema: updateBillSchema,
    preHandler: [requirePermission('billing:write')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id } = request.params as { id: string };
    const data = request.body;

    const bill = await prisma.bill.findUnique({ where: { id } });
    if (!bill) {
      return reply.status(404).send({
        success: false,
        error: 'BILL_NOT_FOUND',
        message: 'Bill not found',
      });
    }

    const updatedBill = await prisma.bill.update({
      where: { id },
      data: {
        ...data,
        dueDate: data.dueDate ? new Date(data.dueDate) : undefined,
      },
      include: { items: true, payments: true },
    });

    return reply.send({
      success: true,
      message: 'Bill updated successfully',
      data: { bill: updatedBill },
    });
  });

  app.post('/:id/items', {
    schema: addBillItemSchema,
    preHandler: [requirePermission('billing:write')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id } = request.params as { id: string };
    const data = request.body;

    const bill = await prisma.bill.findUnique({ where: { id } });
    if (!bill) {
      return reply.status(404).send({
        success: false,
        error: 'BILL_NOT_FOUND',
        message: 'Bill not found',
      });
    }

    if (bill.status === BillingStatus.PAID || bill.status === BillingStatus.CANCELLED) {
      return reply.status(400).send({
        success: false,
        error: 'INVALID_STATUS',
        message: 'Cannot add items to paid or cancelled bill',
      });
    }

    const totalPrice = data.quantity * data.unitPrice;
    const taxAmount = totalPrice * data.taxRate / 100;

    const item = await prisma.$transaction(async (tx) => {
      const newItem = await tx.billItem.create({
        data: {
          billId: id,
          description: data.description,
          category: data.category,
          quantity: data.quantity,
          unitPrice: data.unitPrice,
          totalPrice,
          taxRate: data.taxRate,
          taxAmount,
          discount: data.discount,
          referenceId: data.referenceId,
          referenceType: data.referenceType,
        },
      });

      await tx.bill.update({
        where: { id },
        data: {
          subtotal: { increment: totalPrice },
          taxAmount: { increment: taxAmount },
          discountAmount: { increment: data.discount },
          totalAmount: { increment: totalPrice + taxAmount - data.discount },
          balanceAmount: { increment: totalPrice + taxAmount - data.discount },
        },
      });

      return newItem;
    });

    return reply.status(201).send({
      success: true,
      message: 'Bill item added successfully',
      data: { item },
    });
  });

  app.post('/:billId/payments', {
    schema: createPaymentSchema,
    preHandler: [requirePermission('billing:write')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { billId } = request.params as { billId: string };
    const data = request.body;

    const bill = await prisma.bill.findUnique({ where: { id: billId } });
    if (!bill) {
      return reply.status(404).send({
        success: false,
        error: 'BILL_NOT_FOUND',
        message: 'Bill not found',
      });
    }

    if (bill.status === BillingStatus.PAID) {
      return reply.status(400).send({
        success: false,
        error: 'ALREADY_PAID',
        message: 'Bill is already fully paid',
      });
    }

    if (data.amount > bill.balanceAmount) {
      return reply.status(400).send({
        success: false,
        error: 'AMOUNT_EXCEEDS_BALANCE',
        message: `Payment amount exceeds balance of ${bill.balanceAmount}`,
      });
    }

    const paymentId = `PAY-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;

    const payment = await prisma.$transaction(async (tx) => {
      const pay = await tx.payment.create({
        data: {
          paymentId,
          billId,
          patientId: bill.patientId,
          amount: data.amount,
          method: data.method,
          transactionId: data.transactionId,
          referenceNumber: data.referenceNumber,
          notes: data.notes,
        },
      });

      const newPaidAmount = bill.paidAmount + data.amount;
      const newBalanceAmount = bill.totalAmount - newPaidAmount;
      let newStatus = bill.status;

      if (newBalanceAmount <= 0) {
        newStatus = BillingStatus.PAID;
      } else if (newPaidAmount > 0) {
        newStatus = BillingStatus.PARTIAL;
      }

      await tx.bill.update({
        where: { id: billId },
        data: {
          paidAmount: newPaidAmount,
          balanceAmount: Math.max(0, newBalanceAmount),
          status: newStatus,
          paidAt: newStatus === BillingStatus.PAID ? new Date() : undefined,
        },
      });

      return pay;
    });

    await prisma.auditLog.create({
      data: {
        userId: request.user!.id,
        action: 'CREATE',
        resource: 'payment',
        resourceId: payment.id,
        newValues: { paymentId, billId, amount: data.amount, method: data.method },
        ipAddress: request.ip,
        userAgent: request.headers['user-agent'],
      },
    });

    return reply.status(201).send({
      success: true,
      message: 'Payment recorded successfully',
      data: { payment },
    });
  });

  app.get('/:id/payments', {
    schema: billParamsSchema,
    preHandler: [requirePermission('billing:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id } = request.params as { id: string };

    const payments = await prisma.payment.findMany({
      where: { billId: id },
      orderBy: { paidAt: 'desc' },
    });

    return reply.send({
      success: true,
      data: { payments },
    });
  });

  app.delete('/:id', {
    schema: billParamsSchema,
    preHandler: [requireRole('SUPER_ADMIN', 'ADMIN')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id } = request.params as { id: string };

    const bill = await prisma.bill.findUnique({ where: { id } });
    if (!bill) {
      return reply.status(404).send({
        success: false,
        error: 'BILL_NOT_FOUND',
        message: 'Bill not found',
      });
    }

    if (bill.status === BillingStatus.PAID) {
      return reply.status(400).send({
        success: false,
        error: 'CANNOT_DELETE_PAID_BILL',
        message: 'Cannot delete a paid bill',
      });
    }

    await prisma.bill.update({
      where: { id },
      data: { status: BillingStatus.CANCELLED },
    });

    return reply.send({
      success: true,
      message: 'Bill cancelled successfully',
    });
  });

  app.get('/stats/overview', {
    preHandler: [requirePermission('billing:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const today = new Date();
    const startOfDay = new Date(today.setHours(0, 0, 0, 0));
    const startOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);

    const [totalBills, pendingBills, overdueBills, paidBills, monthlyRevenue, byStatus] = await Promise.all([
      prisma.bill.count(),
      prisma.bill.count({ where: { status: BillingStatus.PENDING } }),
      prisma.bill.count({ where: { status: BillingStatus.OVERDUE } }),
      prisma.bill.count({ where: { status: BillingStatus.PAID } }),
      prisma.payment.aggregate({
        where: { paidAt: { gte: startOfMonth } },
        _sum: { amount: true },
      }),
      prisma.bill.groupBy({ by: ['status'], _count: true, _sum: { totalAmount: true } }),
    ]);

    return reply.send({
      success: true,
      data: {
        totalBills,
        pendingBills,
        overdueBills,
        paidBills,
        monthlyRevenue: monthlyRevenue._sum.amount || 0,
        byStatus: byStatus.reduce((acc, s) => ({ ...acc, [s.status]: { count: s._count, total: s._sum.totalAmount || 0 } }), {}),
      },
    });
  });
}