import { FastifyInstance } from 'fastify';
import { prisma } from '../database/prisma';
import { config } from '../config';

export async function healthRoutes(app: FastifyInstance): Promise<void> {
  app.get('/health', {
    schema: {
      tags: ['Health'],
      summary: 'Health check endpoint',
      response: {
        200: {
          type: 'object',
          properties: {
            success: { type: 'boolean' },
            status: { type: 'string' },
            timestamp: { type: 'string', format: 'date-time' },
            uptime: { type: 'number' },
            environment: { type: 'string' },
            version: { type: 'string' },
          },
        },
      },
    },
  }, async () => {
    return {
      success: true,
      status: 'healthy',
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      environment: config.NODE_ENV,
      version: '1.0.0',
    };
  });

  app.get('/ready', {
    schema: {
      tags: ['Health'],
      summary: 'Readiness check endpoint',
      response: {
        200: {
          type: 'object',
          properties: {
            success: { type: 'boolean' },
            status: { type: 'string' },
            checks: {
              type: 'object',
              properties: {
                database: { type: 'boolean' },
                redis: { type: 'boolean' },
              },
            },
          },
        },
        503: {
          type: 'object',
          properties: {
            success: { type: 'boolean' },
            status: { type: 'string' },
            checks: {
              type: 'object',
              properties: {
                database: { type: 'boolean' },
                redis: { type: 'boolean' },
              },
            },
          },
        },
      },
    },
  }, async (request, reply) => {
    const checks = {
      database: false,
      redis: false,
    };

    try {
      await prisma.$queryRaw`SELECT 1`;
      checks.database = true;
    } catch {
      checks.database = false;
    }

    // Redis check would go here if configured
    checks.redis = true;

    const isReady = checks.database && checks.redis;

    if (!isReady) {
      reply.status(503);
    }

    return {
      success: isReady,
      status: isReady ? 'ready' : 'not ready',
      checks,
    };
  });

  app.get('/info', {
    schema: {
      tags: ['Health'],
      summary: 'Application info',
      response: {
        200: {
          type: 'object',
          properties: {
            success: { type: 'boolean' },
            name: { type: 'string' },
            version: { type: 'string' },
            description: { type: 'string' },
            environment: { type: 'string' },
            nodeVersion: { type: 'string' },
            platform: { type: 'string' },
            memory: { type: 'object' },
          },
        },
      },
    },
  }, async () => {
    return {
      success: true,
      name: 'Healthcare Platform',
      version: '1.0.0',
      description: 'Comprehensive Hospital Management System',
      environment: config.NODE_ENV,
      nodeVersion: process.version,
      platform: process.platform,
      memory: process.memoryUsage(),
    };
  });
}