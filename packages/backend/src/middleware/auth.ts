import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { prisma } from '../database/prisma';
import { config } from '../config';
import { UserRole, UserStatus } from '@prisma/client';

export interface AuthenticatedRequest extends FastifyRequest {
  user?: {
    id: string;
    email: string;
    role: UserRole;
    status: UserStatus;
  };
  token?: string;
}

export async function setupAuth(app: FastifyInstance): Promise<void> {
  app.decorateRequest('user', null);
  app.decorateRequest('token', null);

  app.addHook('preHandler', async (request: AuthenticatedRequest, reply) => {
    const publicPaths = [
      '/health',
      '/ready',
      '/documentation',
      '/auth/login',
      '/auth/register',
      '/auth/refresh',
      '/auth/forgot-password',
      '/auth/reset-password',
      '/auth/verify-email',
      '/auth/resend-verification',
    ];

    const isPublicPath = publicPaths.some(path => request.url.startsWith(path));
    const isSwaggerPath = request.url.startsWith('/documentation/');

    if (isPublicPath || isSwaggerPath) {
      return;
    }

    try {
      const authHeader = request.headers.authorization;
      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return reply.status(401).send({
          success: false,
          error: 'UNAUTHORIZED',
          message: 'Authentication required',
        });
      }

      const token = authHeader.substring(7);
      const decoded = await app.jwt.verify<{ sub: string; email: string; role: UserRole }>(token);

      const user = await prisma.user.findUnique({
        where: { id: decoded.sub },
        select: {
          id: true,
          email: true,
          role: true,
          status: true,
          emailVerified: true,
        },
      });

      if (!user) {
        return reply.status(401).send({
          success: false,
          error: 'UNAUTHORIZED',
          message: 'User not found',
        });
      }

      if (user.status !== UserStatus.ACTIVE) {
        return reply.status(403).send({
          success: false,
          error: 'FORBIDDEN',
          message: 'Account is not active',
        });
      }

      if (!user.emailVerified && request.url !== '/auth/verify-email') {
        return reply.status(403).send({
          success: false,
          error: 'EMAIL_NOT_VERIFIED',
          message: 'Please verify your email address',
        });
      }

      request.user = {
        id: user.id,
        email: user.email,
        role: user.role,
        status: user.status,
      };
      request.token = token;
    } catch (error) {
      if (error instanceof Error && error.name === 'JsonWebTokenError') {
        return reply.status(401).send({
          success: false,
          error: 'INVALID_TOKEN',
          message: 'Invalid or expired token',
        });
      }
      if (error instanceof Error && error.name === 'TokenExpiredError') {
        return reply.status(401).send({
          success: false,
          error: 'TOKEN_EXPIRED',
          message: 'Token has expired',
        });
      }
      request.log.error(error, 'Authentication error');
      return reply.status(500).send({
        success: false,
        error: 'AUTH_ERROR',
        message: 'Authentication failed',
      });
    }
  });
}

export function requireRole(...allowedRoles: UserRole[]) {
  return async function (request: AuthenticatedRequest, reply: FastifyReply) {
    if (!request.user) {
      return reply.status(401).send({
        success: false,
        error: 'UNAUTHORIZED',
        message: 'Authentication required',
      });
    }

    if (!allowedRoles.includes(request.user.role)) {
      return reply.status(403).send({
        success: false,
        error: 'FORBIDDEN',
        message: 'Insufficient permissions',
      });
    }
  };
}

export function requirePermission(permission: string) {
  return async function (request: AuthenticatedRequest, reply: FastifyReply) {
    if (!request.user) {
      return reply.status(401).send({
        success: false,
        error: 'UNAUTHORIZED',
        message: 'Authentication required',
      });
    }

    const rolePermissions: Record<UserRole, string[]> = {
      SUPER_ADMIN: ['*'],
      ADMIN: [
        'users:read', 'users:write', 'users:delete',
        'patients:read', 'patients:write',
        'doctors:read', 'doctors:write',
        'appointments:read', 'appointments:write', 'appointments:delete',
        'admissions:read', 'admissions:write',
        'prescriptions:read', 'prescriptions:write',
        'pharmacy:read', 'pharmacy:write',
        'laboratory:read', 'laboratory:write',
        'imaging:read', 'imaging:write',
        'billing:read', 'billing:write',
        'insurance:read', 'insurance:write',
        'inventory:read', 'inventory:write',
        'reports:read',
        'settings:read', 'settings:write',
      ],
      DOCTOR: [
        'patients:read',
        'appointments:read', 'appointments:write',
        'prescriptions:read', 'prescriptions:write',
        'admissions:read', 'admissions:write',
        'patient-notes:read', 'patient-notes:write',
        'vital-signs:read', 'vital-signs:write',
        'lab-orders:read', 'lab-orders:write',
        'imaging-orders:read', 'imaging-orders:write',
        'surgeries:read', 'surgeries:write',
      ],
      NURSE: [
        'patients:read',
        'appointments:read',
        'vital-signs:read', 'vital-signs:write',
        'patient-assignments:read', 'patient-assignments:write',
        'medication-orders:read',
        'patient-notes:read', 'patient-notes:write',
      ],
      PHARMACIST: [
        'prescriptions:read',
        'pharmacy:read', 'pharmacy:write',
        'dispensing:read', 'dispensing:write',
        'medications:read',
      ],
      LAB_TECHNICIAN: [
        'lab-orders:read', 'lab-orders:write',
        'lab-results:read', 'lab-results:write',
        'lab-tests:read',
      ],
      RECEPTIONIST: [
        'patients:read', 'patients:write',
        'appointments:read', 'appointments:write', 'appointments:delete',
        'doctors:read',
      ],
      BILLING_OFFICER: [
        'billing:read', 'billing:write',
        'payments:read', 'payments:write',
        'insurance:read', 'insurance:write',
        'patients:read',
      ],
      INVENTORY_MANAGER: [
        'inventory:read', 'inventory:write',
        'purchase-orders:read', 'purchase-orders:write',
        'vendors:read', 'vendors:write',
      ],
      PATIENT: [
        'own-appointments:read', 'own-appointments:write',
        'own-prescriptions:read',
        'own-lab-results:read',
        'own-imaging-results:read',
        'own-bills:read',
        'own-payments:read', 'own-payments:write',
        'own-profile:read', 'own-profile:write',
      ],
      INSURANCE_PROVIDER: [
        'claims:read', 'claims:write',
        'policies:read',
      ],
    };

    const permissions = rolePermissions[request.user.role] || [];
    if (!permissions.includes('*') && !permissions.includes(permission)) {
      return reply.status(403).send({
        success: false,
        error: 'FORBIDDEN',
        message: `Permission denied: ${permission}`,
      });
    }
  };
}

export const optionalAuth = async function (request: AuthenticatedRequest, reply: FastifyReply) {
  const authHeader = request.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return;
  }

  try {
    const token = authHeader.substring(7);
    const decoded = await request.server.jwt.verify<{ sub: string; email: string; role: UserRole }>(token);

    const user = await prisma.user.findUnique({
      where: { id: decoded.sub },
      select: {
        id: true,
        email: true,
        role: true,
        status: true,
      },
    });

    if (user && user.status === UserStatus.ACTIVE) {
      request.user = {
        id: user.id,
        email: user.email,
        role: user.role,
        status: user.status,
      };
      request.token = token;
    }
  } catch {
    // Ignore errors for optional auth
  }
};