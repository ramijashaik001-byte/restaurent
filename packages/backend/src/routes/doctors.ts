import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../database/prisma';
import { UserRole, UserStatus, Doctor } from '@prisma/client';
import { requirePermission, requireRole, AuthenticatedRequest } from '../middleware/auth';
import { logger } from '../utils/logger';

const createDoctorSchema = z.object({
  body: z.object({
    userId: z.string().uuid().optional(),
    email: z.string().email().optional(),
    phone: z.string().regex(/^\+?[1-9]\d{1,14}$/).optional(),
    password: z.string().min(8).max(128).optional(),
    firstName: z.string().min(1).max(100),
    lastName: z.string().min(1).max(100),
    middleName: z.string().max(100).optional(),
    dateOfBirth: z.string().datetime().optional(),
    gender: z.enum(['MALE', 'FEMALE', 'OTHER', 'PREFER_NOT_TO_SAY']).optional(),
    bloodGroup: z.enum(['A_POSITIVE', 'A_NEGATIVE', 'B_POSITIVE', 'B_NEGATIVE', 'AB_POSITIVE', 'AB_NEGATIVE', 'O_POSITIVE', 'O_NEGATIVE']).optional(),
    licenseNumber: z.string().min(1),
    specialization: z.string().min(1),
    subSpecialization: z.string().optional(),
    qualification: z.array(z.string()).min(1),
    experienceYears: z.coerce.number().min(0).default(0),
    consultationFee: z.coerce.number().min(0),
    bio: z.string().optional(),
    languages: z.array(z.string()).default([]),
    availableDays: z.record(z.boolean()).optional(),
    availableHours: z.object({ start: z.string(), end: z.string() }).optional(),
  }),
});

const updateDoctorSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    phone: z.string().regex(/^\+?[1-9]\d{1,14}$/).optional(),
    firstName: z.string().min(1).max(100).optional(),
    lastName: z.string().min(1).max(100).optional(),
    middleName: z.string().max(100).optional(),
    dateOfBirth: z.string().datetime().optional(),
    gender: z.enum(['MALE', 'FEMALE', 'OTHER', 'PREFER_NOT_TO_SAY']).optional(),
    bloodGroup: z.enum(['A_POSITIVE', 'A_NEGATIVE', 'B_POSITIVE', 'B_NEGATIVE', 'AB_POSITIVE', 'AB_NEGATIVE', 'O_POSITIVE', 'O_NEGATIVE']).optional(),
    avatarUrl: z.string().url().optional(),
    specialization: z.string().optional(),
    subSpecialization: z.string().optional(),
    qualification: z.array(z.string()).optional(),
    experienceYears: z.coerce.number().min(0).optional(),
    consultationFee: z.coerce.number().min(0).optional(),
    bio: z.string().optional(),
    languages: z.array(z.string()).optional(),
    availableDays: z.record(z.boolean()).optional(),
    availableHours: z.object({ start: z.string(), end: z.string() }).optional(),
    isAvailable: z.boolean().optional(),
  }),
});

const doctorQuerySchema = z.object({
  query: z.object({
    page: z.coerce.number().min(1).default(1),
    limit: z.coerce.number().min(1).max(100).default(20),
    search: z.string().optional(),
    specialization: z.string().optional(),
    isAvailable: z.coerce.boolean().optional(),
    sortBy: z.enum(['createdAt', 'updatedAt', 'firstName', 'lastName', 'specialization', 'consultationFee', 'rating']).default('createdAt'),
    sortOrder: z.enum(['asc', 'desc']).default('desc'),
  }),
});

const doctorParamsSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
});

const scheduleSchema = z.object({
  body: z.object({
    dayOfWeek: z.coerce.number().min(0).max(6),
    startTime: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/),
    endTime: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/),
    slotDuration: z.coerce.number().min(5).max(120).default(30),
    maxPatients: z.coerce.number().min(1).max(10).default(1),
    isActive: z.boolean().default(true),
    effectiveFrom: z.string().datetime().optional(),
    effectiveTo: z.string().datetime().optional(),
  }),
});

const availabilityQuerySchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  query: z.object({
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  }),
});

export async function doctorRoutes(app: FastifyInstance): Promise<void> {
  app.get('/', {
    schema: doctorQuerySchema,
    preHandler: [requirePermission('doctors:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { page, limit, search, specialization, isAvailable, sortBy, sortOrder } = request.query as any;

    const where: any = {
      user: { deletedAt: null },
    };

    if (search) {
      where.OR = [
        { user: { firstName: { contains: search, mode: 'insensitive' } } },
        { user: { lastName: { contains: search, mode: 'insensitive' } } },
        { user: { email: { contains: search, mode: 'insensitive' } } },
        { licenseNumber: { contains: search, mode: 'insensitive' } },
        { specialization: { contains: search, mode: 'insensitive' } },
      ];
    }

    if (specialization) where.specialization = { contains: specialization, mode: 'insensitive' };
    if (isAvailable !== undefined) where.isAvailable = isAvailable;

    const [doctors, total] = await Promise.all([
      prisma.doctor.findMany({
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
              emailVerified: true,
            },
          },
          _count: {
            select: { appointments: true, schedules: true },
          },
        },
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { [sortBy]: sortOrder },
      }),
      prisma.doctor.count({ where }),
    ]);

    return reply.send({
      success: true,
      data: {
        doctors,
        pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
      },
    });
  });

  app.get('/search', {
    schema: {
      query: z.object({
        q: z.string().min(1),
        specialization: z.string().optional(),
        limit: z.coerce.number().min(1).max(50).default(10),
      }),
    },
    preHandler: [requirePermission('doctors:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { q, specialization, limit } = request.query as any;

    const doctors = await prisma.doctor.findMany({
      where: {
        user: { deletedAt: null },
        isAvailable: true,
        OR: [
          { user: { firstName: { contains: q, mode: 'insensitive' } } },
          { user: { lastName: { contains: q, mode: 'insensitive' } } },
          { specialization: { contains: q, mode: 'insensitive' } },
          { subSpecialization: { contains: q, mode: 'insensitive' } },
        ],
        ...(specialization ? { specialization: { contains: specialization, mode: 'insensitive' } } : {}),
      },
      include: {
        user: {
          select: { id: true, firstName: true, lastName: true, avatarUrl: true },
        },
      },
      take: limit,
      orderBy: { rating: 'desc' },
    });

    return reply.send({
      success: true,
      data: { doctors },
    });
  });

  app.get('/:id', {
    schema: doctorParamsSchema,
    preHandler: [requirePermission('doctors:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id } = request.params as { id: string };

    const doctor = await prisma.doctor.findUnique({
      where: { id },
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
        schedules: {
          where: { isActive: true },
          orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
        },
        _count: {
          select: { appointments: true, prescriptions: true, surgeries: true },
        },
      },
    });

    if (!doctor) {
      return reply.status(404).send({
        success: false,
        error: 'DOCTOR_NOT_FOUND',
        message: 'Doctor not found',
      });
    }

    return reply.send({
      success: true,
      data: { doctor },
    });
  });

  app.post('/', {
    schema: createDoctorSchema,
    preHandler: [requirePermission('doctors:write')],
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
          gender: data.gender as any,
          bloodGroup: data.bloodGroup as any,
          role: UserRole.DOCTOR,
          status: UserStatus.ACTIVE,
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

    const existingDoctor = await prisma.doctor.findUnique({ where: { userId } });
    if (existingDoctor) {
      return reply.status(409).send({
        success: false,
        error: 'DOCTOR_EXISTS',
        message: 'Doctor profile already exists for this user',
      });
    }

    const existingLicense = await prisma.doctor.findUnique({ where: { licenseNumber: data.licenseNumber } });
    if (existingLicense) {
      return reply.status(409).send({
        success: false,
        error: 'LICENSE_EXISTS',
        message: 'License number already registered',
      });
    }

    const employeeId = `DOC-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`;

    const doctor = await prisma.doctor.create({
      data: {
        userId,
        employeeId,
        licenseNumber: data.licenseNumber,
        specialization: data.specialization,
        subSpecialization: data.subSpecialization,
        qualification: data.qualification,
        experienceYears: data.experienceYears,
        consultationFee: data.consultationFee,
        bio: data.bio,
        languages: data.languages,
        availableDays: data.availableDays || { mon: true, tue: true, wed: true, thu: true, fri: true, sat: true, sun: false },
        availableHours: data.availableHours || { start: '09:00', end: '17:00' },
      },
      include: { user: { select: { firstName: true, lastName: true, email: true } } },
    });

    await prisma.auditLog.create({
      data: {
        userId: request.user!.id,
        action: 'CREATE',
        resource: 'doctor',
        resourceId: doctor.id,
        newValues: { employeeId: doctor.employeeId, licenseNumber: doctor.licenseNumber, specialization: doctor.specialization },
        ipAddress: request.ip,
        userAgent: request.headers['user-agent'],
      },
    });

    logger.info({ doctorId: doctor.id, createdBy: request.user?.id }, 'Doctor created');

    return reply.status(201).send({
      success: true,
      message: 'Doctor created successfully',
      data: { doctor },
    });
  });

  app.patch('/:id', {
    schema: updateDoctorSchema,
    preHandler: [requirePermission('doctors:write')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id } = request.params as { id: string };
    const data = request.body;

    const doctor = await prisma.doctor.findUnique({ where: { id } });
    if (!doctor) {
      return reply.status(404).send({
        success: false,
        error: 'DOCTOR_NOT_FOUND',
        message: 'Doctor not found',
      });
    }

    const updatedDoctor = await prisma.doctor.update({
      where: { id },
      data: {
        ...data,
        availableDays: data.availableDays,
        availableHours: data.availableHours,
      },
      include: { user: { select: { firstName: true, lastName: true, email: true } } },
    });

    await prisma.auditLog.create({
      data: {
        userId: request.user!.id,
        action: 'UPDATE',
        resource: 'doctor',
        resourceId: id,
        newValues: data,
        ipAddress: request.ip,
        userAgent: request.headers['user-agent'],
      },
    });

    return reply.send({
      success: true,
      message: 'Doctor updated successfully',
      data: { doctor: updatedDoctor },
    });
  });

  app.delete('/:id', {
    schema: doctorParamsSchema,
    preHandler: [requireRole('SUPER_ADMIN', 'ADMIN')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id } = request.params as { id: string };

    const doctor = await prisma.doctor.findUnique({ where: { id } });
    if (!doctor) {
      return reply.status(404).send({
        success: false,
        error: 'DOCTOR_NOT_FOUND',
        message: 'Doctor not found',
      });
    }

    await prisma.user.update({
      where: { id: doctor.userId },
      data: { deletedAt: new Date(), status: UserStatus.INACTIVE },
    });

    await prisma.auditLog.create({
      data: {
        userId: request.user!.id,
        action: 'DELETE',
        resource: 'doctor',
        resourceId: id,
        oldValues: { employeeId: doctor.employeeId, licenseNumber: doctor.licenseNumber },
        ipAddress: request.ip,
        userAgent: request.headers['user-agent'],
      },
    });

    return reply.send({
      success: true,
      message: 'Doctor deleted successfully',
    });
  });

  app.get('/:id/schedule', {
    schema: {
      params: z.object({ id: z.string().uuid() }),
      query: z.object({
        page: z.coerce.number().min(1).default(1),
        limit: z.coerce.number().min(1).max(100).default(50),
        isActive: z.coerce.boolean().optional(),
      }),
    },
    preHandler: [requirePermission('doctors:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id } = request.params as { id: string };
    const { page, limit, isActive } = request.query as any;

    const doctor = await prisma.doctor.findUnique({ where: { id } });
    if (!doctor) {
      return reply.status(404).send({
        success: false,
        error: 'DOCTOR_NOT_FOUND',
        message: 'Doctor not found',
      });
    }

    const where: any = { doctorId: id };
    if (isActive !== undefined) where.isActive = isActive;

    const [schedules, total] = await Promise.all([
      prisma.doctorSchedule.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
      }),
      prisma.doctorSchedule.count({ where }),
    ]);

    return reply.send({
      success: true,
      data: {
        schedules,
        pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
      },
    });
  });

  app.post('/:id/schedule', {
    schema: z.object({
      params: z.object({ id: z.string().uuid() }),
      body: scheduleSchema.shape.body,
    }),
    preHandler: [requirePermission('doctors:write')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id } = request.params as { id: string };
    const data = request.body;

    const doctor = await prisma.doctor.findUnique({ where: { id } });
    if (!doctor) {
      return reply.status(404).send({
        success: false,
        error: 'DOCTOR_NOT_FOUND',
        message: 'Doctor not found',
      });
    }

    const existingSchedule = await prisma.doctorSchedule.findUnique({
      where: { doctorId_dayOfWeek_startTime: { doctorId: id, dayOfWeek: data.dayOfWeek, startTime: data.startTime } },
    });

    if (existingSchedule) {
      return reply.status(409).send({
        success: false,
        error: 'SCHEDULE_CONFLICT',
        message: 'Schedule already exists for this time slot',
      });
    }

    const schedule = await prisma.doctorSchedule.create({
      data: {
        doctorId: id,
        dayOfWeek: data.dayOfWeek,
        startTime: data.startTime,
        endTime: data.endTime,
        slotDuration: data.slotDuration,
        maxPatients: data.maxPatients,
        isActive: data.isActive,
        effectiveFrom: data.effectiveFrom ? new Date(data.effectiveFrom) : null,
        effectiveTo: data.effectiveTo ? new Date(data.effectiveTo) : null,
      },
    });

    return reply.status(201).send({
      success: true,
      message: 'Schedule created successfully',
      data: { schedule },
    });
  });

  app.patch('/:id/schedule/:scheduleId', {
    schema: z.object({
      params: z.object({ id: z.string().uuid(), scheduleId: z.string().uuid() }),
      body: scheduleSchema.shape.body.partial(),
    }),
    preHandler: [requirePermission('doctors:write')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id, scheduleId } = request.params as { id: string; scheduleId: string };
    const data = request.body;

    const schedule = await prisma.doctorSchedule.findFirst({
      where: { id: scheduleId, doctorId: id },
    });

    if (!schedule) {
      return reply.status(404).send({
        success: false,
        error: 'SCHEDULE_NOT_FOUND',
        message: 'Schedule not found',
      });
    }

    const updatedSchedule = await prisma.doctorSchedule.update({
      where: { id: scheduleId },
      data: {
        ...data,
        effectiveFrom: data.effectiveFrom ? new Date(data.effectiveFrom) : undefined,
        effectiveTo: data.effectiveTo ? new Date(data.effectiveTo) : undefined,
      },
    });

    return reply.send({
      success: true,
      message: 'Schedule updated successfully',
      data: { schedule: updatedSchedule },
    });
  });

  app.delete('/:id/schedule/:scheduleId', {
    schema: z.object({
      params: z.object({ id: z.string().uuid(), scheduleId: z.string().uuid() }),
    }),
    preHandler: [requirePermission('doctors:write')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id, scheduleId } = request.params as { id: string; scheduleId: string };

    const schedule = await prisma.doctorSchedule.findFirst({
      where: { id: scheduleId, doctorId: id },
    });

    if (!schedule) {
      return reply.status(404).send({
        success: false,
        error: 'SCHEDULE_NOT_FOUND',
        message: 'Schedule not found',
      });
    }

    await prisma.doctorSchedule.delete({ where: { id: scheduleId } });

    return reply.send({
      success: true,
      message: 'Schedule deleted successfully',
    });
  });

  app.get('/:id/availability', {
    schema: availabilityQuerySchema,
    preHandler: [requirePermission('doctors:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id } = request.params as { id: string };
    const { date } = request.query as { date: string };

    const doctor = await prisma.doctor.findUnique({ where: { id } });
    if (!doctor) {
      return reply.status(404).send({
        success: false,
        error: 'DOCTOR_NOT_FOUND',
        message: 'Doctor not found',
      });
    }

    const targetDate = new Date(date);
    const dayOfWeek = targetDate.getDay();

    const schedules = await prisma.doctorSchedule.findMany({
      where: { doctorId: id, dayOfWeek, isActive: true },
      orderBy: { startTime: 'asc' },
    });

    const appointments = await prisma.appointment.findMany({
      where: {
        doctorId: id,
        scheduledAt: { gte: new Date(targetDate.setHours(0, 0, 0, 0)), lt: new Date(targetDate.setHours(23, 59, 59, 999)) },
        status: { in: ['SCHEDULED', 'CONFIRMED', 'CHECKED_IN', 'IN_PROGRESS'] },
      },
      select: { scheduledAt: true, duration: true },
    });

    const bookedSlots = new Set(
      appointments.flatMap((apt) => {
        const start = new Date(apt.scheduledAt);
        const slots: string[] = [];
        for (let i = 0; i < apt.duration; i += 30) {
          const slotTime = new Date(start.getTime() + i * 60 * 1000);
          slots.push(`${String(slotTime.getHours()).padStart(2, '0')}:${String(slotTime.getMinutes()).padStart(2, '0')}`);
        }
        return slots;
      })
    );

    const availableSlots = schedules.flatMap((schedule) => {
      const slots: string[] = [];
      const [startHour, startMin] = schedule.startTime.split(':').map(Number);
      const [endHour, endMin] = schedule.endTime.split(':').map(Number);

      let current = startHour * 60 + startMin;
      const end = endHour * 60 + endMin;

      while (current + schedule.slotDuration <= end) {
        const hour = Math.floor(current / 60);
        const min = current % 60;
        const timeStr = `${String(hour).padStart(2, '0')}:${String(min).padStart(2, '0')}`;

        if (!bookedSlots.has(timeStr)) {
          slots.push(timeStr);
        }
        current += schedule.slotDuration;
      }
      return slots;
    });

    return reply.send({
      success: true,
      data: {
        date,
        availableSlots,
        schedules: schedules.map((s) => ({
          startTime: s.startTime,
          endTime: s.endTime,
          slotDuration: s.slotDuration,
          maxPatients: s.maxPatients,
        })),
      },
    });
  });

  app.get('/stats/overview', {
    preHandler: [requirePermission('doctors:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const [totalDoctors, bySpecialization, availableDoctors, avgRating, totalAppointments] = await Promise.all([
      prisma.doctor.count(),
      prisma.doctor.groupBy({ by: ['specialization'], _count: true }),
      prisma.doctor.count({ where: { isAvailable: true } }),
      prisma.doctor.aggregate({ _avg: { rating: true } }),
      prisma.appointment.count({ where: { status: { in: ['COMPLETED', 'IN_PROGRESS'] } } }),
    ]);

    return reply.send({
      success: true,
      data: {
        totalDoctors,
        availableDoctors,
        avgRating: avgRating._avg.rating || 0,
        totalAppointments,
        bySpecialization: bySpecialization.reduce((acc, s) => ({ ...acc, [s.specialization]: s._count }), {}),
      },
    });
  });
}