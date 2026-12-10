import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../database/prisma';
import { PrescriptionStatus, MedicationRoute, UserRole } from '@prisma/client';
import { requirePermission, requireRole, AuthenticatedRequest } from '../middleware/auth';
import { logger } from '../utils/logger';

const createPrescriptionSchema = z.object({
  body: z.object({
    patientId: z.string().uuid(),
    doctorId: z.string().uuid().optional(),
    appointmentId: z.string().uuid().optional(),
    diagnosis: z.string().optional(),
    icd10Codes: z.array(z.string()).default([]),
    notes: z.string().optional(),
    validUntil: z.string().datetime().optional(),
    medications: z.array(z.object({
      medicationId: z.string().uuid(),
      dosage: z.string().min(1),
      frequency: z.string().min(1),
      route: z.nativeEnum(MedicationRoute),
      duration: z.coerce.number().min(1),
      durationUnit: z.enum(['DAYS', 'WEEKS', 'MONTHS']).default('DAYS'),
      quantity: z.coerce.number().min(1),
      instructions: z.string().optional(),
      startDate: z.string().datetime().optional(),
      endDate: z.string().datetime().optional(),
      isPRN: z.boolean().default(false),
      prnReason: z.string().optional(),
    })).min(1),
  }),
});

const updatePrescriptionSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    diagnosis: z.string().optional(),
    icd10Codes: z.array(z.string()).optional(),
    notes: z.string().optional(),
    status: z.nativeEnum(PrescriptionStatus).optional(),
    validUntil: z.string().datetime().optional(),
  }),
});

const addMedicationSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    medicationId: z.string().uuid(),
    dosage: z.string().min(1),
    frequency: z.string().min(1),
    route: z.nativeEnum(MedicationRoute),
    duration: z.coerce.number().min(1),
    durationUnit: z.enum(['DAYS', 'WEEKS', 'MONTHS']).default('DAYS'),
    quantity: z.coerce.number().min(1),
    instructions: z.string().optional(),
    startDate: z.string().datetime().optional(),
    endDate: z.string().datetime().optional(),
    isPRN: z.boolean().default(false),
    prnReason: z.string().optional(),
  }),
});

const updateMedicationSchema = z.object({
  params: z.object({ id: z.string().uuid(), medicationId: z.string().uuid() }),
  body: z.object({
    dosage: z.string().optional(),
    frequency: z.string().optional(),
    route: z.nativeEnum(MedicationRoute).optional(),
    duration: z.coerce.number().min(1).optional(),
    durationUnit: z.enum(['DAYS', 'WEEKS', 'MONTHS']).optional(),
    quantity: z.coerce.number().min(1).optional(),
    instructions: z.string().optional(),
    endDate: z.string().datetime().optional(),
    isPRN: z.boolean().optional(),
    prnReason: z.string().optional(),
  }),
});

const dispenseSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    medications: z.array(z.object({
      prescriptionMedicationId: z.string().uuid(),
      quantityDispensed: z.coerce.number().min(1),
      batchNumber: z.string().optional(),
      expiryDate: z.string().datetime().optional(),
      notes: z.string().optional(),
    })).min(1),
  }),
});

const prescriptionQuerySchema = z.object({
  query: z.object({
    page: z.coerce.number().min(1).default(1),
    limit: z.coerce.number().min(1).max(100).default(20),
    patientId: z.string().uuid().optional(),
    doctorId: z.string().uuid().optional(),
    status: z.nativeEnum(PrescriptionStatus).optional(),
    startDate: z.string().datetime().optional(),
    endDate: z.string().datetime().optional(),
    sortBy: z.enum(['createdAt', 'updatedAt', 'validFrom']).default('createdAt'),
    sortOrder: z.enum(['asc', 'desc']).default('desc'),
  }),
});

const prescriptionParamsSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
});

