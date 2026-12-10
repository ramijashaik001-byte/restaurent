import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../database/prisma';
import { InsuranceClaimStatus, UserRole } from '@prisma/client';
import { requirePermission, requireRole, AuthenticatedRequest } from '../middleware/auth';
import { logger } from '../utils/logger';

const createInsuranceProviderSchema = z.object({
  body: z.object({
    name: z.string().min(1).max(200),
    code: z.string().min(1).max(20),
    contactPerson: z.string().optional(),
    phone: z.string().regex(/^\+?[1-9]\d{1,14}$/).optional(),
    email: z.string().email().optional(),
    address: z.string().optional(),
    city: z.string().optional(),
    state: z.string().optional(),
    postalCode: z.string().optional(),
    website: z.string().url().optional(),
  }),
});

const updateInsuranceProviderSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    name: z.string().min(1).max(200).optional(),
    code: z.string().min(1).max(20).optional(),
    contactPerson: z.string().optional(),
    phone: z.string().regex(/^\+?[1-9]\d{1,14}$/).optional(),
    email: z.string().email().optional(),
    address: z.string().optional(),
    city: z.string().optional(),
    state: z.string().optional(),
    postalCode: z.string().optional(),
    website: z.string().url().optional(),
    isActive: z.boolean().optional(),
  }),
});

const createInsurancePolicySchema = z.object({
  body: z.object({
    providerId: z.string().uuid(),
    name: z.string().min(1).max(200),
    type: z.string().min(1),
    coverageDetails: z.record(z.unknown()).optional(),
    maxCoverage: z.coerce.number().min(0),
    copayPercentage: z.coerce.number().min(0).max(100),
    deductible: z.coerce.number().min(0),
    effectiveFrom: z.string().datetime(),
    effectiveTo: z.string().datetime(),
  }),
});

const createInsuranceClaimSchema = z.object({
  body: z.object({
    patientId: z.string().uuid(),
    providerId: z.string().uuid(),
    policyId: z.string().uuid().optional(),
    billId: z.string().uuid(),
    claimAmount: z.coerce.number().min(0),
    documents: z.array(z.object({
      type: z.string(),
      url: z.string().url(),
      description: z.string().optional(),
    })).optional(),
    notes: z.string().optional(),
  }),
});

const updateInsuranceClaimSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    status: z.nativeEnum(InsuranceClaimStatus).optional(),
    approvedAmount: z.coerce.number().min(0).optional(),
    denialReason: z.string().optional(),
    notes: z.string().optional(),
    documents: z.array(z.object({
      type: z.string(),
      url: z.string().url(),
      description: z.string().optional(),
    })).optional(),
  }),
});

const insuranceProviderQuerySchema = z.object({
  query: z.object({
    page: z.coerce.number().min(1).default(1),
    limit: z.coerce.number().min(1).max(100).default(20),
    search: z.string().optional(),
    isActive: z.coerce.boolean().optional(),
  }),
});

const insuranceClaimQuerySchema = z.object({
  query: z.object({
    page: z.coerce.number().min(1).default(1),
    limit: z.coerce.number().min(1).max(100).default(20),
    patientId: z.string().uuid().optional(),
    providerId: z.string().uuid().optional(),
    status: z.nativeEnum(InsuranceClaimStatus).optional(),
    startDate: z.string().datetime().optional(),
    endDate: z.string().datetime().optional(),
    sortBy: z.enum(['submittedAt', 'processedAt', 'paidAt', 'createdAt']).default('submittedAt'),
    sortOrder: z.enum(['asc', 'desc']).default('desc'),
  }),
});

const insuranceParamsSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
});

