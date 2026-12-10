import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../database/prisma';
import { PatientStatus, BedStatus, UserRole } from '@prisma/client';
import { requirePermission, requireRole, AuthenticatedRequest } from '../middleware/auth';
import { logger } from '../utils/logger';

const createAdmissionSchema = z.object({
  body: z.object({
    patientId: z.string().uuid(),
    doctorId: z.string().uuid(),
    wardId: z.string().uuid(),
    bedId: z.string().uuid().optional(),
    type: z.enum(['PLANNED', 'EMERGENCY', 'TRANSFER']).default('PLANNED'),
    diagnosis: z.string().optional(),
    icd10Codes: z.array(z.string()).default([]),
  }),
});

const updateAdmissionSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    wardId: z.string().uuid().optional(),
    bedId: z.string().uuid().optional(),
    diagnosis: z.string().optional(),
    icd10Codes: z.array(z.string()).optional(),
  }),
});

const dischargeSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    dischargeSummary: z.string().optional(),
    dischargeType: z.enum(['HOME', 'TRANSFER', 'DECEASED', 'AGAINST_MEDICAL_ADVICE']).default('HOME'),
    followUpDate: z.string().datetime().optional(),
    followUpNotes: z.string().optional(),
  }),
});

const admissionQuerySchema = z.object({
  query: z.object({
    page: z.coerce.number().min(1).default(1),
    limit: z.coerce.number().min(1).max(100).default(20),
    patientId: z.string().uuid().optional(),
    doctorId: z.string().uuid().optional(),
    wardId: z.string().uuid().optional(),
    status: z.nativeEnum(PatientStatus).optional(),
    startDate: z.string().datetime().optional(),
    endDate: z.string().datetime().optional(),
    sortBy: z.enum(['admittedAt', 'createdAt', 'updatedAt']).default('admittedAt'),
    sortOrder: z.enum(['asc', 'desc']).default('desc'),
  }),
});

const admissionParamsSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
});

const vitalSignSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    temperature: z.number().min(30).max(45).optional(),
    heartRate: z.coerce.number().min(20).max(250).optional(),
    respiratoryRate: z.coerce.number().min(5).max(80).optional(),
    systolicBP: z.coerce.number().min(40).max(300).optional(),
    diastolicBP: z.coerce.number().min(20).max(200).optional(),
    oxygenSaturation: z.coerce.number().min(50).max(100).optional(),
    weight: z.number().min(0.5).max(300).optional(),
    height: z.number().min(30).max(250).optional(),
    painScore: z.coerce.number().min(0).max(10).optional(),
    consciousnessLevel: z.string().optional(),
    notes: z.string().optional(),
  }),
});

