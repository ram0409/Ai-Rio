import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type ErrorRequestHandler } from 'express';
import { rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import mongoose from 'mongoose';
import { pinoHttp } from 'pino-http';
import swaggerUi from 'swagger-ui-express';
import { z } from 'zod';
import { env } from './config/env.js';
import { openApiDocument, register } from './http/route.js';
import { AppError } from './lib/errors.js';
import { logger } from './lib/logger.js';
import { aiRoutes } from './modules/ai.js';
import { authRoutes } from './modules/auth.js';
import { overviewRoutes } from './modules/overview.js';
import { notificationRoutes, reminderRoutes } from './modules/reminders.js';
import { screenTimeRoutes } from './modules/screen-time.js';
import { userRoutes } from './modules/users.js';
import { waterRoutes } from './modules/water.js';
import { activityRoutes, eyeCareRoutes, mealRoutes, sleepRoutes } from './modules/wellness.js';

export const allRoutes = [
  ...authRoutes, ...userRoutes, ...overviewRoutes, ...waterRoutes, ...screenTimeRoutes, ...eyeCareRoutes,
  ...activityRoutes, ...sleepRoutes, ...mealRoutes, ...reminderRoutes, ...notificationRoutes, ...aiRoutes,
];

const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  let status = 500;
  let message = 'Something went wrong';
  let errors: unknown[] = [];

  if (err instanceof AppError) ({ status, message, errors } = err);
  else if (err instanceof z.ZodError) {
    status = 400;
    errors = err.issues.map((i) => ({ field: i.path.join('.'), message: i.message }));
    message = err.issues[0] ? `${err.issues[0].path.join('.') || 'request'}: ${err.issues[0].message}` : 'Invalid request';
  } else if (err instanceof mongoose.Error.ValidationError || err instanceof mongoose.Error.CastError) {
    status = 400;
    message = 'Invalid data';
  } else if (err?.code === 11000) {
    status = 409;
    message = 'That already exists';
  } else if (err?.type === 'entity.parse.failed') {
    status = 400;
    message = 'Malformed JSON';
  } else if (err?.type === 'entity.too.large') {
    status = 413;
    message = 'Request is too large';
  }

  if (status >= 500 && !(err instanceof AppError)) logger.error({ err, url: req.originalUrl }, 'Request failed');
  if (res.headersSent) return;
  res.status(status).json({ success: false, message, errors });
};

export function createApp() {
  const app = express();
  app.set('trust proxy', env.TRUST_PROXY);
  app.disable('x-powered-by');

  app.use(pinoHttp({ logger, autoLogging: { ignore: (req) => req.url === '/health' } }));
  app.use('/api/docs', helmet({ contentSecurityPolicy: false }));
  app.use(helmet());
  app.use(cors({ origin: env.webOrigins, credentials: true }));
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());

  app.get('/health', (_req, res) => {
    const up = mongoose.connection.readyState === 1;
    res.status(up ? 200 : 503).json({ success: up, message: up ? 'ok' : 'database unavailable' });
  });

  const spec = openApiDocument(allRoutes);
  app.get('/api/v1/openapi.json', (_req, res) => void res.json(spec));
  app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(spec, { customSiteTitle: 'HealthMate AI API' }));

  const api = express.Router();
  api.use(rateLimit({
    windowMs: 60_000,
    limit: env.isTest ? 10_000 : 600,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, message: 'Too many requests', errors: [] },
  }));
  api.use((_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });
  register(api, allRoutes);
  app.use('/api/v1', api);

  app.use((_req, res) => void res.status(404).json({ success: false, message: 'Not found', errors: [] }));
  app.use(errorHandler);
  return app;
}