export async function insuranceRoutes(app: FastifyInstance): Promise<void> {
  app.get('/providers', {
    schema: insuranceProviderQuerySchema,
    preHandler: [requirePermission('insurance:read')],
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

    const [providers, total] = await Promise.all([
      prisma.insuranceProvider.findMany({
        where,
        include: {
          _count: { select: { claims: true, policies: true } },
        },
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { name: 'asc' },
      }),
      prisma.insuranceProvider.count({ where }),
    ]);

    return reply.send({
      success: true,
      data: { providers, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } },
    });
  });

  app.post('/providers', {
    schema: createInsuranceProviderSchema,
    preHandler: [requirePermission('insurance:write')],
  }, async (request: AuthenticatedRequest, reply) => {
    const data = request.body;

    const existingProvider = await prisma.insuranceProvider.findUnique({ where: { code: data.code } });
    if (existingProvider) {
      return reply.status(409).send({
        success: false,
        error: 'PROVIDER_CODE_EXISTS',
        message: 'Provider code already exists',
      });
    }

    const providerId = `INS-${data.code.toUpperCase()}`;

    const provider = await prisma.insuranceProvider.create({
      data: {
        providerId,
        ...data,
      },
    });

    return reply.status(201).send({
      success: true,
      message: 'Insurance provider created successfully',
      data: { provider },
    });
  });

  app.patch('/providers/:id', {
    schema: updateInsuranceProviderSchema,
    preHandler: [requirePermission('insurance:write')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id } = request.params as { id: string };
    const data = request.body;

    const provider = await prisma.insuranceProvider.findUnique({ where: { id } });
    if (!provider) {
      return reply.status(404).send({
        success: false,
        error: 'PROVIDER_NOT_FOUND',
        message: 'Insurance provider not found',
      });
    }

    if (data.code && data.code !== provider.code) {
      const existing = await prisma.insuranceProvider.findUnique({ where: { code: data.code } });
      if (existing) {
        return reply.status(409).send({
          success: false,
          error: 'PROVIDER_CODE_EXISTS',
          message: 'Provider code already exists',
        });
      }
    }

    const updatedProvider = await prisma.insuranceProvider.update({
      where: { id },
      data,
    });

    return reply.send({
      success: true,
      message: 'Insurance provider updated successfully',
      data: { provider: updatedProvider },
    });
  });

  app.get('/providers/:id', {
    schema: insuranceParamsSchema,
    preHandler: [requirePermission('insurance:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id } = request.params as { id: string };

    const provider = await prisma.insuranceProvider.findUnique({
      where: { id },
      include: {
        policies: { where: { isActive: true } },
        claims: { take: 10, orderBy: { submittedAt: 'desc' } },
      },
    });

    if (!provider) {
      return reply.status(404).send({
        success: false,
        error: 'PROVIDER_NOT_FOUND',
        message: 'Insurance provider not found',
      });
    }

    return reply.send({
      success: true,
      data: { provider },
    });
  });

  app.get('/policies', {
    schema: {
      query: z.object({
        page: z.coerce.number().min(1).default(1),
        limit: z.coerce.number().min(1).max(100).default(20),
        providerId: z.string().uuid().optional(),
        isActive: z.coerce.boolean().optional(),
      }),
    },
    preHandler: [requirePermission('insurance:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { page, limit, providerId, isActive } = request.query as any;

    const where: any = {};
    if (providerId) where.providerId = providerId;
    if (isActive !== undefined) where.isActive = isActive;

    const [policies, total] = await Promise.all([
      prisma.insurancePolicy.findMany({
        where,
        include: { provider: { select: { id: true, name: true, code: true } } },
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { name: 'asc' },
      }),
      prisma.insurancePolicy.count({ where }),
    ]);

    return reply.send({
      success: true,
      data: { policies, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } },
    });
  });

  app.post('/policies', {
    schema: createInsurancePolicySchema,
    preHandler: [requirePermission('insurance:write')],
  }, async (request: AuthenticatedRequest, reply) => {
    const data = request.body;

    const provider = await prisma.insuranceProvider.findUnique({ where: { id: data.providerId } });
    if (!provider) {
      return reply.status(404).send({
        success: false,
        error: 'PROVIDER_NOT_FOUND',
        message: 'Insurance provider not found',
      });
    }

    const policyId = `POL-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;

    const policy = await prisma.insurancePolicy.create({
      data: {
        policyId,
        ...data,
        effectiveFrom: new Date(data.effectiveFrom),
        effectiveTo: new Date(data.effectiveTo),
      },
    });

    return reply.status(201).send({
      success: true,
      message: 'Insurance policy created successfully',
      data: { policy },
    });
  });

  app.get('/claims', {
    schema: insuranceClaimQuerySchema,
    preHandler: [requirePermission('insurance:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { page, limit, patientId, providerId, status, startDate, endDate, sortBy, sortOrder } = request.query as any;

    const where: any = {};
    if (patientId) where.patientId = patientId;
    if (providerId) where.providerId = providerId;
    if (status) where.status = status;
    if (startDate || endDate) {
      where.submittedAt = {};
      if (startDate) where.submittedAt.gte = new Date(startDate);
      if (endDate) where.submittedAt.lte = new Date(endDate);
    }

    if (request.user?.role === UserRole.PATIENT) {
      const patient = await prisma.patient.findUnique({ where: { userId: request.user.id } });
      if (patient) where.patientId = patient.id;
    }
    if (request.user?.role === UserRole.INSURANCE_PROVIDER) {
      // Insurance providers see their own claims
      // where.providerId = // would need to map user to provider
    }

    const [claims, total] = await Promise.all([
      prisma.insuranceClaim.findMany({
        where,
        include: {
          patient: { include: { user: { select: { id: true, firstName: true, lastName: true, phone: true, email: true } } } },
          provider: { select: { id: true, name: true, code: true } },
          policy: { select: { id: true, name: true, policyId: true } },
          bill: { select: { id: true, billId: true, totalAmount: true, balanceAmount: true } },
        },
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { [sortBy]: sortOrder },
      }),
      prisma.insuranceClaim.count({ where }),
    ]);

    return reply.send({
      success: true,
      data: { claims, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } },
    });
  });

  app.post('/claims', {
    schema: createInsuranceClaimSchema,
    preHandler: [requirePermission('insurance:write')],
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

    const provider = await prisma.insuranceProvider.findUnique({ where: { id: data.providerId } });
    if (!provider) {
      return reply.status(404).send({
        success: false,
        error: 'PROVIDER_NOT_FOUND',
        message: 'Insurance provider not found',
      });
    }

    const bill = await prisma.bill.findUnique({ where: { id: data.billId } });
    if (!bill) {
      return reply.status(404).send({
        success: false,
        error: 'BILL_NOT_FOUND',
        message: 'Bill not found',
      });
    }

    if (bill.patientId !== data.patientId) {
      return reply.status(400).send({
        success: false,
        error: 'BILL_PATIENT_MISMATCH',
        message: 'Bill does not belong to the specified patient',
      });
    }

    const claimId = `CLM-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;

    const claim = await prisma.insuranceClaim.create({
      data: {
        claimId,
        patientId: data.patientId,
        providerId: data.providerId,
        policyId: data.policyId,
        billId: data.billId,
        claimAmount: data.claimAmount,
        documents: data.documents,
        notes: data.notes,
      },
      include: {
        patient: { include: { user: { select: { firstName: true, lastName: true, phone: true, email: true } } } },
        provider: { select: { id: true, name: true, code: true } },
        policy: { select: { id: true, name: true } },
        bill: { select: { id: true, billId: true, totalAmount: true } },
      },
    });

    await prisma.auditLog.create({
      data: {
        userId: request.user!.id,
        action: 'CREATE',
        resource: 'insurance_claim',
        resourceId: claim.id,
        newValues: { claimId, patientId: data.patientId, providerId: data.providerId, claimAmount: data.claimAmount },
        ipAddress: request.ip,
        userAgent: request.headers['user-agent'],
      },
    });

    return reply.status(201).send({
      success: true,
      message: 'Insurance claim submitted successfully',
      data: { claim },
    });
  });

  app.get('/claims/:id', {
    schema: insuranceParamsSchema,
    preHandler: [requirePermission('insurance:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id } = request.params as { id: string };

    const claim = await prisma.insuranceClaim.findUnique({
      where: { id },
      include: {
        patient: { include: { user: true } },
        provider: true,
        policy: true,
        bill: { include: { items: true, payments: true } },
      },
    });

    if (!claim) {
      return reply.status(404).send({
        success: false,
        error: 'CLAIM_NOT_FOUND',
        message: 'Insurance claim not found',
      });
    }

    return reply.send({
      success: true,
      data: { claim },
    });
  });

  app.patch('/claims/:id', {
    schema: updateInsuranceClaimSchema,
    preHandler: [requirePermission('insurance:write')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id } = request.params as { id: string };
    const data = request.body;

    const claim = await prisma.insuranceClaim.findUnique({ where: { id } });
    if (!claim) {
      return reply.status(404).send({
        success: false,
        error: 'CLAIM_NOT_FOUND',
        message: 'Insurance claim not found',
      });
    }

    const updateData: any = { ...data };
    if (data.status === InsuranceClaimStatus.PROCESSED && !claim.processedAt) {
      updateData.processedAt = new Date();
    }
    if (data.status === InsuranceClaimStatus.PAID && !claim.paidAt) {
      updateData.paidAt = new Date();
    }

    const updatedClaim = await prisma.insuranceClaim.update({
      where: { id },
      data: updateData,
      include: { provider: true, policy: true, bill: true },
    });

    return reply.send({
      success: true,
      message: 'Insurance claim updated successfully',
      data: { claim: updatedClaim },
    });
  });

  app.post('/claims/:id/approve', {
    schema: z.object({
      params: z.object({ id: z.string().uuid() }),
      body: z.object({ approvedAmount: z.coerce.number().min(0), notes: z.string().optional() }),
    }),
    preHandler: [requirePermission('insurance:write')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id } = request.params as { id: string };
    const { approvedAmount, notes } = request.body;

    const claim = await prisma.insuranceClaim.findUnique({ where: { id } });
    if (!claim) {
      return reply.status(404).send({
        success: false,
        error: 'CLAIM_NOT_FOUND',
        message: 'Insurance claim not found',
      });
    }

    const updatedClaim = await prisma.insuranceClaim.update({
      where: { id },
      data: {
        status: InsuranceClaimStatus.APPROVED,
        approvedAmount,
        processedAt: new Date(),
        notes: notes ? `${claim.notes || ''}\nApproval: ${notes}` : claim.notes,
      },
      include: { provider: true, policy: true, bill: true },
    });

    return reply.send({
      success: true,
      message: 'Insurance claim approved',
      data: { claim: updatedClaim },
    });
  });

  app.post('/claims/:id/reject', {
    schema: z.object({
      params: z.object({ id: z.string().uuid() }),
      body: z.object({ denialReason: z.string().min(1), notes: z.string().optional() }),
    }),
    preHandler: [requirePermission('insurance:write')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id } = request.params as { id: string };
    const { denialReason, notes } = request.body;

    const claim = await prisma.insuranceClaim.findUnique({ where: { id } });
    if (!claim) {
      return reply.status(404).send({
        success: false,
        error: 'CLAIM_NOT_FOUND',
        message: 'Insurance claim not found',
      });
    }

    const updatedClaim = await prisma.insuranceClaim.update({
      where: { id },
      data: {
        status: InsuranceClaimStatus.REJECTED,
        denialReason,
        processedAt: new Date(),
        notes: notes ? `${claim.notes || ''}\nRejection: ${notes}` : claim.notes,
      },
      include: { provider: true, policy: true, bill: true },
    });

    return reply.send({
      success: true,
      message: 'Insurance claim rejected',
      data: { claim: updatedClaim },
    });
  });

  app.get('/stats/overview', {
    preHandler: [requirePermission('insurance:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const [totalProviders, totalPolicies, totalClaims, pendingClaims, approvedClaims, rejectedClaims, totalClaimAmount, totalApprovedAmount, totalPaidAmount] = await Promise.all([
      prisma.insuranceProvider.count({ where: { isActive: true } }),
      prisma.insurancePolicy.count({ where: { isActive: true } }),
      prisma.insuranceClaim.count(),
      prisma.insuranceClaim.count({ where: { status: { in: [InsuranceClaimStatus.SUBMITTED, InsuranceClaimStatus.UNDER_REVIEW] } } }),
      prisma.insuranceClaim.count({ where: { status: InsuranceClaimStatus.APPROVED } }),
      prisma.insuranceClaim.count({ where: { status: InsuranceClaimStatus.REJECTED } }),
      prisma.insuranceClaim.aggregate({ _sum: { claimAmount: true } }),
      prisma.insuranceClaim.aggregate({ where: { status: InsuranceClaimStatus.APPROVED }, _sum: { approvedAmount: true } }),
      prisma.insuranceClaim.aggregate({ where: { status: InsuranceClaimStatus.PAID }, _sum: { paidAmount: true } }),
    ]);

    return reply.send({
      success: true,
      data: {
        totalProviders,
        totalPolicies,
        totalClaims,
        pendingClaims,
        approvedClaims,
        rejectedClaims,
        totalClaimAmount: totalClaimAmount._sum.claimAmount || 0,
        totalApprovedAmount: totalApprovedAmount._sum.approvedAmount || 0,
        totalPaidAmount: totalPaidAmount._sum.paidAmount || 0,
        approvalRate: totalClaims > 0 ? Math.round((approvedClaims / totalClaims) * 100) : 0,
      },
    });
  });
}