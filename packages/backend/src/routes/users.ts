import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../database/prisma';
import { UserRole, UserStatus, Gender } from '@prisma/client';
import { requireRole, requirePermission, AuthenticatedRequest } from '../middleware/auth';
import { logger } from '../utils/logger';

const createUserSchema = z.object({
  body: z.object({
    email: z.string().email(),
    phone: z.string().regex(/^\+?[1-9]\d{1,14}$/).optional(),
    password: z.string().min(8).max(128),
    firstName: z.string().min(1).max(100),
    lastName: z.string().min(1).max(100),
    middleName: z.string().max(100).optional(),
    dateOfBirth: z.string().datetime().optional(),
    gender: z.nativeEnum(Gender).optional(),
    role: z.nativeEnum(UserRole),
    status: z.nativeEnum(UserStatus).default(UserStatus.ACTIVE),
  }),
});

const updateUserSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    phone: z.string().regex(/^\+?[1-9]\d{1,14}$/).optional(),
    firstName: z.string().min(1).max(100).optional(),
    lastName: z.string().min(1).max(100).optional(),
    middleName: z.string().max(100).optional(),
    dateOfBirth: z.string().datetime().optional(),
    gender: z.nativeEnum(Gender).optional(),
    avatarUrl: z.string().url().optional(),
    status: z.nativeEnum(UserStatus).optional(),
    preferences: z.record(z.unknown()).optional(),
  }),
});

const updateUserRoleSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    role: z.nativeEnum(UserRole),
  }),
});

const userQuerySchema = z.object({
  query: z.object({
    page: z.coerce.number().min(1).default(1),
    limit: z.coerce.number().min(1).max(100).default(20),
    search: z.string().optional(),
    role: z.nativeEnum(UserRole).optional(),
    status: z.nativeEnum(UserStatus).optional(),
    sortBy: z.enum(['createdAt', 'updatedAt', 'firstName', 'lastName', 'email']).default('createdAt'),
    sortOrder: z.enum(['asc', 'desc']).default('desc'),
  }),
});

const userParamsSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
});

