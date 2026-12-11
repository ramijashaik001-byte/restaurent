import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../database/prisma';
import { UserRole } from '@prisma/client';
import { requirePermission, requireRole, AuthenticatedRequest } from '../middleware/auth';
import { logger } from '../utils/logger';

const createNoteSchema = z.object({
  body: z.object({
    patientId: z.string().uuid(),
    authorId: z.string().uuid().optional(),
    appointmentId: z.string().uuid().optional(),
    admissionId: z.string().uuid().optional(),
    type: z.enum(['PROGRESS', 'CONSULTATION', 'DISCHARGE', 'TRANSFER', 'OPERATIVE', 'PROCEDURE', 'NURSING', 'PHYSIOTHERAPY', 'DIETARY', 'SOCIAL_WORK', 'OTHER']),
    title: z.string().min(1).max(200),
    content: z.string().min(1),
    isConfidential: z.boolean().default(false),
    tags: z.array(z.string()).default([]),
  }),
});

const updateNoteSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    title: z.string().min(1).max(200).optional(),
    content: z.string().min(1).optional(),
    isConfidential: z.boolean().optional(),
    tags: z.array(z.string()).optional(),
  }),
});

const noteQuerySchema = z.object({
  query: z.object({
    page: z.coerce.number().min(1).default(1),
    limit: z.coerce.number().min(1).max(100).default(20),
    patientId: z.string().uuid().optional(),
    authorId: z.string().uuid().optional(),
    type: z.string().optional(),
    isConfidential: z.coerce.boolean().optional(),
    startDate: z.string().datetime().optional(),
    endDate: z.string().datetime().optional(),
    sortBy: z.enum(['createdAt', 'updatedAt']).default('createdAt'),
    sortOrder: z.enum(['asc', 'desc']).default('desc'),
  }),
});

const noteParamsSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
});

