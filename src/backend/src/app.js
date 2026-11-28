import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { env } from './config/env.js';
import { createApiRouter } from './routes/index.js';
import { errorMiddleware } from './middlewares/errorMiddleware.js';

export function createApp({ services = {}, middlewares = {} } = {}) {
  const app = express();

  app.disable('x-powered-by');
  app.use(helmet());
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || env.corsOrigins.includes('*') || env.corsOrigins.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(null, false);
      },
      credentials: false,
    }),
  );
  app.use(express.json({ limit: '1mb' }));

  app.use('/api/v1', createApiRouter({ services, middlewares }));

  app.use((_req, res) => {
    res.status(404).json({
      error: {
        code: 'NOT_FOUND',
        message: 'Recurso não encontrado.',
      },
    });
  });

  app.use(errorMiddleware);

  return app;
}
