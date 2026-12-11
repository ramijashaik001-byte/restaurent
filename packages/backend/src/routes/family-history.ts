import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../database/prisma';
import { UserRole, Gender } from '@prisma/client';
import { requirePermission, requireRole, AuthenticatedRequest } from '../middleware/auth';
import { logger } from '../utils/logger';

const createFamilyMemberSchema = z.object({
  body: z.object({
    patientId: z.string().uuid(),
    firstName: z.string().min(1).max(100),
    lastName: z.string().min(1).max(100),
    relationship: z.string().min(1),
    dateOfBirth: z.string().datetime().optional(),
    gender: z.nativeEnum(Gender).optional(),
    isEmergencyContact: z.boolean().default(false),
    phone: z.string().regex(/^\+?[1-9]\d{1,14}$/).optional(),
    email: z.string().email().optional(),
    address: z.string().optional(),
    medicalConditions: z.array(z.string()).default([]),
    isDeceased: z.boolean().default(false),
    deceasedDate: z.string().datetime().optional(),
    causeOfDeath: z.string().optional(),
  }),
});

const updateFamilyMemberSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    firstName: z.string().min(1).max(100).optional(),
    lastName: z.string().min(1).max(100).optional(),
    relationship: z.string().optional(),
    dateOfBirth: z.string().datetime().optional(),
    gender: z.nativeEnum(Gender).optional(),
    isEmergencyContact: z.boolean().optional(),
    phone: z.string().regex(/^\+?[1-9]\d{1,14}$/).optional(),
    email: z.string().email().optional(),
    address: z.string().optional(),
    medicalConditions: z.array(z.string()).optional(),
    isDeceased: z.boolean().optional(),
    deceasedDate: z.string().datetime().optional(),
    causeOfDeath: z.string().optional(),
  }),
});

const familyMemberQuerySchema = z.object({
  query: z.object({
    page: z.coerce.number().min(1).default(1),
    limit: z.coerce.number().min(1).max(100).default(20),
    patientId: z.string().uuid().optional(),
    relationship: z.string().optional(),
    isEmergencyContact: z.coerce.boolean().optional(),
    isDeceased: z.coerce.boolean().optional(),
  }),
});

const familyMemberParamsSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
});

