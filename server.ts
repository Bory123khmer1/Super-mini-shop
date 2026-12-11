import 'dotenv/config';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import {createApiApp} from './server/apiApp.ts';
import {enforceSubscriptionExpiries, initDatabase, persistDb} from './server/store.ts';

const PORT = Number(process.env.PORT) || 3000;

export {createApiApp};

export async function startServer() {
  await initDatabase();

  // Periodically check and auto-close shops whose 14-day trial or subscription has ended
  const expiryTimer = setInterval(() => {
    if (enforceSubscriptionExpiries()) {
      void persistDb(['subscriptions', 'shops', 'notifications', 'adminLogs']);
    }
  }, 60_000);
  expiryTimer.unref();

  const app = createApiApp();
  const httpServer = http.createServer(app);

  const distDir = path.resolve(process.cwd(), 'dist');
  const isProd =
    process.env.NODE_ENV === 'production' ||
    process.env.npm_lifecycle_event === 'start' ||
    (process.env.npm_lifecycle_event !== 'dev' && fs.existsSync(path.join(distDir, 'index.html')));

  if (!isProd) {
    const {createServer: createViteServer} = await import('vite');
    const hmrDisabled = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: !hmrDisabled,
        ws: {server: httpServer},
        watch: hmrDisabled ? null : {},
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`SUPER MINI SHOP server listening on http://0.0.0.0:${PORT}`);
  });
}

if (process.env.VERCEL !== '1') {
  startServer().catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
}
