import Fastify, { FastifyInstance } from 'fastify';
import { config } from './config';
import { registerPlugins } from './plugins';
import { registerRoutes } from './routes';
import { setupErrorHandling } from './middleware/error-handler';
import { setupAuth } from './middleware/auth';
import { logger } from './utils/logger';

async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify({
    logger: config.NODE_ENV === 'development' ? {
      transport: {
        target: 'pino-pretty',
        options: {
          colorize: true,
          translateTime: 'HH:MM:ss Z',
          ignore: 'pid,hostname',
        },
      },
    } : true,
    ajv: {
      customOptions: {
        removeAdditional: 'all',
        coerceTypes: 'array',
      },
    },
  });

  await registerPlugins(app);
  await setupAuth(app);
  await registerRoutes(app);
  setupErrorHandling(app);

  return app;
}

async function start(): Promise<void> {
  try {
    const app = await buildApp();

    await app.listen({ port: config.PORT, host: config.HOST });

    const address = app.server.address();
    const port = typeof address === 'object' && address ? address.port : config.PORT;

    logger.info(`🚀 Server running at http://${config.HOST}:${port}`);
    logger.info(`📚 API Documentation: http://${config.HOST}:${port}/documentation`);
    logger.info(`🏥 Environment: ${config.NODE_ENV}`);
  } catch (err) {
    logger.error(err, 'Failed to start server');
    process.exit(1);
  }
}

if (require.main === module) {
  start();
}

export { buildApp, start };