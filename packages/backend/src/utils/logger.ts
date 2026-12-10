import pino from 'pino';
import { config } from '../config';

const logger = pino({
  level: config.LOG_LEVEL,
  formatters: {
    level: (label) => {
      return { level: label };
    },
  },
  timestamp: pino.stdTimeFunctions.isoTime,
  base: {
    service: 'healthcare-platform',
    environment: config.NODE_ENV,
  },
});

export { logger };