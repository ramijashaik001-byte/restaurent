import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import bcrypt from 'bcryptjs';
import { prisma } from '../database/prisma';
import { config } from '../config';
import { UserRole, UserStatus } from '@prisma/client';
import { logger } from '../utils/logger';
import { requireRole } from '../middleware/auth';

const loginSchema = z.object({
  body: z.object({
    email: z.string().email(),
    password: z.string().min(8),
    rememberMe: z.boolean().optional(),
  }),
});

const registerSchema = z.object({
  body: z.object({
    email: z.string().email(),
    phone: z.string().regex(/^\+?[1-9]\d{1,14}$/).optional(),
    password: z.string().min(8).max(128),
    firstName: z.string().min(1).max(100),
    lastName: z.string().min(1).max(100),
    middleName: z.string().max(100).optional(),
    dateOfBirth: z.string().datetime().optional(),
    gender: z.enum(['MALE', 'FEMALE', 'OTHER', 'PREFER_NOT_TO_SAY']).optional(),
    role: z.enum(['PATIENT', 'DOCTOR', 'NURSE', 'PHARMACIST', 'LAB_TECHNICIAN', 'RECEPTIONIST', 'BILLING_OFFICER', 'INVENTORY_MANAGER']).optional(),
  }),
});

const refreshSchema = z.object({
  body: z.object({
    refreshToken: z.string(),
  }),
});

const forgotPasswordSchema = z.object({
  body: z.object({
    email: z.string().email(),
  }),
});

const resetPasswordSchema = z.object({
  body: z.object({
    token: z.string(),
    password: z.string().min(8).max(128),
    confirmPassword: z.string(),
  }).refine(data => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  }),
});

const verifyEmailSchema = z.object({
  body: z.object({
    token: z.string(),
  }),
});

const resendVerificationSchema = z.object({
  body: z.object({
    email: z.string().email(),
  }),
});

const changePasswordSchema = z.object({
  body: z.object({
    currentPassword: z.string(),
    newPassword: z.string().min(8).max(128),
    confirmPassword: z.string(),
  }).refine(data => data.newPassword === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  }),
});

const setupMfaSchema = z.object({
  body: z.object({
    enable: z.boolean(),
  }),
});

const verifyMfaSchema = z.object({
  body: z.object({
    token: z.string().length(6),
  }),
});

function generateTokens(user: { id: string; email: string; role: UserRole }, rememberMe = false) {
  const accessToken = app.jwt.sign(
    { sub: user.id, email: user.email, role: user.role },
    { expiresIn: rememberMe ? '30d' : config.JWT_EXPIRES_IN }
  );

  const refreshToken = app.jwt.sign(
    { sub: user.id, type: 'refresh' },
    { expiresIn: rememberMe ? '90d' : config.JWT_REFRESH_EXPIRES_IN, key: config.JWT_REFRESH_SECRET }
  );

  return { accessToken, refreshToken };
}

function generateVerificationToken(): string {
  return Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15);
}

function generatePatientId(): string {
  const timestamp = Date.now().toString(36).toUpperCase();
  const random = Math.random().toString(36).substring(2, 8).toUpperCase();
  return `PAT-${timestamp}-${random}`;
}

function generateMRN(): string {
  const year = new Date().getFullYear();
  const random = Math.floor(100000 + Math.random() * 900000);
  return `MRN-${year}-${random}`;
}

let app: FastifyInstance;

