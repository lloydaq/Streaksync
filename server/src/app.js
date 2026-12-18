// Builds the Express app. Exported (instead of listening here) so the tests can use it with Supertest.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import express from 'express';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { config } from './config.js';
import { getDb } from './db.js';
import { requestLogger } from './middleware/requestLogger.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { authRouter } from './routes/auth.js';
import { meRouter } from './routes/me.js';
import { habitsRouter } from './routes/habits.js';
import { exportRouter } from './routes/export.js';
import { publicRouter } from './routes/public.js';
import { usersRouter } from './routes/users.js';
import { mountGraphQL } from './graphql/index.js';
import './events/index.js'; // registers the checkin and follow listeners

const here = path.dirname(fileURLToPath(import.meta.url));
const clientDist = path.join(here, '..', '..', 'client', 'dist');

export async function createApp({ httpServer } = {}) {
  const app = express();

  // Middleware runs top to bottom, in the order it is added.
  app.set('trust proxy', 1);
  app.use(
    helmet({
      // In development Apollo Sandbox loads scripts from Apollo's CDN, so the CSP is only on in production.
      contentSecurityPolicy: config.isProd
        ? { directives: { 'img-src': ["'self'", 'data:', 'https://avatars.githubusercontent.com'] } }
        : false,
    }),
  );
  app.use(requestLogger);
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser(config.jwtSecret));

  // REST API
  app.get('/api/health', async (req, res) => {
    await getDb().command({ ping: 1 });
    res.json({ ok: true, time: new Date().toISOString() });
  });
  app.use('/api/auth', authRouter);
  app.use('/api/me', meRouter);
  app.use('/api/habits', habitsRouter);
  app.use('/api/export', exportRouter);
  app.use('/api/public', publicRouter);
  app.use('/api/users', usersRouter);
  app.use('/api', notFoundHandler);

  // GraphQL API (single endpoint)
  await mountGraphQL(app, httpServer);

  // In production Express also serves the built React app (npm run build, then npm start).
  if (fs.existsSync(clientDist)) {
    app.use(express.static(clientDist));
    // Express 5 needs a named wildcard: '/{*splat}' (a bare '*' no longer works).
    app.get('/{*splat}', (req, res) => res.sendFile(path.join(clientDist, 'index.html')));
  }

  app.use(errorHandler);
  return app;
}