export async function familyHistoryRoutes(app: FastifyInstance): Promise<void> {
  app.get('/', {
    schema: familyMemberQuerySchema,
    preHandler: [requirePermission('family-history:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { page, limit, patientId, relationship, isEmergencyContact, isDeceased } = request.query as any;

    const where: any = {};
    if (patientId) where.patientId = patientId;
    if (relationship) where.relationship = { contains: relationship, mode: 'insensitive' };
    if (isEmergencyContact !== undefined) where.isEmergencyContact = isEmergencyContact;
    if (isDeceased !== undefined) where.isDeceased = isDeceased;

    if (request.user?.role === UserRole.PATIENT) {
      const patient = await prisma.patient.findUnique({ where: { userId: request.user.id } });
      if (patient) where.patientId = patient.id;
    }

    const [members, total] = await Promise.all([
      prisma.familyMember.findMany({
        where,
        include: { patient: { include: { user: { select: { id: true, firstName: true, lastName: true } } } } },
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),
      prisma.familyMember.count({ where }),
    ]);

    return reply.send({
      success: true,
      data: { members, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } },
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
    preHandler: [requirePermission('family-history:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { patientId } = request.params as { patientId: string };
    const { page, limit } = request.query as any;

    const [members, total] = await Promise.all([
      prisma.familyMember.findMany({
        where: { patientId },
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),
      prisma.familyMember.count({ where: { patientId } }),
    ]);

    return reply.send({
      success: true,
      data: { members, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } },
    });
  });

  app.get('/:id', {
    schema: familyMemberParamsSchema,
    preHandler: [requirePermission('family-history:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id } = request.params as { id: string };

    const member = await prisma.familyMember.findUnique({
      where: { id },
      include: { patient: { include: { user: true } } },
    });

    if (!member) {
      return reply.status(404).send({
        success: false,
        error: 'FAMILY_MEMBER_NOT_FOUND',
        message: 'Family member not found',
      });
    }

    return reply.send({
      success: true,
      data: { member },
    });
  });

  app.post('/', {
    schema: createFamilyMemberSchema,
    preHandler: [requirePermission('family-history:write')],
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

    const member = await prisma.familyMember.create({
      data: {
        patientId: data.patientId,
        firstName: data.firstName,
        lastName: data.lastName,
        relationship: data.relationship,
        dateOfBirth: data.dateOfBirth ? new Date(data.dateOfBirth) : null,
        gender: data.gender,
        isEmergencyContact: data.isEmergencyContact,
        phone: data.phone,
        email: data.email,
        address: data.address,
        medicalConditions: data.medicalConditions,
        isDeceased: data.isDeceased,
        deceasedDate: data.deceasedDate ? new Date(data.deceasedDate) : null,
        causeOfDeath: data.causeOfDeath,
      },
      include: { patient: { include: { user: { select: { firstName: true, lastName: true } } } } },
    });

    await prisma.auditLog.create({
      data: {
        userId: request.user!.id,
        action: 'CREATE',
        resource: 'family_member',
        resourceId: member.id,
        newValues: { patientId: data.patientId, relationship: data.relationship },
        ipAddress: request.ip,
        userAgent: request.headers['user-agent'],
      },
    });

    return reply.status(201).send({
      success: true,
      message: 'Family member added successfully',
      data: { member },
    });
  });

  app.patch('/:id', {
    schema: updateFamilyMemberSchema,
    preHandler: [requirePermission('family-history:write')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id } = request.params as { id: string };
    const data = request.body;

    const member = await prisma.familyMember.findUnique({ where: { id } });
    if (!member) {
      return reply.status(404).send({
        success: false,
        error: 'FAMILY_MEMBER_NOT_FOUND',
        message: 'Family member not found',
      });
    }

    const updateData: any = { ...data };
    if (data.dateOfBirth) updateData.dateOfBirth = new Date(data.dateOfBirth);
    if (data.deceasedDate) updateData.deceasedDate = new Date(data.deceasedDate);

    const updated = await prisma.familyMember.update({
      where: { id },
      data: updateData,
      include: { patient: { include: { user: { select: { firstName: true, lastName: true } } } } },
    });

    return reply.send({
      success: true,
      message: 'Family member updated successfully',
      data: { member: updated },
    });
  });

  app.delete('/:id', {
    schema: familyMemberParamsSchema,
    preHandler: [requireRole('SUPER_ADMIN', 'ADMIN')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id } = request.params as { id: string };

    const member = await prisma.familyMember.findUnique({ where: { id } });
    if (!member) {
      return reply.status(404).send({
        success: false,
        error: 'FAMILY_MEMBER_NOT_FOUND',
        message: 'Family member not found',
      });
    }

    await prisma.familyMember.delete({ where: { id } });

    return reply.send({
      success: true,
      message: 'Family member deleted successfully',
    });
  });

  app.get('/stats/overview', {
    preHandler: [requirePermission('family-history:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const [totalMembers, emergencyContacts, deceased, byRelationship] = await Promise.all([
      prisma.familyMember.count(),
      prisma.familyMember.count({ where: { isEmergencyContact: true } }),
      prisma.familyMember.count({ where: { isDeceased: true } }),
      prisma.familyMember.groupBy({ by: ['relationship'], _count: true }),
    ]);

    return reply.send({
      success: true,
      data: {
        totalMembers,
        emergencyContacts,
        deceased,
        byRelationship: byRelationship.reduce((acc, r) => ({ ...acc, [r.relationship]: r._count }), {}),
      },
    });
  });
}