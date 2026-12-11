import 'dotenv/config';
import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import path from 'path';
import { createServer as createViteServer } from 'vite';

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();
  const hasDatabaseConfig = ['SQL_HOST', 'SQL_USER', 'SQL_DB_NAME'].every((key) => Boolean(process.env[key]));
  app.set('trust proxy', 1);

  // Strict origin-checked CORS (never wildcard '*' on authenticated endpoints)
  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin) return callback(null, true);
        const appUrl = process.env.APP_URL;
        if (
          origin.startsWith('http://localhost:') ||
          origin.startsWith('http://127.0.0.1:') ||
          (appUrl && origin === new URL(appUrl).origin) ||
          origin.endsWith('.run.app')
        ) {
          return callback(null, true);
        }
        return callback(null, false);
      },
      credentials: false,
      allowedHeaders: ['Content-Type', 'Authorization', 'X-SuperAdmin-Tenant-Id'],
    })
  );

  // Security headers (iframe-compatible: no X-Frame-Options deny)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'geolocation=(), microphone=(), camera=()');
    next();
  });

  app.use(express.json({ limit: '2mb' }));

  if (hasDatabaseConfig) {
    // Import database-backed routes only when a database is configured. The
    // browser's development demo API runs entirely in memory without these routes.
    const [{ default: apiV1Router }, { createRateLimiter }] = await Promise.all([
      import('./backend/src/routes/index.ts'),
      import('./backend/src/middleware/index.ts'),
    ]);
    const apiLimiter = createRateLimiter({
      windowMs: 60 * 1000,
      max: 300,
      message: 'API rate limit exceeded. Please try again shortly.',
    });
    app.use('/api/v1', apiLimiter, apiV1Router);
    console.log('MySQL configured; database-backed API routes enabled.');
  } else {
    console.log('MySQL not configured; starting local demo workstation (in-memory demo data).');
  }

  // Unknown API route handler
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // Centralized sanitized error handler (never leaks stack traces or DB schema)
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    console.error('Unhandled API error:', err);
    if (err instanceof SyntaxError && 'body' in err) {
      return res.status(400).json({ error: 'Malformed JSON request body.' });
    }
    return res.status(500).json({ error: 'An unexpected server error occurred.' });
  });

  if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ANZ C&F ERP server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
