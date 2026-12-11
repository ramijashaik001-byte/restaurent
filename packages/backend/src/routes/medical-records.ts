import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../database/prisma';
import { UserRole } from '@prisma/client';
import { requirePermission, requireRole, AuthenticatedRequest } from '../middleware/auth';
import { logger } from '../utils/logger';

const createRecordSchema = z.object({
  body: z.object({
    patientId: z.string().uuid(),
    recordType: z.enum(['DISCHARGE_SUMMARY', 'REFERRAL', 'CONSULTATION_REPORT', 'OPERATIVE_REPORT', 'PATHOLOGY_REPORT', 'RADIOLOGY_REPORT', 'LAB_REPORT', 'EMERGENCY_RECORD', 'OUTPATIENT_VISIT', 'INPATIENT_SUMMARY', 'VACCINATION_RECORD', 'ALLERGY_RECORD', 'MEDICATION_RECONCILIATION', 'ADVANCE_DIRECTIVE', 'CONSENT_FORM', 'OTHER']),
    title: z.string().min(1).max(200),
    description: z.string().optional(),
    documentUrl: z.string().url().optional(),
    documentType: z.string().optional(),
    encounterDate: z.string().datetime(),
    providerId: z.string().uuid().optional(),
    facilityName: z.string().optional(),
    isConfidential: z.boolean().default(false),
    tags: z.array(z.string()).default([]),
  }),
});

const updateRecordSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    title: z.string().min(1).max(200).optional(),
    description: z.string().optional(),
    documentUrl: z.string().url().optional(),
    documentType: z.string().optional(),
    isConfidential: z.boolean().optional(),
    tags: z.array(z.string()).optional(),
  }),
});

const recordQuerySchema = z.object({
  query: z.object({
    page: z.coerce.number().min(1).default(1),
    limit: z.coerce.number().min(1).max(100).default(20),
    patientId: z.string().uuid().optional(),
    recordType: z.string().optional(),
    isConfidential: z.coerce.boolean().optional(),
    startDate: z.string().datetime().optional(),
    endDate: z.string().datetime().optional(),
    sortBy: z.enum(['encounterDate', 'createdAt', 'updatedAt']).default('encounterDate'),
    sortOrder: z.enum(['asc', 'desc']).default('desc'),
  }),
});

const recordParamsSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
});

