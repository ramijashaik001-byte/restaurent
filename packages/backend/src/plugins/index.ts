import { FastifyInstance } from 'fastify';
import fp from 'fastify-plugin';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import sensible from '@fastify/sensible';
import jwt from '@fastify/jwt';
import multipart from '@fastify/multipart';
import swagger from '@fastify/swagger';
import swaggerUI from '@fastify/swagger-ui';
import { config } from '../config';
import { prisma } from '../database/prisma';

export async function registerPlugins(app: FastifyInstance): Promise<void> {
  await app.register(sensible);

  await app.register(helmet, {
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        scriptSrc: ["'self'"],
        imgSrc: ["'self'", 'data:', 'https:'],
        connectSrc: ["'self'"],
        fontSrc: ["'self'"],
        objectSrc: ["'none'"],
        mediaSrc: ["'self'"],
        frameSrc: ["'none'"],
      },
    },
    crossOriginEmbedderPolicy: false,
  });

  await app.register(cors, {
    origin: config.CORS_ORIGIN,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
  });

  await app.register(rateLimit, {
    max: config.RATE_LIMIT_MAX,
    timeWindow: config.RATE_LIMIT_WINDOW,
    errorMessage: 'Too many requests, please try again later.',
    keyGenerator: (request) => request.ip,
    skipOnError: true,
  });

  await app.register(jwt, {
    secret: config.JWT_SECRET,
    sign: { expiresIn: config.JWT_EXPIRES_IN },
    verify: { maxTokenAge: config.JWT_EXPIRES_IN },
  });

  await app.register(multipart, {
    limits: {
      fileSize: config.UPLOAD_MAX_SIZE,
      files: 10,
    },
  });

  if (config.SWAGGER_ENABLED) {
    await app.register(swagger, {
      openapi: {
        info: {
          title: 'Healthcare Platform API',
          description: 'Comprehensive Hospital Management System API',
          version: '1.0.0',
          contact: {
            name: 'Healthcare Platform Team',
            email: 'support@healthcare-platform.com',
          },
          license: {
            name: 'MIT',
            url: 'https://opensource.org/licenses/MIT',
          },
        },
        servers: [
          {
            url: `http://${config.HOST}:${config.PORT}`,
            description: 'Development server',
          },
        ],
        components: {
          securitySchemes: {
            bearerAuth: {
              type: 'http',
              scheme: 'bearer',
              bearerFormat: 'JWT',
            },
          },
        },
        security: [{ bearerAuth: [] }],
        tags: [
          { name: 'Authentication', description: 'User authentication and authorization' },
          { name: 'Users', description: 'User management' },
          { name: 'Patients', description: 'Patient management' },
          { name: 'Doctors', description: 'Doctor management' },
          { name: 'Appointments', description: 'Appointment scheduling' },
          { name: 'Admissions', description: 'Inpatient admissions' },
          { name: 'Prescriptions', description: 'Prescription management' },
          { name: 'Pharmacy', description: 'Pharmacy operations' },
          { name: 'Laboratory', description: 'Laboratory services' },
          { name: 'Imaging', description: 'Radiology/Imaging services' },
          { name: 'Billing', description: 'Billing and payments' },
          { name: 'Insurance', description: 'Insurance claims' },
          { name: 'Inventory', description: 'Inventory management' },
          { name: 'Notifications', description: 'Notification system' },
          { name: 'Reports', description: 'Analytics and reports' },
        ],
      },
    });

    await app.register(swaggerUI, {
      routePrefix: '/documentation',
      uiConfig: {
        docExpansion: 'list',
        deepLinking: true,
      },
      staticCSP: true,
      transformStaticCSP: (header) => header,
    });
  }

  app.decorate('prisma', prisma);

  app.addHook('onRequest', async (request) => {
    request.startTime = Date.now();
  });

  app.addHook('onResponse', async (request, reply) => {
    const duration = Date.now() - (request.startTime || Date.now());
    request.log.info({
      method: request.method,
      url: request.url,
      statusCode: reply.statusCode,
      duration: `${duration}ms`,
    }, 'Request completed');
  });
}

export const plugin = fp(registerPlugins, {
  name: 'healthcare-plugins',
  dependencies: [],
});