export async function clinicalNotesRoutes(app: FastifyInstance): Promise<void> {
  app.get('/', {
    schema: noteQuerySchema,
    preHandler: [requirePermission('patient-notes:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { page, limit, patientId, authorId, type, isConfidential, startDate, endDate, sortBy, sortOrder } = request.query as any;

    const where: any = {};
    if (patientId) where.patientId = patientId;
    if (authorId) where.authorId = authorId;
    if (type) where.type = type;
    if (isConfidential !== undefined) where.isConfidential = isConfidential;
    if (startDate || endDate) {
      where.createdAt = {};
      if (startDate) where.createdAt.gte = new Date(startDate);
      if (endDate) where.createdAt.lte = new Date(endDate);
    }

    if (request.user?.role === UserRole.PATIENT) {
      const patient = await prisma.patient.findUnique({ where: { userId: request.user.id } });
      if (patient) where.patientId = patient.id;
    }
    if (request.user?.role === UserRole.DOCTOR) {
      const doctor = await prisma.doctor.findUnique({ where: { userId: request.user.id } });
      if (doctor) where.authorId = doctor.id;
    }
    if (request.user?.role === UserRole.NURSE) {
      const nurse = await prisma.nurse.findUnique({ where: { userId: request.user.id } });
      if (nurse) where.authorId = nurse.id;
    }

    const [notes, total] = await Promise.all([
      prisma.patientNote.findMany({
        where,
        include: {
          patient: { include: { user: { select: { id: true, firstName: true, lastName: true } } } },
          author: { include: { user: { select: { firstName: true, lastName: true } } } },
          appointment: { select: { id: true, appointmentId: true, scheduledAt: true } },
          admission: { select: { id: true, admissionId: true } },
        },
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { [sortBy]: sortOrder },
      }),
      prisma.patientNote.count({ where }),
    ]);

    return reply.send({
      success: true,
      data: {
        notes,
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
        type: z.string().optional(),
      }),
    }),
    preHandler: [requirePermission('patient-notes:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { patientId } = request.params as { patientId: string };
    const { page, limit, type } = request.query as any;

    const patient = await prisma.patient.findUnique({ where: { id: patientId } });
    if (!patient) {
      return reply.status(404).send({
        success: false,
        error: 'PATIENT_NOT_FOUND',
        message: 'Patient not found',
      });
    }

    const where: any = { patientId };
    if (type) where.type = type;

    const [notes, total] = await Promise.all([
      prisma.patientNote.findMany({
        where,
        include: {
          author: { include: { user: { select: { firstName: true, lastName: true } } } },
          appointment: { select: { id: true, appointmentId: true, scheduledAt: true } },
        },
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),
      prisma.patientNote.count({ where }),
    ]);

    return reply.send({
      success: true,
      data: { notes, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } },
    });
  });

  app.get('/:id', {
    schema: noteParamsSchema,
    preHandler: [requirePermission('patient-notes:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id } = request.params as { id: string };

    const note = await prisma.patientNote.findUnique({
      where: { id },
      include: {
        patient: { include: { user: true } },
        author: { include: { user: { select: { firstName: true, lastName: true, email: true } } } },
        appointment: { select: { id: true, appointmentId: true, scheduledAt: true, type: true } },
        admission: { select: { id: true, admissionId: true, ward: true, bed: true } },
      },
    });

    if (!note) {
      return reply.status(404).send({
        success: false,
        error: 'NOTE_NOT_FOUND',
        message: 'Clinical note not found',
      });
    }

    return reply.send({
      success: true,
      data: { note },
    });
  });

  app.post('/', {
    schema: createNoteSchema,
    preHandler: [requirePermission('patient-notes:write')],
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

    let authorId = data.authorId;
    if (!authorId) {
      const doctor = await prisma.doctor.findUnique({ where: { userId: request.user!.id } });
      const nurse = await prisma.nurse.findUnique({ where: { userId: request.user!.id } });
      authorId = doctor?.id || nurse?.id;
    }

    if (!authorId) {
      return reply.status(400).send({
        success: false,
        error: 'AUTHOR_REQUIRED',
        message: 'Author (doctor/nurse) is required',
      });
    }

    const note = await prisma.patientNote.create({
      data: {
        patientId: data.patientId,
        authorId,
        appointmentId: data.appointmentId,
        admissionId: data.admissionId,
        type: data.type,
        title: data.title,
        content: data.content,
        isConfidential: data.isConfidential,
        tags: data.tags,
      },
      include: {
        patient: { include: { user: { select: { firstName: true, lastName: true } } } },
        author: { include: { user: { select: { firstName: true, lastName: true } } } },
      },
    });

    await prisma.auditLog.create({
      data: {
        userId: request.user!.id,
        action: 'CREATE',
        resource: 'clinical_note',
        resourceId: note.id,
        newValues: { patientId: data.patientId, type: data.type, title: data.title },
        ipAddress: request.ip,
        userAgent: request.headers['user-agent'],
      },
    });

    return reply.status(201).send({
      success: true,
      message: 'Clinical note created successfully',
      data: { note },
    });
  });

  app.patch('/:id', {
    schema: updateNoteSchema,
    preHandler: [requirePermission('patient-notes:write')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id } = request.params as { id: string };
    const data = request.body;

    const note = await prisma.patientNote.findUnique({ where: { id } });
    if (!note) {
      return reply.status(404).send({
        success: false,
        error: 'NOTE_NOT_FOUND',
        message: 'Clinical note not found',
      });
    }

    if (note.authorId !== (await prisma.doctor.findUnique({ where: { userId: request.user!.id } }))?.id &&
        note.authorId !== (await prisma.nurse.findUnique({ where: { userId: request.user!.id } }))?.id &&
        request.user?.role !== 'SUPER_ADMIN' && request.user?.role !== 'ADMIN') {
      return reply.status(403).send({
        success: false,
        error: 'FORBIDDEN',
        message: 'You can only edit your own notes',
      });
    }

    const updatedNote = await prisma.patientNote.update({
      where: { id },
      data,
      include: {
        patient: { include: { user: { select: { firstName: true, lastName: true } } } },
        author: { include: { user: { select: { firstName: true, lastName: true } } } },
      },
    });

    await prisma.auditLog.create({
      data: {
        userId: request.user!.id,
        action: 'UPDATE',
        resource: 'clinical_note',
        resourceId: id,
        oldValues: { title: note.title, content: note.content },
        newValues: data,
        ipAddress: request.ip,
        userAgent: request.headers['user-agent'],
      },
    });

    return reply.send({
      success: true,
      message: 'Clinical note updated successfully',
      data: { note: updatedNote },
    });
  });

  app.delete('/:id', {
    schema: noteParamsSchema,
    preHandler: [requireRole('SUPER_ADMIN', 'ADMIN')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id } = request.params as { id: string };

    const note = await prisma.patientNote.findUnique({ where: { id } });
    if (!note) {
      return reply.status(404).send({
        success: false,
        error: 'NOTE_NOT_FOUND',
        message: 'Clinical note not found',
      });
    }

    await prisma.patientNote.delete({ where: { id } });

    await prisma.auditLog.create({
      data: {
        userId: request.user!.id,
        action: 'DELETE',
        resource: 'clinical_note',
        resourceId: id,
        oldValues: { patientId: note.patientId, title: note.title },
        ipAddress: request.ip,
        userAgent: request.headers['user-agent'],
      },
    });

    return reply.send({
      success: true,
      message: 'Clinical note deleted successfully',
    });
  });

  app.get('/stats/overview', {
    preHandler: [requirePermission('patient-notes:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const [totalNotes, byType, confidentialNotes, todayNotes] = await Promise.all([
      prisma.patientNote.count(),
      prisma.patientNote.groupBy({ by: ['type'], _count: true }),
      prisma.patientNote.count({ where: { isConfidential: true } }),
      prisma.patientNote.count({ where: { createdAt: { gte: new Date(new Date().setHours(0, 0, 0, 0)) } } }),
    ]);

    return reply.send({
      success: true,
      data: {
        totalNotes,
        confidentialNotes,
        todayNotes,
        byType: byType.reduce((acc, t) => ({ ...acc, [t.type]: t._count }), {}),
      },
    });
  });
}