export async function userRoutes(app: FastifyInstance): Promise<void> {
  app.get('/', {
    schema: userQuerySchema,
    preHandler: [requirePermission('users:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { page, limit, search, role, status, sortBy, sortOrder } = request.query as any;

    const where: any = {
      deletedAt: null,
    };

    if (search) {
      where.OR = [
        { email: { contains: search, mode: 'insensitive' } },
        { firstName: { contains: search, mode: 'insensitive' } },
        { lastName: { contains: search, mode: 'insensitive' } },
        { phone: { contains: search } },
      ];
    }

    if (role) where.role = role;
    if (status) where.status = status;

    const [users, total] = await Promise.all([
      prisma.user.findMany({
        where,
        select: {
          id: true,
          email: true,
          phone: true,
          firstName: true,
          lastName: true,
          middleName: true,
          dateOfBirth: true,
          gender: true,
          avatarUrl: true,
          role: true,
          status: true,
          emailVerified: true,
          phoneVerified: true,
          lastLoginAt: true,
          createdAt: true,
          updatedAt: true,
        },
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { [sortBy]: sortOrder },
      }),
      prisma.user.count({ where }),
    ]);

    return reply.send({
      success: true,
      data: {
        users,
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
        },
      },
    });
  });

  app.get('/:id', {
    schema: userParamsSchema,
    preHandler: [requirePermission('users:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id } = request.params as { id: string };

    const user = await prisma.user.findUnique({
      where: { id, deletedAt: null },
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
        role: true,
        status: true,
        emailVerified: true,
        phoneVerified: true,
        mfaEnabled: true,
        lastLoginAt: true,
        failedLoginAttempts: true,
        lockedUntil: true,
        preferences: true,
        createdAt: true,
        updatedAt: true,
        doctor: {
          select: {
            id: true,
            employeeId: true,
            licenseNumber: true,
            specialization: true,
            subSpecialization: true,
            qualification: true,
            experienceYears: true,
            consultationFee: true,
            isAvailable: true,
            rating: true,
          },
        },
        nurse: {
          select: {
            id: true,
            employeeId: true,
            licenseNumber: true,
            department: true,
            shift: true,
            qualifications: true,
            experienceYears: true,
          },
        },
        patient: {
          select: {
            id: true,
            patientId: true,
            mrn: true,
            emergencyContactName: true,
            emergencyContactPhone: true,
          },
        },
      },
    });

    if (!user) {
      return reply.status(404).send({
        success: false,
        error: 'USER_NOT_FOUND',
        message: 'User not found',
      });
    }

    return reply.send({
      success: true,
      data: { user },
    });
  });

  app.post('/', {
    schema: createUserSchema,
    preHandler: [requirePermission('users:write')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { email, phone, password, firstName, lastName, middleName, dateOfBirth, gender, role, status } = request.body;

    const existingUser = await prisma.user.findFirst({
      where: {
        OR: [
          { email: email.toLowerCase() },
          ...(phone ? [{ phone }] : []),
        ],
      },
    });

    if (existingUser) {
      return reply.status(409).send({
        success: false,
        error: 'USER_EXISTS',
        message: 'User with this email or phone already exists',
      });
    }

    const bcrypt = require('bcryptjs');
    const passwordHash = await bcrypt.hash(password, 12);

    const user = await prisma.user.create({
      data: {
        email: email.toLowerCase(),
        phone,
        passwordHash,
        firstName,
        lastName,
        middleName,
        dateOfBirth: dateOfBirth ? new Date(dateOfBirth) : null,
        gender,
        role,
        status,
        emailVerified: true,
      },
    });

    if (role === UserRole.PATIENT) {
      const generatePatientId = () => {
        const timestamp = Date.now().toString(36).toUpperCase();
        const random = Math.random().toString(36).substring(2, 8).toUpperCase();
        return `PAT-${timestamp}-${random}`;
      };
      const generateMRN = () => {
        const year = new Date().getFullYear();
        const random = Math.floor(100000 + Math.random() * 900000);
        return `MRN-${year}-${random}`;
      };

      await prisma.patient.create({
        data: {
          userId: user.id,
          patientId: generatePatientId(),
          mrn: generateMRN(),
        },
      });
    }

    await prisma.auditLog.create({
      data: {
        userId: request.user!.id,
        action: 'CREATE',
        resource: 'user',
        resourceId: user.id,
        newValues: { email, role, status },
        ipAddress: request.ip,
        userAgent: request.headers['user-agent'],
      },
    });

    logger.info({ userId: user.id, createdBy: request.user?.id }, 'User created');

    return reply.status(201).send({
      success: true,
      message: 'User created successfully',
      data: { user: { id: user.id, email: user.email, firstName: user.firstName, lastName: user.lastName, role: user.role, status: user.status } },
    });
  });

  app.patch('/:id', {
    schema: updateUserSchema,
    preHandler: [requirePermission('users:write')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id } = request.params as { id: string };
    const data = request.body;

    const user = await prisma.user.findUnique({
      where: { id, deletedAt: null },
    });

    if (!user) {
      return reply.status(404).send({
        success: false,
        error: 'USER_NOT_FOUND',
        message: 'User not found',
      });
    }

    if (data.phone && data.phone !== user.phone) {
      const existingPhone = await prisma.user.findUnique({ where: { phone: data.phone } });
      if (existingPhone && existingPhone.id !== id) {
        return reply.status(409).send({
          success: false,
          error: 'PHONE_EXISTS',
          message: 'Phone number already in use',
        });
      }
    }

    const updatedUser = await prisma.user.update({
      where: { id },
      data: {
        ...data,
        dateOfBirth: data.dateOfBirth ? new Date(data.dateOfBirth) : undefined,
        preferences: data.preferences ? { ...user.preferences as any, ...data.preferences } : undefined,
      },
      select: {
        id: true,
        email: true,
        phone: true,
        firstName: true,
        lastName: true,
        middleName: true,
        dateOfBirth: true,
        gender: true,
        avatarUrl: true,
        role: true,
        status: true,
        emailVerified: true,
        phoneVerified: true,
        lastLoginAt: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    await prisma.auditLog.create({
      data: {
        userId: request.user!.id,
        action: 'UPDATE',
        resource: 'user',
        resourceId: id,
        oldValues: { email: user.email, role: user.role, status: user.status },
        newValues: data,
        ipAddress: request.ip,
        userAgent: request.headers['user-agent'],
      },
    });

    logger.info({ userId: id, updatedBy: request.user?.id }, 'User updated');

    return reply.send({
      success: true,
      message: 'User updated successfully',
      data: { user: updatedUser },
    });
  });

  app.patch('/:id/role', {
    schema: updateUserRoleSchema,
    preHandler: [requireRole('SUPER_ADMIN', 'ADMIN')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id } = request.params as { id: string };
    const { role } = request.body;

    const user = await prisma.user.findUnique({
      where: { id, deletedAt: null },
    });

    if (!user) {
      return reply.status(404).send({
        success: false,
        error: 'USER_NOT_FOUND',
        message: 'User not found',
      });
    }

    if (user.role === UserRole.SUPER_ADMIN && request.user?.role !== UserRole.SUPER_ADMIN) {
      return reply.status(403).send({
        success: false,
        error: 'FORBIDDEN',
        message: 'Cannot modify super admin role',
      });
    }

    const updatedUser = await prisma.user.update({
      where: { id },
      data: { role },
      select: { id: true, email: true, role: true },
    });

    await prisma.auditLog.create({
      data: {
        userId: request.user!.id,
        action: 'UPDATE',
        resource: 'user',
        resourceId: id,
        oldValues: { role: user.role },
        newValues: { role },
        ipAddress: request.ip,
        userAgent: request.headers['user-agent'],
      },
    });

    logger.info({ userId: id, oldRole: user.role, newRole: role, updatedBy: request.user?.id }, 'User role changed');

    return reply.send({
      success: true,
      message: 'User role updated successfully',
      data: { user: updatedUser },
    });
  });

  app.patch('/:id/status', {
    schema: z.object({
      params: z.object({ id: z.string().uuid() }),
      body: z.object({ status: z.nativeEnum(UserStatus) }),
    }),
    preHandler: [requirePermission('users:write')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id } = request.params as { id: string };
    const { status } = request.body;

    const user = await prisma.user.findUnique({
      where: { id, deletedAt: null },
    });

    if (!user) {
      return reply.status(404).send({
        success: false,
        error: 'USER_NOT_FOUND',
        message: 'User not found',
      });
    }

    const updatedUser = await prisma.user.update({
      where: { id },
      data: { status },
      select: { id: true, email: true, status: true },
    });

    await prisma.auditLog.create({
      data: {
        userId: request.user!.id,
        action: 'UPDATE',
        resource: 'user',
        resourceId: id,
        oldValues: { status: user.status },
        newValues: { status },
        ipAddress: request.ip,
        userAgent: request.headers['user-agent'],
      },
    });

    return reply.send({
      success: true,
      message: 'User status updated successfully',
      data: { user: updatedUser },
    });
  });

  app.delete('/:id', {
    schema: userParamsSchema,
    preHandler: [requireRole('SUPER_ADMIN', 'ADMIN')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id } = request.params as { id: string };

    const user = await prisma.user.findUnique({
      where: { id, deletedAt: null },
    });

    if (!user) {
      return reply.status(404).send({
        success: false,
        error: 'USER_NOT_FOUND',
        message: 'User not found',
      });
    }

    if (user.id === request.user?.id) {
      return reply.status(400).send({
        success: false,
        error: 'SELF_DELETE',
        message: 'Cannot delete your own account',
      });
    }

    if (user.role === UserRole.SUPER_ADMIN && request.user?.role !== UserRole.SUPER_ADMIN) {
      return reply.status(403).send({
        success: false,
        error: 'FORBIDDEN',
        message: 'Cannot delete super admin',
      });
    }

    await prisma.user.update({
      where: { id },
      data: { deletedAt: new Date(), status: UserStatus.INACTIVE },
    });

    await prisma.session.updateMany({
      where: { userId: id, revokedAt: null },
      data: { revokedAt: new Date() },
    });

    await prisma.auditLog.create({
      data: {
        userId: request.user!.id,
        action: 'DELETE',
        resource: 'user',
        resourceId: id,
        oldValues: { email: user.email, role: user.role },
        ipAddress: request.ip,
        userAgent: request.headers['user-agent'],
      },
    });

    logger.info({ userId: id, deletedBy: request.user?.id }, 'User deleted');

    return reply.send({
      success: true,
      message: 'User deleted successfully',
    });
  });

  app.get('/:id/audit-logs', {
    schema: z.object({
      params: z.object({ id: z.string().uuid() }),
      query: z.object({
        page: z.coerce.number().min(1).default(1),
        limit: z.coerce.number().min(1).max(100).default(20),
        action: z.nativeEnum(require('../prisma/schema.prisma').AuditAction).optional(),
        startDate: z.string().datetime().optional(),
        endDate: z.string().datetime().optional(),
      }),
    }),
    preHandler: [requirePermission('users:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { id } = request.params as { id: string };
    const { page, limit, action, startDate, endDate } = request.query as any;

    const where: any = { userId: id };

    if (action) where.action = action;
    if (startDate || endDate) {
      where.createdAt = {};
      if (startDate) where.createdAt.gte = new Date(startDate);
      if (endDate) where.createdAt.lte = new Date(endDate);
    }

    const [logs, total] = await Promise.all([
      prisma.auditLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.auditLog.count({ where }),
    ]);

    return reply.send({
      success: true,
      data: {
        logs,
        pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
      },
    });
  });

  app.get('/stats/overview', {
    preHandler: [requirePermission('users:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const [totalUsers, byRole, byStatus, recentLogins] = await Promise.all([
      prisma.user.count({ where: { deletedAt: null } }),
      prisma.user.groupBy({ by: ['role'], where: { deletedAt: null }, _count: true }),
      prisma.user.groupBy({ by: ['status'], where: { deletedAt: null }, _count: true }),
      prisma.user.count({
        where: {
          deletedAt: null,
          lastLoginAt: { gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) },
        },
      }),
    ]);

    return reply.send({
      success: true,
      data: {
        totalUsers,
        byRole: byRole.reduce((acc, r) => ({ ...acc, [r.role]: r._count }), {}),
        byStatus: byStatus.reduce((acc, s) => ({ ...acc, [s.status]: s._count }), {}),
        recentLogins,
      },
    });
  });
}