export async function admissionRoutes(app: FastifyInstance): Promise<void> {
  app.get('/', {
    schema: admissionQuerySchema,
    preHandler: [requirePermission('admissions:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { page, limit, patientId, doctorId, wardId, status, startDate, endDate, sortBy, sortOrder } = request.query as any;

    const where: any = {};

    if (patientId) where.patientId = patientId;
    if (doctorId) where.doctorId = doctorId;
    if (wardId) where.wardId = wardId;
    if (status) where.status = status;

    if (startDate || endDate) {
      where.admittedAt = {};
      if (startDate) where.admittedAt.gte = new Date(startDate);
      if (endDate) where.admittedAt.lte = new Date(endDate);
    }

    if (request.user?.role === UserRole.PATIENT) {
      const patient = await prisma.patient.findUnique({ where: { userId: request.user.id } });
      if (patient) where.patientId = patient.id;
    }

    const [admissions, total] = await Promise.all([
      prisma.admission.findMany({
        where,
        include: {
          patient: { include: { user: { select: { id: true, firstName: true, lastName: true, phone: true, dateOfBirth: true, gender: true } } } },
          doctor: { include: { user: { select: { firstName: true, lastName: true } } } },
          ward: { select: { id: true, name: true, type: true, floor: true } },
          bed: { select: { id: true, number: true, type: true } },
          _count: { select: { vitalSigns: true, patientNotes: true, medicationOrders: true, bills: true } },
        },
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { [sortBy]: sortOrder },
      }),
      prisma.admission.count({ where }),
    ]);

    return reply.send({
      success: true,
      data: {
        admissions,
        pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
      },
    });
  });

  app.get('/current', {
    preHandler: [requirePermission('admissions:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const where: any = { status: PatientStatus.INPATIENT };

    if (request.user?.role === UserRole.DOCTOR) {
      const doctor = await prisma.doctor.findUnique({ where: { userId: request.user.id } });
      if (doctor) where.doctorId = doctor.id;
    }
    if (request.user?.role === UserRole.NURSE) {
      const assignments = await prisma.patientAssignment.findMany({
        where: { nurseId: (await prisma.nurse.findUnique({ where: { userId: request.user.id } }))?.id, endedAt: null },
        select: { patientId: true },
      });
      where.patientId = { in: assignments.map((a) => a.patientId) };
    }

    const admissions = await prisma.admission.findMany({
      where,
      include: {
        patient: { include: { user: { select: { firstName: true, lastName: true, phone: true, dateOfBirth: true, gender: true } } } },
        doctor: { include: { user: { select: { firstName: true, lastName: true } } } },
        ward: { select: { id: true, name: true, type: true, floor: true } },
        bed: { select: { id: true, number: true, type: true } },
        vitalSigns: { orderBy: { recordedAt: 'desc' }, take: 1 },
      },
      orderBy: { admittedAt: 'desc' },
    });

    return reply.send({
      success: true,
      data: { admissions },
    });
  });

  app.get('/beds/availability', {
    preHandler: [requirePermission('admissions:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const wards = await prisma.ward.findMany({
      where: { isActive: true },
      include: {
        beds: {
          where: { status: { in: [BedStatus.AVAILABLE, BedStatus.CLEANING] } },
          select: { id: true, number: true, type: true, status: true, features: true },
        },
        _count: { select: { beds: { where: { status: BedStatus.OCCUPIED } } } },
      },
      orderBy: [{ floor: 'asc' }, { name: 'asc' }],
    });

    const summary = wards.map((ward) => ({
      ...ward,
      availableBeds: ward.beds.length,
      occupiedBeds: ward._count.beds,
      totalBeds: ward.capacity,
      occupancyRate: Math.round((ward._count.beds / ward.capacity) * 100),
    }));

    return reply.send({
      success: true,
      data: { wards: summary },
    });
  });

  app.get('/:id', {
    schema: admissionParamsSchema,
    preHandler: [requirePermission('admissions:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id } = request.params as { id: string };

    const admission = await prisma.admission.findUnique({
      where: { id },
      include: {
        patient: {
          include: {
            user: true,
            allergies: { where: { isActive: true } },
            currentMedications: true,
            chronicConditions: true,
          },
        },
        doctor: { include: { user: { select: { firstName: true, lastName: true } } } },
        ward: true,
        bed: true,
        vitalSigns: { orderBy: { recordedAt: 'desc' }, take: 50 },
        patientNotes: { orderBy: { createdAt: 'desc' } },
        medicationOrders: { include: { medication: true } },
        surgeries: { orderBy: { scheduledAt: 'desc' } },
        bills: { orderBy: { generatedAt: 'desc' } },
      },
    });

    if (!admission) {
      return reply.status(404).send({
        success: false,
        error: 'ADMISSION_NOT_FOUND',
        message: 'Admission not found',
      });
    }

    return reply.send({
      success: true,
      data: { admission },
    });
  });

  app.post('/', {
    schema: createAdmissionSchema,
    preHandler: [requirePermission('admissions:write')],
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

    const doctor = await prisma.doctor.findUnique({ where: { id: data.doctorId } });
    if (!doctor) {
      return reply.status(404).send({
        success: false,
        error: 'DOCTOR_NOT_FOUND',
        message: 'Doctor not found',
      });
    }

    const ward = await prisma.ward.findUnique({ where: { id: data.wardId } });
    if (!ward) {
      return reply.status(404).send({
        success: false,
        error: 'WARD_NOT_FOUND',
        message: 'Ward not found',
      });
    }

    let bed = null;
    if (data.bedId) {
      bed = await prisma.bed.findUnique({ where: { id: data.bedId } });
      if (!bed || bed.wardId !== ward.id) {
        return reply.status(400).send({
          success: false,
          error: 'INVALID_BED',
          message: 'Bed does not belong to selected ward',
        });
      }
      if (bed.status !== BedStatus.AVAILABLE && bed.status !== BedStatus.CLEANING) {
        return reply.status(409).send({
          success: false,
          error: 'BED_UNAVAILABLE',
          message: 'Bed is not available',
        });
      }
    } else {
      bed = await prisma.bed.findFirst({
        where: { wardId: ward.id, status: { in: [BedStatus.AVAILABLE, BedStatus.CLEANING] } },
        orderBy: { number: 'asc' },
      });
      if (!bed) {
        return reply.status(409).send({
          success: false,
          error: 'NO_BEDS_AVAILABLE',
          message: 'No beds available in this ward',
        });
      }
    }

    const admissionId = `ADM-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;

    const admission = await prisma.$transaction(async (tx) => {
      const adm = await tx.admission.create({
        data: {
          admissionId,
          patientId: data.patientId,
          doctorId: data.doctorId,
          wardId: data.wardId,
          bedId: bed!.id,
          type: data.type,
          status: PatientStatus.INPATIENT,
          diagnosis: data.diagnosis,
          icd10Codes: data.icd10Codes,
        },
      });

      await tx.bed.update({
        where: { id: bed!.id },
        data: { status: BedStatus.OCCUPIED },
      });

      return adm;
    });

    await prisma.auditLog.create({
      data: {
        userId: request.user!.id,
        action: 'CREATE',
        resource: 'admission',
        resourceId: admission.id,
        newValues: { admissionId, patientId: data.patientId, wardId: data.wardId, bedId: bed?.id },
        ipAddress: request.ip,
        userAgent: request.headers['user-agent'],
      },
    });

    logger.info({ admissionId: admission.id, createdBy: request.user?.id }, 'Admission created');

    return reply.status(201).send({
      success: true,
      message: 'Patient admitted successfully',
      data: { admission },
    });
  });

  app.patch('/:id', {
    schema: updateAdmissionSchema,
    preHandler: [requirePermission('admissions:write')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id } = request.params as { id: string };
    const data = request.body;

    const admission = await prisma.admission.findUnique({ where: { id } });
    if (!admission) {
      return reply.status(404).send({
        success: false,
        error: 'ADMISSION_NOT_FOUND',
        message: 'Admission not found',
      });
    }

    if (admission.status !== PatientStatus.INPATIENT) {
      return reply.status(400).send({
        success: false,
        error: 'INVALID_STATUS',
        message: 'Can only update active admissions',
      });
    }

    let bed = null;
    if (data.bedId && data.bedId !== admission.bedId) {
      bed = await prisma.bed.findUnique({ where: { id: data.bedId } });
      if (!bed || bed.wardId !== (data.wardId || admission.wardId)) {
        return reply.status(400).send({
          success: false,
          error: 'INVALID_BED',
          message: 'Bed does not belong to the ward',
        });
      }
      if (bed.status !== BedStatus.AVAILABLE && bed.status !== BedStatus.CLEANING) {
        return reply.status(409).send({
          success: false,
          error: 'BED_UNAVAILABLE',
          message: 'Bed is not available',
        });
      }
    }

    const updatedAdmission = await prisma.$transaction(async (tx) => {
      if (bed && bed.id !== admission.bedId) {
        await tx.bed.update({
          where: { id: admission.bedId },
          data: { status: BedStatus.CLEANING },
        });
        await tx.bed.update({
          where: { id: bed.id },
          data: { status: BedStatus.OCCUPIED },
        });
      }

      return tx.admission.update({
        where: { id },
        data: { ...data, bedId: bed?.id },
        include: { ward: true, bed: true },
      });
    });

    await prisma.auditLog.create({
      data: {
        userId: request.user!.id,
        action: 'UPDATE',
        resource: 'admission',
        resourceId: id,
        oldValues: { bedId: admission.bedId, wardId: admission.wardId },
        newValues: data,
        ipAddress: request.ip,
        userAgent: request.headers['user-agent'],
      },
    });

    return reply.send({
      success: true,
      message: 'Admission updated successfully',
      data: { admission: updatedAdmission },
    });
  });

  app.post('/:id/discharge', {
    schema: dischargeSchema,
    preHandler: [requirePermission('admissions:write')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id } = request.params as { id: string };
    const data = request.body;

    const admission = await prisma.admission.findUnique({ where: { id } });
    if (!admission) {
      return reply.status(404).send({
        success: false,
        error: 'ADMISSION_NOT_FOUND',
        message: 'Admission not found',
      });
    }

    if (admission.status !== PatientStatus.INPATIENT) {
      return reply.status(400).send({
        success: false,
        error: 'INVALID_STATUS',
        message: 'Patient is not currently admitted',
      });
    }

    const updatedAdmission = await prisma.$transaction(async (tx) => {
      const adm = await tx.admission.update({
        where: { id },
        data: {
          status: PatientStatus.DISCHARGED,
          dischargedAt: new Date(),
          dischargeSummary: data.dischargeSummary,
          dischargeType: data.dischargeType,
          followUpDate: data.followUpDate ? new Date(data.followUpDate) : null,
          followUpNotes: data.followUpNotes,
        },
      });

      await tx.bed.update({
        where: { id: admission.bedId },
        data: { status: BedStatus.CLEANING },
      });

      return adm;
    });

    await prisma.auditLog.create({
      data: {
        userId: request.user!.id,
        action: 'UPDATE',
        resource: 'admission',
        resourceId: id,
        oldValues: { status: admission.status },
        newValues: { status: PatientStatus.DISCHARGED, dischargeType: data.dischargeType },
        ipAddress: request.ip,
        userAgent: request.headers['user-agent'],
      },
    });

    return reply.send({
      success: true,
      message: 'Patient discharged successfully',
      data: { admission: updatedAdmission },
    });
  });

  app.post('/:id/vital-signs', {
    schema: vitalSignSchema,
    preHandler: [requirePermission('admissions:write')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id } = request.params as { id: string };
    const data = request.body;

    const admission = await prisma.admission.findUnique({ where: { id } });
    if (!admission) {
      return reply.status(404).send({
        success: false,
        error: 'ADMISSION_NOT_FOUND',
        message: 'Admission not found',
      });
    }

    const nurse = await prisma.nurse.findUnique({ where: { userId: request.user!.id } });
    if (!nurse) {
      return reply.status(403).send({
        success: false,
        error: 'FORBIDDEN',
        message: 'Only nurses can record vital signs',
      });
    }

    const bmi = data.weight && data.height ? data.weight / Math.pow(data.height / 100, 2) : undefined;

    const vitalSign = await prisma.vitalSign.create({
      data: {
        patientId: admission.patientId,
        admissionId: id,
        recordedById: nurse.id,
        temperature: data.temperature,
        heartRate: data.heartRate,
        respiratoryRate: data.respiratoryRate,
        systolicBP: data.systolicBP,
        diastolicBP: data.diastolicBP,
        oxygenSaturation: data.oxygenSaturation,
        weight: data.weight,
        height: data.height,
        bmi: bmi ? Math.round(bmi * 100) / 100 : undefined,
        painScore: data.painScore,
        consciousnessLevel: data.consciousnessLevel,
        notes: data.notes,
      },
    });

    return reply.status(201).send({
      success: true,
      message: 'Vital signs recorded successfully',
      data: { vitalSign },
    });
  });

  app.get('/:id/vital-signs', {
    schema: z.object({
      params: z.object({ id: z.string().uuid() }),
      query: z.object({
        page: z.coerce.number().min(1).default(1),
        limit: z.coerce.number().min(1).max(100).default(50),
        startDate: z.string().datetime().optional(),
        endDate: z.string().datetime().optional(),
      }),
    }),
    preHandler: [requirePermission('admissions:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id } = request.params as { id: string };
    const { page, limit, startDate, endDate } = request.query as any;

    const where: any = { admissionId: id };
    if (startDate || endDate) {
      where.recordedAt = {};
      if (startDate) where.recordedAt.gte = new Date(startDate);
      if (endDate) where.recordedAt.lte = new Date(endDate);
    }

    const [vitalSigns, total] = await Promise.all([
      prisma.vitalSign.findMany({
        where,
        include: { recordedBy: { include: { user: { select: { firstName: true, lastName: true } } } } },
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { recordedAt: 'desc' },
      }),
      prisma.vitalSign.count({ where }),
    ]);

    return reply.send({
      success: true,
      data: {
        vitalSigns,
        pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
      },
    });
  });

  app.get('/stats/overview', {
    preHandler: [requirePermission('admissions:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const [totalAdmissions, currentInpatients, todayAdmissions, todayDischarges, avgLengthOfStay, byStatus, byWard] = await Promise.all([
      prisma.admission.count(),
      prisma.admission.count({ where: { status: PatientStatus.INPATIENT } }),
      prisma.admission.count({
        where: {
          admittedAt: { gte: new Date(new Date().setHours(0, 0, 0, 0)) },
        },
      }),
      prisma.admission.count({
        where: {
          dischargedAt: { gte: new Date(new Date().setHours(0, 0, 0, 0)) },
        },
      }),
      prisma.admission.aggregate({
        where: { dischargedAt: { not: null } },
        _avg: { admittedAt: true },
      }),
      prisma.admission.groupBy({ by: ['status'], _count: true }),
      prisma.admission.groupBy({ by: ['wardId'], _count: true }),
    ]);

    const wards = await prisma.ward.findMany({
      where: { id: { in: byWard.map((w) => w.wardId) } },
      select: { id: true, name: true },
    });

    return reply.send({
      success: true,
      data: {
        totalAdmissions,
        currentInpatients,
        todayAdmissions,
        todayDischarges,
        avgLengthOfStay: 0, // Would need calculation
        byStatus: byStatus.reduce((acc, s) => ({ ...acc, [s.status]: s._count }), {}),
        byWard: byWard.reduce((acc, w) => {
          const ward = wards.find((wd) => wd.id === w.wardId);
          return { ...acc, [ward?.name || w.wardId]: w._count };
        }, {}),
      },
    });
  });
}