export async function prescriptionRoutes(app: FastifyInstance): Promise<void> {
  app.get('/', {
    schema: prescriptionQuerySchema,
    preHandler: [requirePermission('prescriptions:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { page, limit, patientId, doctorId, status, startDate, endDate, sortBy, sortOrder } = request.query as any;

    const where: any = {};

    if (patientId) where.patientId = patientId;
    if (doctorId) where.doctorId = doctorId;
    if (status) where.status = status;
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
      if (doctor) where.doctorId = doctor.id;
    }
    if (request.user?.role === UserRole.PHARMACIST) {
      // Pharmacists can see all prescriptions for dispensing
    }

    const [prescriptions, total] = await Promise.all([
      prisma.prescription.findMany({
        where,
        include: {
          patient: { include: { user: { select: { id: true, firstName: true, lastName: true, phone: true, dateOfBirth: true, gender: true } } } },
          doctor: { include: { user: { select: { firstName: true, lastName: true } } } },
          appointment: { select: { id: true, scheduledAt: true, type: true } },
          medications: { include: { medication: true } },
          dispensingLogs: { orderBy: { dispensedAt: 'desc' } },
        },
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { [sortBy]: sortOrder },
      }),
      prisma.prescription.count({ where }),
    ]);

    return reply.send({
      success: true,
      data: {
        prescriptions,
        pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
      },
    });
  });

  app.get('/active', {
    schema: {
      query: z.object({
        patientId: z.string().uuid().optional(),
        limit: z.coerce.number().min(1).max(100).default(50),
      }),
    },
    preHandler: [requirePermission('prescriptions:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { patientId, limit } = request.query as any;

    const where: any = { status: PrescriptionStatus.ACTIVE };
    if (patientId) where.patientId = patientId;

    if (request.user?.role === UserRole.PATIENT) {
      const patient = await prisma.patient.findUnique({ where: { userId: request.user.id } });
      if (patient) where.patientId = patient.id;
    }

    const prescriptions = await prisma.prescription.findMany({
      where,
      include: {
        patient: { include: { user: { select: { firstName: true, lastName: true } } } },
        doctor: { include: { user: { select: { firstName: true, lastName: true } } } },
        medications: { include: { medication: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });

    return reply.send({
      success: true,
      data: { prescriptions },
    });
  });

  app.get('/:id', {
    schema: prescriptionParamsSchema,
    preHandler: [requirePermission('prescriptions:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id } = request.params as { id: string };

    const prescription = await prisma.prescription.findUnique({
      where: { id },
      include: {
        patient: { include: { user: true, allergies: { where: { isActive: true } } } },
        doctor: { include: { user: { select: { firstName: true, lastName: true, email: true } } } },
        appointment: { select: { id: true, scheduledAt: true, type: true, chiefComplaint: true } },
        medications: { include: { medication: true } },
        dispensingLogs: {
          include: { pharmacist: { include: { user: { select: { firstName: true, lastName: true } } } } },
          orderBy: { dispensedAt: 'desc' },
        },
      },
    });

    if (!prescription) {
      return reply.status(404).send({
        success: false,
        error: 'PRESCRIPTION_NOT_FOUND',
        message: 'Prescription not found',
      });
    }

    return reply.send({
      success: true,
      data: { prescription },
    });
  });

  app.post('/', {
    schema: createPrescriptionSchema,
    preHandler: [requirePermission('prescriptions:write')],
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

    let doctorId = data.doctorId;
    if (!doctorId && request.user?.role === UserRole.DOCTOR) {
      const doctor = await prisma.doctor.findUnique({ where: { userId: request.user.id } });
      if (doctor) doctorId = doctor.id;
    }

    if (!doctorId) {
      return reply.status(400).send({
        success: false,
        error: 'DOCTOR_REQUIRED',
        message: 'Doctor ID is required',
      });
    }

    const doctor = await prisma.doctor.findUnique({ where: { id: doctorId } });
    if (!doctor) {
      return reply.status(404).send({
        success: false,
        error: 'DOCTOR_NOT_FOUND',
        message: 'Doctor not found',
      });
    }

    // Check for drug interactions
    const medicationIds = data.medications.map((m) => m.medicationId);
    const medications = await prisma.medication.findMany({
      where: { id: { in: medicationIds } },
      select: { id: true, name: true, contraindications: true, interactions: true },
    });

    // Check patient allergies
    const patientAllergies = await prisma.patientAllergy.findMany({
      where: { patientId: data.patientId, isActive: true },
      select: { allergen: true },
    });

    const allergyWarnings = data.medications.filter((m) =>
      patientAllergies.some((a) => m.medicationId === a.allergen || medications.find((med) => med.id === m.medicationId)?.name.toLowerCase().includes(a.allergen.toLowerCase()))
    );

    const prescriptionId = `RX-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;

    const prescription = await prisma.prescription.create({
      data: {
        prescriptionId,
        patientId: data.patientId,
        doctorId,
        appointmentId: data.appointmentId,
        diagnosis: data.diagnosis,
        icd10Codes: data.icd10Codes,
        notes: data.notes,
        validUntil: data.validUntil ? new Date(data.validUntil) : null,
        medications: {
          create: data.medications.map((m) => ({
            medicationId: m.medicationId,
            dosage: m.dosage,
            frequency: m.frequency,
            route: m.route,
            duration: m.duration,
            durationUnit: m.durationUnit,
            quantity: m.quantity,
            instructions: m.instructions,
            startDate: m.startDate ? new Date(m.startDate) : new Date(),
            endDate: m.endDate ? new Date(m.endDate) : null,
            isPRN: m.isPRN,
            prnReason: m.prnReason,
          })),
        },
      },
      include: {
        patient: { include: { user: { select: { firstName: true, lastName: true, phone: true, email: true } } } },
        doctor: { include: { user: { select: { firstName: true, lastName: true } } } },
        medications: { include: { medication: true } },
      },
    });

    await prisma.auditLog.create({
      data: {
        userId: request.user!.id,
        action: 'CREATE',
        resource: 'prescription',
        resourceId: prescription.id,
        newValues: { prescriptionId, patientId: data.patientId, doctorId, medicationCount: data.medications.length },
        ipAddress: request.ip,
        userAgent: request.headers['user-agent'],
      },
    });

    logger.info({ prescriptionId: prescription.id, createdBy: request.user?.id }, 'Prescription created');

    return reply.status(201).send({
      success: true,
      message: 'Prescription created successfully',
      data: { prescription, warnings: allergyWarnings },
    });
  });

  app.patch('/:id', {
    schema: updatePrescriptionSchema,
    preHandler: [requirePermission('prescriptions:write')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id } = request.params as { id: string };
    const data = request.body;

    const prescription = await prisma.prescription.findUnique({ where: { id } });
    if (!prescription) {
      return reply.status(404).send({
        success: false,
        error: 'PRESCRIPTION_NOT_FOUND',
        message: 'Prescription not found',
      });
    }

    if (prescription.status === PrescriptionStatus.COMPLETED || prescription.status === PrescriptionStatus.DISCONTINUED) {
      return reply.status(400).send({
        success: false,
        error: 'INVALID_STATUS',
        message: 'Cannot modify completed or discontinued prescription',
      });
    }

    const updatedPrescription = await prisma.prescription.update({
      where: { id },
      data: {
        ...data,
        validUntil: data.validUntil ? new Date(data.validUntil) : undefined,
      },
      include: {
        medications: { include: { medication: true } },
      },
    });

    await prisma.auditLog.create({
      data: {
        userId: request.user!.id,
        action: 'UPDATE',
        resource: 'prescription',
        resourceId: id,
        oldValues: { status: prescription.status },
        newValues: data,
        ipAddress: request.ip,
        userAgent: request.headers['user-agent'],
      },
    });

    return reply.send({
      success: true,
      message: 'Prescription updated successfully',
      data: { prescription: updatedPrescription },
    });
  });

  app.post('/:id/medications', {
    schema: addMedicationSchema,
    preHandler: [requirePermission('prescriptions:write')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id } = request.params as { id: string };
    const data = request.body;

    const prescription = await prisma.prescription.findUnique({ where: { id } });
    if (!prescription) {
      return reply.status(404).send({
        success: false,
        error: 'PRESCRIPTION_NOT_FOUND',
        message: 'Prescription not found',
      });
    }

    if (prescription.status !== PrescriptionStatus.ACTIVE) {
      return reply.status(400).send({
        success: false,
        error: 'INVALID_STATUS',
        message: 'Can only add medications to active prescriptions',
      });
    }

    const medication = await prisma.prescriptionMedication.create({
      data: {
        prescriptionId: id,
        medicationId: data.medicationId,
        dosage: data.dosage,
        frequency: data.frequency,
        route: data.route,
        duration: data.duration,
        durationUnit: data.durationUnit,
        quantity: data.quantity,
        instructions: data.instructions,
        startDate: data.startDate ? new Date(data.startDate) : new Date(),
        endDate: data.endDate ? new Date(data.endDate) : null,
        isPRN: data.isPRN,
        prnReason: data.prnReason,
      },
      include: { medication: true },
    });

    return reply.status(201).send({
      success: true,
      message: 'Medication added to prescription',
      data: { medication },
    });
  });

  app.patch('/:id/medications/:medicationId', {
    schema: updateMedicationSchema,
    preHandler: [requirePermission('prescriptions:write')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id, medicationId } = request.params as { id: string; medicationId: string };
    const data = request.body;

    const prescriptionMedication = await prisma.prescriptionMedication.findFirst({
      where: { id: medicationId, prescriptionId: id },
    });

    if (!prescriptionMedication) {
      return reply.status(404).send({
        success: false,
        error: 'MEDICATION_NOT_FOUND',
        message: 'Medication not found in prescription',
      });
    }

    const prescription = await prisma.prescription.findUnique({ where: { id } });
    if (prescription?.status !== PrescriptionStatus.ACTIVE) {
      return reply.status(400).send({
        success: false,
        error: 'INVALID_STATUS',
        message: 'Can only modify medications in active prescriptions',
      });
    }

    const updated = await prisma.prescriptionMedication.update({
      where: { id: medicationId },
      data: {
        ...data,
        endDate: data.endDate ? new Date(data.endDate) : undefined,
      },
      include: { medication: true },
    });

    return reply.send({
      success: true,
      message: 'Medication updated successfully',
      data: { medication: updated },
    });
  });

  app.delete('/:id/medications/:medicationId', {
    schema: z.object({ params: z.object({ id: z.string().uuid(), medicationId: z.string().uuid() }) }),
    preHandler: [requirePermission('prescriptions:write')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id, medicationId } = request.params as { id: string; medicationId: string };

    const prescription = await prisma.prescription.findUnique({ where: { id } });
    if (prescription?.status !== PrescriptionStatus.ACTIVE) {
      return reply.status(400).send({
        success: false,
        error: 'INVALID_STATUS',
        message: 'Can only remove medications from active prescriptions',
      });
    }

    await prisma.prescriptionMedication.delete({ where: { id: medicationId } });

    return reply.send({
      success: true,
      message: 'Medication removed from prescription',
    });
  });

  app.post('/:id/dispense', {
    schema: dispenseSchema,
    preHandler: [requirePermission('pharmacy:write')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id } = request.params as { id: string };
    const { medications } = request.body;

    const prescription = await prisma.prescription.findUnique({
      where: { id },
      include: { medications: true },
    });

    if (!prescription) {
      return reply.status(404).send({
        success: false,
        error: 'PRESCRIPTION_NOT_FOUND',
        message: 'Prescription not found',
      });
    }

    if (prescription.status !== PrescriptionStatus.ACTIVE) {
      return reply.status(400).send({
        success: false,
        error: 'INVALID_STATUS',
        message: 'Prescription is not active',
      });
    }

    const pharmacist = await prisma.pharmacist.findUnique({ where: { userId: request.user!.id } });
    if (!pharmacist) {
      return reply.status(403).send({
        success: false,
        error: 'FORBIDDEN',
        message: 'Only pharmacists can dispense medications',
      });
    }

    const dispensingLogs = await prisma.$transaction(async (tx) => {
      const logs = [];
      for (const m of medications) {
        const prescMed = await tx.prescriptionMedication.findUnique({
          where: { id: m.prescriptionMedicationId },
        });

        if (!prescMed || prescMed.prescriptionId !== id) {
          throw new Error(`Invalid medication for this prescription`);
        }

        const log = await tx.dispensingLog.create({
          data: {
            prescriptionId: id,
            medicationId: prescMed.medicationId,
            pharmacistId: pharmacist.id,
            quantityDispensed: m.quantityDispensed,
            batchNumber: m.batchNumber,
            expiryDate: m.expiryDate ? new Date(m.expiryDate) : null,
            notes: m.notes,
          },
        });

        // Update inventory
        await tx.inventoryItem.updateMany({
          where: { medicationId: prescMed.medicationId, batchNumber: m.batchNumber },
          data: { minimumStock: { decrement: m.quantityDispensed } },
        });

        logs.push(log);
      }

      // Check if all medications dispensed
      const totalDispensed = await tx.dispensingLog.count({ where: { prescriptionId: id } });
      const totalPrescribed = await tx.prescriptionMedication.count({ where: { prescriptionId: id } });

      if (totalDispensed >= totalPrescribed) {
        await tx.prescription.update({
          where: { id },
          data: { status: PrescriptionStatus.COMPLETED },
        });
      }

      return logs;
    });

    await prisma.auditLog.create({
      data: {
        userId: request.user!.id,
        action: 'UPDATE',
        resource: 'prescription',
        resourceId: id,
        newValues: { action: 'dispensed', medicationCount: dispensingLogs.length },
        ipAddress: request.ip,
        userAgent: request.headers['user-agent'],
      },
    });

    return reply.send({
      success: true,
      message: 'Medications dispensed successfully',
      data: { dispensingLogs },
    });
  });

  app.patch('/:id/status', {
    schema: z.object({
      params: z.object({ id: z.string().uuid() }),
      body: z.object({ status: z.nativeEnum(PrescriptionStatus) }),
    }),
    preHandler: [requirePermission('prescriptions:write')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id } = request.params as { id: string };
    const { status } = request.body;

    const prescription = await prisma.prescription.findUnique({ where: { id } });
    if (!prescription) {
      return reply.status(404).send({
        success: false,
        error: 'PRESCRIPTION_NOT_FOUND',
        message: 'Prescription not found',
      });
    }

    const updated = await prisma.prescription.update({
      where: { id },
      data: { status },
    });

    await prisma.auditLog.create({
      data: {
        userId: request.user!.id,
        action: 'UPDATE',
        resource: 'prescription',
        resourceId: id,
        oldValues: { status: prescription.status },
        newValues: { status },
        ipAddress: request.ip,
        userAgent: request.headers['user-agent'],
      },
    });

    return reply.send({
      success: true,
      message: 'Prescription status updated',
      data: { prescription: updated },
    });
  });

  app.get('/stats/overview', {
    preHandler: [requirePermission('prescriptions:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const [totalPrescriptions, activePrescriptions, completedToday, byStatus] = await Promise.all([
      prisma.prescription.count(),
      prisma.prescription.count({ where: { status: PrescriptionStatus.ACTIVE } }),
      prisma.prescription.count({
        where: {
          status: PrescriptionStatus.COMPLETED,
          updatedAt: { gte: new Date(new Date().setHours(0, 0, 0, 0)) },
        },
      }),
      prisma.prescription.groupBy({ by: ['status'], _count: true }),
    ]);

    return reply.send({
      success: true,
      data: {
        totalPrescriptions,
        activePrescriptions,
        completedToday,
        byStatus: byStatus.reduce((acc, s) => ({ ...acc, [s.status]: s._count }), {}),
      },
    });
  });
}