export async function medicalRecordsRoutes(app: FastifyInstance): Promise<void> {
  app.get('/', {
    schema: recordQuerySchema,
    preHandler: [requirePermission('medical-records:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { page, limit, patientId, recordType, isConfidential, startDate, endDate, sortBy, sortOrder } = request.query as any;

    const where: any = {};
    if (patientId) where.patientId = patientId;
    if (recordType) where.recordType = recordType;
    if (isConfidential !== undefined) where.isConfidential = isConfidential;
    if (startDate || endDate) {
      where.encounterDate = {};
      if (startDate) where.encounterDate.gte = new Date(startDate);
      if (endDate) where.encounterDate.lte = new Date(endDate);
    }

    if (request.user?.role === UserRole.PATIENT) {
      const patient = await prisma.patient.findUnique({ where: { userId: request.user.id } });
      if (patient) where.patientId = patient.id;
    }

    const [records, total] = await Promise.all([
      prisma.medicalRecord.findMany({
        where,
        include: {
          patient: { include: { user: { select: { id: true, firstName: true, lastName: true } } } },
        },
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { [sortBy]: sortOrder },
      }),
      prisma.medicalRecord.count({ where }),
    ]);

    return reply.send({
      success: true,
      data: {
        records,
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
        recordType: z.string().optional(),
      }),
    }),
    preHandler: [requirePermission('medical-records:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { patientId } = request.params as { patientId: string };
    const { page, limit, recordType } = request.query as any;

    const where: any = { patientId };
    if (recordType) where.recordType = recordType;

    const [records, total] = await Promise.all([
      prisma.medicalRecord.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { encounterDate: 'desc' },
      }),
      prisma.medicalRecord.count({ where }),
    ]);

    return reply.send({
      success: true,
      data: { records, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } },
    });
  });

  app.get('/:id', {
    schema: recordParamsSchema,
    preHandler: [requirePermission('medical-records:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id } = request.params as { id: string };

    const record = await prisma.medicalRecord.findUnique({
      where: { id },
      include: {
        patient: { include: { user: true } },
      },
    });

    if (!record) {
      return reply.status(404).send({
        success: false,
        error: 'RECORD_NOT_FOUND',
        message: 'Medical record not found',
      });
    }

    return reply.send({
      success: true,
      data: { record },
    });
  });

  app.post('/', {
    schema: createRecordSchema,
    preHandler: [requirePermission('medical-records:write')],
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

    const record = await prisma.medicalRecord.create({
      data: {
        patientId: data.patientId,
        recordType: data.recordType,
        title: data.title,
        description: data.description,
        documentUrl: data.documentUrl,
        documentType: data.documentType,
        encounterDate: new Date(data.encounterDate),
        providerId: data.providerId,
        facilityName: data.facilityName,
        isConfidential: data.isConfidential,
        tags: data.tags,
      },
      include: {
        patient: { include: { user: { select: { firstName: true, lastName: true } } } },
      },
    });

    await prisma.auditLog.create({
      data: {
        userId: request.user!.id,
        action: 'CREATE',
        resource: 'medical_record',
        resourceId: record.id,
        newValues: { patientId: data.patientId, recordType: data.recordType, title: data.title },
        ipAddress: request.ip,
        userAgent: request.headers['user-agent'],
      },
    });

    return reply.status(201).send({
      success: true,
      message: 'Medical record created successfully',
      data: { record },
    });
  });

  app.patch('/:id', {
    schema: updateRecordSchema,
    preHandler: [requirePermission('medical-records:write')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id } = request.params as { id: string };
    const data = request.body;

    const record = await prisma.medicalRecord.findUnique({ where: { id } });
    if (!record) {
      return reply.status(404).send({
        success: false,
        error: 'RECORD_NOT_FOUND',
        message: 'Medical record not found',
      });
    }

    const updatedRecord = await prisma.medicalRecord.update({
      where: { id },
      data,
      include: {
        patient: { include: { user: { select: { firstName: true, lastName: true } } } },
      },
    });

    await prisma.auditLog.create({
      data: {
        userId: request.user!.id,
        action: 'UPDATE',
        resource: 'medical_record',
        resourceId: id,
        oldValues: { title: record.title, description: record.description },
        newValues: data,
        ipAddress: request.ip,
        userAgent: request.headers['user-agent'],
      },
    });

    return reply.send({
      success: true,
      message: 'Medical record updated successfully',
      data: { record: updatedRecord },
    });
  });

  app.delete('/:id', {
    schema: recordParamsSchema,
    preHandler: [requireRole('SUPER_ADMIN', 'ADMIN')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id } = request.params as { id: string };

    const record = await prisma.medicalRecord.findUnique({ where: { id } });
    if (!record) {
      return reply.status(404).send({
        success: false,
        error: 'RECORD_NOT_FOUND',
        message: 'Medical record not found',
      });
    }

    await prisma.medicalRecord.delete({ where: { id } });

    await prisma.auditLog.create({
      data: {
        userId: request.user!.id,
        action: 'DELETE',
        resource: 'medical_record',
        resourceId: id,
        oldValues: { patientId: record.patientId, title: record.title },
        ipAddress: request.ip,
        userAgent: request.headers['user-agent'],
      },
    });

    return reply.send({
      success: true,
      message: 'Medical record deleted successfully',
    });
  });

  app.get('/stats/overview', {
    preHandler: [requirePermission('medical-records:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const [totalRecords, byType, confidentialRecords] = await Promise.all([
      prisma.medicalRecord.count(),
      prisma.medicalRecord.groupBy({ by: ['recordType'], _count: true }),
      prisma.medicalRecord.count({ where: { isConfidential: true } }),
    ]);

    return reply.send({
      success: true,
      data: {
        totalRecords,
        confidentialRecords,
        byType: byType.reduce((acc, t) => ({ ...acc, [t.recordType]: t._count }), {}),
      },
    });
  });
}