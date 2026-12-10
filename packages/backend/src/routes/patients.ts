import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../database/prisma';
import { PatientStatus, Gender, BloodGroup } from '@prisma/client';
import { requirePermission, requireRole, AuthenticatedRequest } from '../middleware/auth';
import { logger } from '../utils/logger';

const createPatientSchema = z.object({
  body: z.object({
    userId: z.string().uuid().optional(),
    email: z.string().email().optional(),
    phone: z.string().regex(/^\+?[1-9]\d{1,14}$/).optional(),
    password: z.string().min(8).max(128).optional(),
    firstName: z.string().min(1).max(100),
    lastName: z.string().min(1).max(100),
    middleName: z.string().max(100).optional(),
    dateOfBirth: z.string().datetime().optional(),
    gender: z.nativeEnum(Gender).optional(),
    bloodGroup: z.nativeEnum(BloodGroup).optional(),
    emergencyContactName: z.string().optional(),
    emergencyContactPhone: z.string().regex(/^\+?[1-9]\d{1,14}$/).optional(),
    emergencyContactRelation: z.string().optional(),
    address: z.string().optional(),
    city: z.string().optional(),
    state: z.string().optional(),
    postalCode: z.string().optional(),
    country: z.string().default('India'),
    nationality: z.string().optional(),
    occupation: z.string().optional(),
    maritalStatus: z.string().optional(),
    religion: z.string().optional(),
    knownAllergies: z.array(z.string()).default([]),
    chronicConditions: z.array(z.string()).default([]),
    currentMedications: z.array(z.string()).default([]),
    insuranceProviderId: z.string().uuid().optional(),
    insurancePolicyNumber: z.string().optional(),
    insuranceGroupNumber: z.string().optional(),
  }),
});

const updatePatientSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    phone: z.string().regex(/^\+?[1-9]\d{1,14}$/).optional(),
    firstName: z.string().min(1).max(100).optional(),
    lastName: z.string().min(1).max(100).optional(),
    middleName: z.string().max(100).optional(),
    dateOfBirth: z.string().datetime().optional(),
    gender: z.nativeEnum(Gender).optional(),
    bloodGroup: z.nativeEnum(BloodGroup).optional(),
    emergencyContactName: z.string().optional(),
    emergencyContactPhone: z.string().regex(/^\+?[1-9]\d{1,14}$/).optional(),
    emergencyContactRelation: z.string().optional(),
    address: z.string().optional(),
    city: z.string().optional(),
    state: z.string().optional(),
    postalCode: z.string().optional(),
    country: z.string().optional(),
    nationality: z.string().optional(),
    occupation: z.string().optional(),
    maritalStatus: z.string().optional(),
    religion: z.string().optional(),
    knownAllergies: z.array(z.string()).optional(),
    chronicConditions: z.array(z.string()).optional(),
    currentMedications: z.array(z.string()).optional(),
    insuranceProviderId: z.string().uuid().optional(),
    insurancePolicyNumber: z.string().optional(),
    insuranceGroupNumber: z.string().optional(),
    preferredLanguage: z.string().optional(),
    communicationPreferences: z.record(z.unknown()).optional(),
  }),
});

const patientQuerySchema = z.object({
  query: z.object({
    page: z.coerce.number().min(1).default(1),
    limit: z.coerce.number().min(1).max(100).default(20),
    search: z.string().optional(),
    status: z.nativeEnum(PatientStatus).optional(),
    bloodGroup: z.nativeEnum(BloodGroup).optional(),
    gender: z.nativeEnum(Gender).optional(),
    sortBy: z.enum(['createdAt', 'updatedAt', 'firstName', 'lastName', 'patientId', 'mrn']).default('createdAt'),
    sortOrder: z.enum(['asc', 'desc']).default('desc'),
  }),
});

const patientParamsSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
});

const addAllergySchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    allergen: z.string().min(1),
    allergenType: z.string(),
    severity: z.enum(['MILD', 'MODERATE', 'SEVERE', 'LIFE_THREATENING']),
    reaction: z.string().optional(),
    onsetDate: z.string().datetime().optional(),
    diagnosedDate: z.string().datetime().optional(),
    diagnosedBy: z.string().optional(),
    notes: z.string().optional(),
  }),
});

const addImmunizationSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    vaccineName: z.string().min(1),
    vaccineCode: z.string().optional(),
    doseNumber: z.coerce.number().min(1),
    seriesDoses: z.coerce.number().optional(),
    administeredDate: z.string().datetime(),
    administeredBy: z.string().optional(),
    lotNumber: z.string().optional(),
    expiryDate: z.string().datetime().optional(),
    site: z.string().optional(),
    route: z.string().optional(),
    manufacturer: z.string().optional(),
    notes: z.string().optional(),
    nextDueDate: z.string().datetime().optional(),
  }),
});

const addFamilyMemberSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    firstName: z.string().min(1),
    lastName: z.string().min(1),
    relationship: z.string(),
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

export async function patientRoutes(app: FastifyInstance): Promise<void> {
  app.get('/', {
    schema: patientQuerySchema,
    preHandler: [requirePermission('patients:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { page, limit, search, status, bloodGroup, gender, sortBy, sortOrder } = request.query as any;

    const where: any = {
      deletedAt: null,
    };

    if (search) {
      where.OR = [
        { patientId: { contains: search, mode: 'insensitive' } },
        { mrn: { contains: search, mode: 'insensitive' } },
        { user: { firstName: { contains: search, mode: 'insensitive' } } },
        { user: { lastName: { contains: search, mode: 'insensitive' } } },
        { user: { email: { contains: search, mode: 'insensitive' } } },
        { user: { phone: { contains: search } } },
      ];
    }

    if (status) where.admissions = { some: { status } };
    if (bloodGroup) where.user = { bloodGroup };
    if (gender) where.user = { gender };

    const [patients, total] = await Promise.all([
      prisma.patient.findMany({
        where,
        include: {
          user: {
            select: {
              id: true,
              email: true,
              phone: true,
              firstName: true,
              lastName: true,
              middleName: true,
              dateOfBirth: true,
              gender: true,
              bloodGroup: true,
              avatarUrl: true,
              status: true,
            },
          },
          _count: {
            select: {
              appointments: true,
              admissions: true,
              prescriptions: true,
              labOrders: true,
              imagingOrders: true,
              bills: true,
            },
          },
        },
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { [sortBy]: sortOrder },
      }),
      prisma.patient.count({ where }),
    ]);

    return reply.send({
      success: true,
      data: {
        patients,
        pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
      },
    });
  });

  app.get('/search', {
    schema: {
      query: z.object({
        q: z.string().min(1),
        limit: z.coerce.number().min(1).max(50).default(10),
      }),
    },
    preHandler: [requirePermission('patients:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { q, limit } = request.query as any;

    const patients = await prisma.patient.findMany({
      where: {
        deletedAt: null,
        OR: [
          { patientId: { contains: q, mode: 'insensitive' } },
          { mrn: { contains: q, mode: 'insensitive' } },
          { user: { firstName: { contains: q, mode: 'insensitive' } } },
          { user: { lastName: { contains: q, mode: 'insensitive' } } },
          { user: { email: { contains: q, mode: 'insensitive' } } },
          { user: { phone: { contains: q } } },
        ],
      },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            phone: true,
            firstName: true,
            lastName: true,
            dateOfBirth: true,
            gender: true,
            bloodGroup: true,
          },
        },
      },
      take: limit,
      orderBy: { createdAt: 'desc' },
    });

    return reply.send({
      success: true,
      data: { patients },
    });
  });

  app.get('/:id', {
    schema: patientParamsSchema,
    preHandler: [requirePermission('patients:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id } = request.params as { id: string };

    const patient = await prisma.patient.findUnique({
      where: { id, deletedAt: null },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            phone: true,
            firstName: true,
            lastName: true,
            middleName: true,
            dateOfBirth: true,
            gender: true,
            bloodGroup: true,
            avatarUrl: true,
            status: true,
            emailVerified: true,
            phoneVerified: true,
            createdAt: true,
          },
        },
        admissions: {
          include: {
            ward: true,
            bed: true,
            doctor: { include: { user: { select: { firstName: true, lastName: true } } } },
          },
          orderBy: { admittedAt: 'desc' },
          take: 5,
        },
        appointments: {
          include: {
            doctor: { include: { user: { select: { firstName: true, lastName: true } } } },
          },
          orderBy: { scheduledAt: 'desc' },
          take: 10,
        },
        prescriptions: {
          include: {
            doctor: { include: { user: { select: { firstName: true, lastName: true } } } },
            medications: { include: { medication: true } },
          },
          orderBy: { createdAt: 'desc' },
          take: 10,
        },
        labOrders: {
          include: { test: true, results: true },
          orderBy: { orderedAt: 'desc' },
          take: 10,
        },
        imagingOrders: {
          include: { modality: true, results: true },
          orderBy: { orderedAt: 'desc' },
          take: 10,
        },
        vitalSigns: {
          orderBy: { recordedAt: 'desc' },
          take: 20,
        },
        allergies: { orderBy: { createdAt: 'desc' } },
        immunizations: { orderBy: { administeredDate: 'desc' } },
        familyMembers: { orderBy: { createdAt: 'desc' } },
        bills: {
          orderBy: { generatedAt: 'desc' },
          take: 10,
        },
        _count: {
          select: {
            appointments: true,
            admissions: true,
            prescriptions: true,
            labOrders: true,
            imagingOrders: true,
            bills: true,
            payments: true,
          },
        },
      },
    });

    if (!patient) {
      return reply.status(404).send({
        success: false,
        error: 'PATIENT_NOT_FOUND',
        message: 'Patient not found',
      });
    }

    return reply.send({
      success: true,
      data: { patient },
    });
  });

  app.post('/', {
    schema: createPatientSchema,
    preHandler: [requirePermission('patients:write')],
  }, async (request: AuthenticatedRequest, reply) => {
    const data = request.body;

    let userId = data.userId;

    if (!userId && data.email) {
      const existingUser = await prisma.user.findUnique({ where: { email: data.email.toLowerCase() } });
      if (existingUser) {
        return reply.status(409).send({
          success: false,
          error: 'EMAIL_EXISTS',
          message: 'Email already registered',
        });
      }

      if (!data.password) {
        return reply.status(400).send({
          success: false,
          error: 'PASSWORD_REQUIRED',
          message: 'Password is required for new user',
        });
      }

      const bcrypt = require('bcryptjs');
      const passwordHash = await bcrypt.hash(data.password, 12);

      const user = await prisma.user.create({
        data: {
          email: data.email.toLowerCase(),
          phone: data.phone,
          passwordHash,
          firstName: data.firstName,
          lastName: data.lastName,
          middleName: data.middleName,
          dateOfBirth: data.dateOfBirth ? new Date(data.dateOfBirth) : null,
          gender: data.gender,
          bloodGroup: data.bloodGroup,
          role: 'PATIENT',
          status: 'ACTIVE',
          emailVerified: true,
        },
      });

      userId = user.id;
    }

    if (!userId) {
      return reply.status(400).send({
        success: false,
        error: 'USER_REQUIRED',
        message: 'Either userId or email/password must be provided',
      });
    }

    const patientId = `PAT-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;
    const mrn = `MRN-${new Date().getFullYear()}-${Math.floor(100000 + Math.random() * 900000)}`;

    const patient = await prisma.patient.create({
      data: {
        userId,
        patientId,
        mrn,
        emergencyContactName: data.emergencyContactName,
        emergencyContactPhone: data.emergencyContactPhone,
        emergencyContactRelation: data.emergencyContactRelation,
        address: data.address,
        city: data.city,
        state: data.state,
        postalCode: data.postalCode,
        country: data.country,
        nationality: data.nationality,
        occupation: data.occupation,
        maritalStatus: data.maritalStatus,
        religion: data.religion,
        knownAllergies: data.knownAllergies,
        chronicConditions: data.chronicConditions,
        currentMedications: data.currentMedications,
        insuranceProviderId: data.insuranceProviderId,
        insurancePolicyNumber: data.insurancePolicyNumber,
        insuranceGroupNumber: data.insuranceGroupNumber,
      },
    });

    await prisma.auditLog.create({
      data: {
        userId: request.user!.id,
        action: 'CREATE',
        resource: 'patient',
        resourceId: patient.id,
        newValues: { patientId, mrn, userId },
        ipAddress: request.ip,
        userAgent: request.headers['user-agent'],
      },
    });

    logger.info({ patientId: patient.id, createdBy: request.user?.id }, 'Patient created');

    return reply.status(201).send({
      success: true,
      message: 'Patient created successfully',
      data: { patient: { id: patient.id, patientId: patient.patientId, mrn: patient.mrn } },
    });
  });

  app.patch('/:id', {
    schema: updatePatientSchema,
    preHandler: [requirePermission('patients:write')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id } = request.params as { id: string };
    const data = request.body;

    const patient = await prisma.patient.findUnique({ where: { id, deletedAt: null } });
    if (!patient) {
      return reply.status(404).send({
        success: false,
        error: 'PATIENT_NOT_FOUND',
        message: 'Patient not found',
      });
    }

    const updatedPatient = await prisma.patient.update({
      where: { id },
      data: {
        ...data,
        dateOfBirth: data.dateOfBirth ? new Date(data.dateOfBirth) : undefined,
        insuranceProviderId: data.insuranceProviderId,
        communicationPreferences: data.communicationPreferences ? { ...patient.communicationPreferences as any, ...data.communicationPreferences } : undefined,
      },
      include: {
        user: {
          select: { id: true, email: true, phone: true, firstName: true, lastName: true, dateOfBirth: true, gender: true, bloodGroup: true },
        },
      },
    });

    await prisma.auditLog.create({
      data: {
        userId: request.user!.id,
        action: 'UPDATE',
        resource: 'patient',
        resourceId: id,
        oldValues: { patientId: patient.patientId, mrn: patient.mrn },
        newValues: data,
        ipAddress: request.ip,
        userAgent: request.headers['user-agent'],
      },
    });

    return reply.send({
      success: true,
      message: 'Patient updated successfully',
      data: { patient: updatedPatient },
    });
  });

  app.delete('/:id', {
    schema: patientParamsSchema,
    preHandler: [requireRole('SUPER_ADMIN', 'ADMIN')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id } = request.params as { id: string };

    const patient = await prisma.patient.findUnique({ where: { id, deletedAt: null } });
    if (!patient) {
      return reply.status(404).send({
        success: false,
        error: 'PATIENT_NOT_FOUND',
        message: 'Patient not found',
      });
    }

    await prisma.patient.update({
      where: { id },
      data: { deletedAt: new Date() },
    });

    await prisma.user.update({
      where: { id: patient.userId },
      data: { deletedAt: new Date(), status: 'INACTIVE' },
    });

    await prisma.auditLog.create({
      data: {
        userId: request.user!.id,
        action: 'DELETE',
        resource: 'patient',
        resourceId: id,
        oldValues: { patientId: patient.patientId, mrn: patient.mrn },
        ipAddress: request.ip,
        userAgent: request.headers['user-agent'],
      },
    });

    return reply.send({
      success: true,
      message: 'Patient deleted successfully',
    });
  });

  app.post('/:id/allergies', {
    schema: addAllergySchema,
    preHandler: [requirePermission('patients:write')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id } = request.params as { id: string };
    const data = request.body;

    const patient = await prisma.patient.findUnique({ where: { id, deletedAt: null } });
    if (!patient) {
      return reply.status(404).send({
        success: false,
        error: 'PATIENT_NOT_FOUND',
        message: 'Patient not found',
      });
    }

    const allergy = await prisma.patientAllergy.create({
      data: {
        patientId: id,
        allergen: data.allergen,
        allergenType: data.allergenType,
        severity: data.severity,
        reaction: data.reaction,
        onsetDate: data.onsetDate ? new Date(data.onsetDate) : null,
        diagnosedDate: data.diagnosedDate ? new Date(data.diagnosedDate) : null,
        diagnosedBy: data.diagnosedBy,
        notes: data.notes,
      },
    });

    return reply.status(201).send({
      success: true,
      message: 'Allergy added successfully',
      data: { allergy },
    });
  });

  app.delete('/:id/allergies/:allergyId', {
    schema: {
      params: z.object({ id: z.string().uuid(), allergyId: z.string().uuid() }),
    },
    preHandler: [requirePermission('patients:write')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id, allergyId } = request.params as { id: string; allergyId: string };

    await prisma.patientAllergy.update({
      where: { id: allergyId, patientId: id },
      data: { isActive: false },
    });

    return reply.send({
      success: true,
      message: 'Allergy deactivated',
    });
  });

  app.post('/:id/immunizations', {
    schema: addImmunizationSchema,
    preHandler: [requirePermission('patients:write')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id } = request.params as { id: string };
    const data = request.body;

    const patient = await prisma.patient.findUnique({ where: { id, deletedAt: null } });
    if (!patient) {
      return reply.status(404).send({
        success: false,
        error: 'PATIENT_NOT_FOUND',
        message: 'Patient not found',
      });
    }

    const immunization = await prisma.immunization.create({
      data: {
        patientId: id,
        vaccineName: data.vaccineName,
        vaccineCode: data.vaccineCode,
        doseNumber: data.doseNumber,
        seriesDoses: data.seriesDoses,
        administeredDate: new Date(data.administeredDate),
        administeredBy: data.administeredBy,
        lotNumber: data.lotNumber,
        expiryDate: data.expiryDate ? new Date(data.expiryDate) : null,
        site: data.site,
        route: data.route,
        manufacturer: data.manufacturer,
        notes: data.notes,
        nextDueDate: data.nextDueDate ? new Date(data.nextDueDate) : null,
      },
    });

    return reply.status(201).send({
      success: true,
      message: 'Immunization recorded successfully',
      data: { immunization },
    });
  });

  app.post('/:id/family-members', {
    schema: addFamilyMemberSchema,
    preHandler: [requirePermission('patients:write')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id } = request.params as { id: string };
    const data = request.body;

    const patient = await prisma.patient.findUnique({ where: { id, deletedAt: null } });
    if (!patient) {
      return reply.status(404).send({
        success: false,
        error: 'PATIENT_NOT_FOUND',
        message: 'Patient not found',
      });
    }

    const familyMember = await prisma.familyMember.create({
      data: {
        patientId: id,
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
    });

    return reply.status(201).send({
      success: true,
      message: 'Family member added successfully',
      data: { familyMember },
    });
  });

  app.get('/:id/timeline', {
    schema: {
      params: z.object({ id: z.string().uuid() }),
      query: z.object({
        page: z.coerce.number().min(1).default(1),
        limit: z.coerce.number().min(1).max(50).default(20),
        types: z.array(z.string()).optional(),
      }),
    },
    preHandler: [requirePermission('patients:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id } = request.params as { id: string };
    const { page, limit, types } = request.query as any;

    const patient = await prisma.patient.findUnique({ where: { id, deletedAt: null } });
    if (!patient) {
      return reply.status(404).send({
        success: false,
        error: 'PATIENT_NOT_FOUND',
        message: 'Patient not found',
      });
    }

    // This would be expanded to create a comprehensive timeline
    // combining appointments, admissions, prescriptions, lab results, etc.

    return reply.send({
      success: true,
      data: { timeline: [], pagination: { page, limit, total: 0, totalPages: 0 } },
    });
  });

  app.get('/stats/overview', {
    preHandler: [requirePermission('patients:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const [totalPatients, newThisMonth, byGender, byBloodGroup, admittedPatients] = await Promise.all([
      prisma.patient.count({ where: { deletedAt: null } }),
      prisma.patient.count({
        where: {
          deletedAt: null,
          createdAt: { gte: new Date(new Date().getFullYear(), new Date().getMonth(), 1) },
        },
      }),
      prisma.patient.groupBy({ by: ['user'], where: { deletedAt: null }, _count: true }),
      prisma.patient.groupBy({ by: ['user'], where: { deletedAt: null }, _count: true }),
      prisma.admission.count({ where: { status: 'INPATIENT' } }),
    ]);

    return reply.send({
      success: true,
      data: {
        totalPatients,
        newThisMonth,
        admittedPatients,
        byGender: {},
        byBloodGroup: {},
      },
    });
  });
}