export async function authRoutes(fastify: FastifyInstance): Promise<void> {
  app = fastify;

  fastify.post('/login', {
    schema: loginSchema,
    config: { rateLimit: { max: 5, timeWindow: 60000 } },
  }, async (request, reply) => {
    const { email, password, rememberMe } = request.body;

    const user = await prisma.user.findUnique({
      where: { email: email.toLowerCase() },
    });

    if (!user) {
      await prisma.auditLog.create({
        data: {
          userId: 'unknown',
          action: 'LOGIN',
          resource: 'auth',
          newValues: { email, success: false, reason: 'user_not_found' },
          ipAddress: request.ip,
          userAgent: request.headers['user-agent'],
        },
      });

      return reply.status(401).send({
        success: false,
        error: 'INVALID_CREDENTIALS',
        message: 'Invalid email or password',
      });
    }

    const isValidPassword = await bcrypt.compare(password, user.passwordHash);

    if (!isValidPassword) {
      await prisma.user.update({
        where: { id: user.id },
        data: {
          failedLoginAttempts: { increment: 1 },
          lockedUntil: user.failedLoginAttempts >= 4 ? new Date(Date.now() + 30 * 60 * 1000) : null,
        },
      });

      await prisma.auditLog.create({
        data: {
          userId: user.id,
          action: 'LOGIN',
          resource: 'auth',
          newValues: { email, success: false, reason: 'invalid_password' },
          ipAddress: request.ip,
          userAgent: request.headers['user-agent'],
        },
      });

      return reply.status(401).send({
        success: false,
        error: 'INVALID_CREDENTIALS',
        message: 'Invalid email or password',
      });
    }

    if (user.status !== UserStatus.ACTIVE) {
      return reply.status(403).send({
        success: false,
        error: 'ACCOUNT_INACTIVE',
        message: 'Account is not active. Please contact administrator.',
      });
    }

    if (user.lockedUntil && user.lockedUntil > new Date()) {
      return reply.status(423).send({
        success: false,
        error: 'ACCOUNT_LOCKED',
        message: 'Account temporarily locked due to failed attempts. Try again later.',
      });
    }

    await prisma.user.update({
      where: { id: user.id },
      data: {
        lastLoginAt: new Date(),
        failedLoginAttempts: 0,
        lockedUntil: null,
      },
    });

    const tokens = generateTokens(user, rememberMe);

    await prisma.session.create({
      data: {
        userId: user.id,
        token: tokens.refreshToken,
        userAgent: request.headers['user-agent'],
        ipAddress: request.ip,
        expiresAt: new Date(Date.now() + (rememberMe ? 90 : 7) * 24 * 60 * 60 * 1000),
      },
    });

    await prisma.auditLog.create({
      data: {
        userId: user.id,
        action: 'LOGIN',
        resource: 'auth',
        newValues: { email, success: true },
        ipAddress: request.ip,
        userAgent: request.headers['user-agent'],
      },
    });

    logger.info({ userId: user.id, email: user.email }, 'User logged in');

    return reply.send({
      success: true,
      message: 'Login successful',
      data: {
        user: {
          id: user.id,
          email: user.email,
          firstName: user.firstName,
          lastName: user.lastName,
          role: user.role,
          status: user.status,
          emailVerified: user.emailVerified,
          phoneVerified: user.phoneVerified,
          mfaEnabled: user.mfaEnabled,
        },
        tokens,
      },
    });
  });

  fastify.post('/register', {
    schema: registerSchema,
    config: { rateLimit: { max: 3, timeWindow: 3600000 } },
  }, async (request, reply) => {
    const { email, phone, password, firstName, lastName, middleName, dateOfBirth, gender, role } = request.body;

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

    const passwordHash = await bcrypt.hash(password, config.BCRYPT_ROUNDS);
    const verificationToken = generateVerificationToken();

    const user = await prisma.user.create({
      data: {
        email: email.toLowerCase(),
        phone,
        passwordHash,
        firstName,
        lastName,
        middleName,
        dateOfBirth: dateOfBirth ? new Date(dateOfBirth) : null,
        gender: gender as any,
        role: (role as UserRole) || UserRole.PATIENT,
        status: UserStatus.PENDING_VERIFICATION,
      },
    });

    if (role === 'PATIENT' || !role) {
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
        userId: user.id,
        action: 'CREATE',
        resource: 'user',
        resourceId: user.id,
        newValues: { email, role: user.role },
        ipAddress: request.ip,
        userAgent: request.headers['user-agent'],
      },
    });

    // TODO: Send verification email

    return reply.status(201).send({
      success: true,
      message: 'Registration successful. Please verify your email.',
      data: {
        user: {
          id: user.id,
          email: user.email,
          firstName: user.firstName,
          lastName: user.lastName,
          role: user.role,
          status: user.status,
          emailVerified: user.emailVerified,
        },
      },
    });
  });

  fastify.post('/refresh', {
    schema: refreshSchema,
  }, async (request, reply) => {
    const { refreshToken } = request.body;

    try {
      const decoded = fastify.jwt.verify<{ sub: string; type: string }>(refreshToken, {
        key: config.JWT_REFRESH_SECRET,
      });

      if (decoded.type !== 'refresh') {
        return reply.status(401).send({
          success: false,
          error: 'INVALID_TOKEN',
          message: 'Invalid token type',
        });
      }

      const session = await prisma.session.findUnique({
        where: { token: refreshToken },
      });

      if (!session || session.revokedAt || session.expiresAt < new Date()) {
        return reply.status(401).send({
          success: false,
          error: 'SESSION_EXPIRED',
          message: 'Session expired or revoked',
        });
      }

      const user = await prisma.user.findUnique({
        where: { id: decoded.sub },
        select: { id: true, email: true, role: true, status: true },
      });

      if (!user || user.status !== UserStatus.ACTIVE) {
        return reply.status(401).send({
          success: false,
          error: 'USER_INACTIVE',
          message: 'User not found or inactive',
        });
      }

      await prisma.session.update({
        where: { id: session.id },
        data: { revokedAt: new Date() },
      });

      const tokens = generateTokens(user);

      await prisma.session.create({
        data: {
          userId: user.id,
          token: tokens.refreshToken,
          userAgent: request.headers['user-agent'],
          ipAddress: request.ip,
          expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        },
      });

      return reply.send({
        success: true,
        message: 'Tokens refreshed',
        data: { tokens },
      });
    } catch (error) {
      return reply.status(401).send({
        success: false,
        error: 'INVALID_REFRESH_TOKEN',
        message: 'Invalid or expired refresh token',
      });
    }
  });

  fastify.post('/logout', {
    preHandler: [async (request, reply) => {
      const authHeader = request.headers.authorization;
      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return reply.status(401).send({ success: false, error: 'UNAUTHORIZED', message: 'Authentication required' });
      }
    }],
  }, async (request, reply) => {
    const token = request.headers.authorization!.substring(7);

    await prisma.session.updateMany({
      where: { token, userId: (request as any).user?.id },
      data: { revokedAt: new Date() },
    });

    await prisma.auditLog.create({
      data: {
        userId: (request as any).user?.id || 'unknown',
        action: 'LOGOUT',
        resource: 'auth',
        ipAddress: request.ip,
        userAgent: request.headers['user-agent'],
      },
    });

    return reply.send({
      success: true,
      message: 'Logged out successfully',
    });
  });

  fastify.post('/logout-all', {
    preHandler: [async (request, reply) => {
      const authHeader = request.headers.authorization;
      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return reply.status(401).send({ success: false, error: 'UNAUTHORIZED', message: 'Authentication required' });
      }
    }],
  }, async (request, reply) => {
    const userId = (request as any).user?.id;

    await prisma.session.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });

    await prisma.auditLog.create({
      data: {
        userId,
        action: 'LOGOUT',
        resource: 'auth',
        newValues: { allDevices: true },
        ipAddress: request.ip,
        userAgent: request.headers['user-agent'],
      },
    });

    return reply.send({
      success: true,
      message: 'Logged out from all devices',
    });
  });

  fastify.post('/forgot-password', {
    schema: forgotPasswordSchema,
    config: { rateLimit: { max: 2, timeWindow: 3600000 } },
  }, async (request, reply) => {
    const { email } = request.body;

    const user = await prisma.user.findUnique({
      where: { email: email.toLowerCase() },
    });

    if (!user) {
      return reply.send({
        success: true,
        message: 'If the email exists, a reset link will be sent',
      });
    }

    const resetToken = generateVerificationToken();
    const resetTokenExpiry = new Date(Date.now() + 60 * 60 * 1000);

    await prisma.user.update({
      where: { id: user.id },
      data: {
        mfaSecret: resetToken, // Reusing field for password reset token
        lockedUntil: resetTokenExpiry, // Reusing field for token expiry
      },
    });

    // TODO: Send reset email

    await prisma.auditLog.create({
      data: {
        userId: user.id,
        action: 'UPDATE',
        resource: 'auth',
        newValues: { action: 'password_reset_requested' },
        ipAddress: request.ip,
        userAgent: request.headers['user-agent'],
      },
    });

    return reply.send({
      success: true,
      message: 'If the email exists, a reset link will be sent',
    });
  });

  fastify.post('/reset-password', {
    schema: resetPasswordSchema,
  }, async (request, reply) => {
    const { token, password } = request.body;

    const user = await prisma.user.findFirst({
      where: {
        mfaSecret: token,
        lockedUntil: { gt: new Date() },
      },
    });

    if (!user) {
      return reply.status(400).send({
        success: false,
        error: 'INVALID_TOKEN',
        message: 'Invalid or expired reset token',
      });
    }

    const passwordHash = await bcrypt.hash(password, config.BCRYPT_ROUNDS);

    await prisma.user.update({
      where: { id: user.id },
      data: {
        passwordHash,
        mfaSecret: null,
        lockedUntil: null,
        failedLoginAttempts: 0,
      },
    });

    await prisma.session.updateMany({
      where: { userId: user.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });

    await prisma.auditLog.create({
      data: {
        userId: user.id,
        action: 'UPDATE',
        resource: 'auth',
        newValues: { action: 'password_reset_completed' },
        ipAddress: request.ip,
        userAgent: request.headers['user-agent'],
      },
    });

    return reply.send({
      success: true,
      message: 'Password reset successful',
    });
  });

  fastify.post('/verify-email', {
    schema: verifyEmailSchema,
  }, async (request, reply) => {
    const { token } = request.body;

    const user = await prisma.user.findFirst({
      where: { mfaSecret: token },
    });

    if (!user) {
      return reply.status(400).send({
        success: false,
        error: 'INVALID_TOKEN',
        message: 'Invalid or expired verification token',
      });
    }

    await prisma.user.update({
      where: { id: user.id },
      data: {
        emailVerified: true,
        mfaSecret: null,
        status: UserStatus.ACTIVE,
      },
    });

    await prisma.auditLog.create({
      data: {
        userId: user.id,
        action: 'UPDATE',
        resource: 'auth',
        newValues: { action: 'email_verified' },
        ipAddress: request.ip,
        userAgent: request.headers['user-agent'],
      },
    });

    return reply.send({
      success: true,
      message: 'Email verified successfully',
    });
  });

  fastify.post('/resend-verification', {
    schema: resendVerificationSchema,
    config: { rateLimit: { max: 2, timeWindow: 3600000 } },
  }, async (request, reply) => {
    const { email } = request.body;

    const user = await prisma.user.findUnique({
      where: { email: email.toLowerCase() },
    });

    if (!user || user.emailVerified) {
      return reply.send({
        success: true,
        message: 'If the email exists and is not verified, a new verification link will be sent',
      });
    }

    const verificationToken = generateVerificationToken();

    await prisma.user.update({
      where: { id: user.id },
      data: { mfaSecret: verificationToken },
    });

    // TODO: Send verification email

    return reply.send({
      success: true,
      message: 'If the email exists and is not verified, a new verification link will be sent',
    });
  });

  fastify.post('/change-password', {
    schema: changePasswordSchema,
    preHandler: [async (request, reply) => {
      const authHeader = request.headers.authorization;
      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return reply.status(401).send({ success: false, error: 'UNAUTHORIZED', message: 'Authentication required' });
      }
    }],
  }, async (request, reply) => {
    const { currentPassword, newPassword } = request.body;
    const userId = (request as any).user?.id;

    const user = await prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user) {
      return reply.status(404).send({
        success: false,
        error: 'USER_NOT_FOUND',
        message: 'User not found',
      });
    }

    const isValidPassword = await bcrypt.compare(currentPassword, user.passwordHash);

    if (!isValidPassword) {
      return reply.status(401).send({
        success: false,
        error: 'INVALID_PASSWORD',
        message: 'Current password is incorrect',
      });
    }

    const passwordHash = await bcrypt.hash(newPassword, config.BCRYPT_ROUNDS);

    await prisma.user.update({
      where: { id: userId },
      data: { passwordHash },
    });

    await prisma.session.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });

    await prisma.auditLog.create({
      data: {
        userId,
        action: 'UPDATE',
        resource: 'auth',
        newValues: { action: 'password_changed' },
        ipAddress: request.ip,
        userAgent: request.headers['user-agent'],
      },
    });

    return reply.send({
      success: true,
      message: 'Password changed successfully',
    });
  });

  fastify.get('/me', {
    preHandler: [async (request, reply) => {
      const authHeader = request.headers.authorization;
      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return reply.status(401).send({ success: false, error: 'UNAUTHORIZED', message: 'Authentication required' });
      }
    }],
  }, async (request, reply) => {
    const userId = (request as any).user?.id;

    const user = await prisma.user.findUnique({
      where: { id: userId },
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
        preferences: true,
        createdAt: true,
        updatedAt: true,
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

  fastify.post('/mfa/setup', {
    schema: setupMfaSchema,
    preHandler: [async (request, reply) => {
      const authHeader = request.headers.authorization;
      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return reply.status(401).send({ success: false, error: 'UNAUTHORIZED', message: 'Authentication required' });
      }
    }],
  }, async (request, reply) => {
    const { enable } = request.body;
    const userId = (request as any).user?.id;

    if (enable) {
      const secret = generateVerificationToken().substring(0, 32);
      const backupCodes = Array.from({ length: 10 }, () => generateVerificationToken().substring(0, 8));

      await prisma.user.update({
        where: { id: userId },
        data: {
          mfaSecret: secret,
          mfaEnabled: true,
          backupCodes,
        },
      });

      // TODO: Generate QR code for authenticator app

      return reply.send({
        success: true,
        message: 'MFA enabled',
        data: {
          secret,
          backupCodes,
          qrCode: `otpauth://totp/HealthcarePlatform:${(request as any).user?.email}?secret=${secret}&issuer=HealthcarePlatform`,
        },
      });
    } else {
      await prisma.user.update({
        where: { id: userId },
        data: {
          mfaSecret: null,
          mfaEnabled: false,
          backupCodes: [],
        },
      });

      return reply.send({
        success: true,
        message: 'MFA disabled',
      });
    }
  });

  fastify.post('/mfa/verify', {
    schema: verifyMfaSchema,
    preHandler: [async (request, reply) => {
      const authHeader = request.headers.authorization;
      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return reply.status(401).send({ success: false, error: 'UNAUTHORIZED', message: 'Authentication required' });
      }
    }],
  }, async (request, reply) => {
    const { token } = request.body;
    const userId = (request as any).user?.id;

    const user = await prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user || !user.mfaEnabled || !user.mfaSecret) {
      return reply.status(400).send({
        success: false,
        error: 'MFA_NOT_ENABLED',
        message: 'MFA is not enabled for this account',
      });
    }

    // TODO: Implement actual TOTP verification
    // For now, accept any 6-digit token for demo
    const isValid = token.length === 6 && /^\d{6}$/.test(token);

    if (!isValid) {
      return reply.status(401).send({
        success: false,
        error: 'INVALID_MFA_TOKEN',
        message: 'Invalid MFA token',
      });
    }

    return reply.send({
      success: true,
      message: 'MFA verified',
    });
  });

  fastify.get('/sessions', {
    preHandler: [async (request, reply) => {
      const authHeader = request.headers.authorization;
      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return reply.status(401).send({ success: false, error: 'UNAUTHORIZED', message: 'Authentication required' });
      }
    }],
  }, async (request, reply) => {
    const userId = (request as any).user?.id;

    const sessions = await prisma.session.findMany({
      where: { userId, revokedAt: null },
      select: {
        id: true,
        userAgent: true,
        ipAddress: true,
        createdAt: true,
        expiresAt: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    return reply.send({
      success: true,
      data: { sessions },
    });
  });

  fastify.delete('/sessions/:sessionId', {
    preHandler: [async (request, reply) => {
      const authHeader = request.headers.authorization;
      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return reply.status(401).send({ success: false, error: 'UNAUTHORIZED', message: 'Authentication required' });
      }
    }],
  }, async (request, reply) => {
    const { sessionId } = request.params as { sessionId: string };
    const userId = (request as any).user?.id;

    const session = await prisma.session.findFirst({
      where: { id: sessionId, userId },
    });

    if (!session) {
      return reply.status(404).send({
        success: false,
        error: 'SESSION_NOT_FOUND',
        message: 'Session not found',
      });
    }

    await prisma.session.update({
      where: { id: sessionId },
      data: { revokedAt: new Date() },
    });

    return reply.send({
      success: true,
      message: 'Session revoked',
    });
  });
}