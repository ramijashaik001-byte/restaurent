import { FastifyInstance, FastifyError, FastifyRequest, FastifyReply } from 'fastify';
import { ZodError } from 'zod';
import { Prisma } from '@prisma/client';
import { logger } from '../utils/logger';

export function setupErrorHandling(app: FastifyInstance): void {
  app.setErrorHandler(async (error: FastifyError, request: FastifyRequest, reply: FastifyReply) => {
    const requestId = request.id;
    const statusCode = error.statusCode || 500;

    logger.error({
      err: error,
      requestId,
      method: request.method,
      url: request.url,
      statusCode,
    }, 'Request error');

    if (error instanceof ZodError) {
      return reply.status(400).send({
        success: false,
        error: 'VALIDATION_ERROR',
        message: 'Invalid request data',
        details: error.errors.map(e => ({
          field: e.path.join('.'),
          message: e.message,
          code: e.code,
        })),
      });
    }

    if (error.name === 'PrismaClientKnownRequestError') {
      const prismaError = error as Prisma.PrismaClientKnownRequestError;

      if (prismaError.code === 'P2002') {
        const target = (prismaError.meta?.target as string[])?.join(', ') || 'field';
        return reply.status(409).send({
          success: false,
          error: 'DUPLICATE_ENTRY',
          message: `A record with this ${target} already exists`,
          field: target,
        });
      }

      if (prismaError.code === 'P2025') {
        return reply.status(404).send({
          success: false,
          error: 'NOT_FOUND',
          message: 'Record not found',
        });
      }

      if (prismaError.code === 'P2003') {
        const field = (prismaError.meta?.field_name as string) || 'field';
        return reply.status(400).send({
          success: false,
          error: 'FOREIGN_KEY_CONSTRAINT',
          message: `Invalid reference: ${field}`,
        });
      }
    }

    if (error.name === 'PrismaClientValidationError') {
      return reply.status(400).send({
        success: false,
        error: 'VALIDATION_ERROR',
        message: 'Invalid data provided',
      });
    }

    if (error.statusCode === 429) {
      return reply.status(429).send({
        success: false,
        error: 'RATE_LIMIT_EXCEEDED',
        message: 'Too many requests, please try again later',
        retryAfter: error.headers?.['retry-after'],
      });
    }

    if (error.statusCode === 413) {
      return reply.status(413).send({
        success: false,
        error: 'PAYLOAD_TOO_LARGE',
        message: 'Request payload too large',
      });
    }

    if (error.statusCode === 401) {
      return reply.status(401).send({
        success: false,
        error: 'UNAUTHORIZED',
        message: error.message || 'Authentication required',
      });
    }

    if (error.statusCode === 403) {
      return reply.status(403).send({
        success: false,
        error: 'FORBIDDEN',
        message: error.message || 'Access denied',
      });
    }

    if (error.statusCode === 404) {
      return reply.status(404).send({
        success: false,
        error: 'NOT_FOUND',
        message: error.message || 'Resource not found',
      });
    }

    if (statusCode >= 500) {
      return reply.status(500).send({
        success: false,
        error: 'INTERNAL_SERVER_ERROR',
        message: config.NODE_ENV === 'production'
          ? 'An unexpected error occurred'
          : error.message,
        requestId,
      });
    }

    return reply.status(statusCode).send({
      success: false,
      error: error.name || 'ERROR',
      message: error.message || 'An error occurred',
    });
  });

  app.setNotFoundHandler(async (request, reply) => {
    return reply.status(404).send({
      success: false,
      error: 'NOT_FOUND',
      message: `Route ${request.method} ${request.url} not found`,
    });
  });

  app.setValidatorCompiler(({ schema }) => {
    return (data) => {
      const result = schema.safeParse(data);
      if (!result.success) {
        throw result.error;
      }
      return result.data;
    };
  });
}

import { config } from '../config';