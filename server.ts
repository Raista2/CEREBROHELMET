import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import apiRouter from './src/server/routes.ts';


const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is missing; see .env.example');
  if (!process.env.INGEST_API_KEY) throw new Error('INGEST_API_KEY is missing; see .env.example');
  const app = express();
  const PORT = parseInt(process.env.PORT || '3000', 10);

  app.use(cors());
  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true }));

  // API Endpoints
  app.use('/api', apiRouter);

  // Periodic check for offline devices every 30 seconds
  setInterval(async () => {
    try {
      const { checkOfflineDevices } = await import('./src/services/alertService.ts');
      const { eventBus } = await import('./src/services/eventBus.ts');
      const alerts = await checkOfflineDevices();
      for (const a of alerts) {
        eventBus.broadcast('alert', { alert: a, deviceId: a.deviceId });
      }
    } catch (error) {
      console.error('Offline device scan failed:', error);
    }
  }, 30000);

  if (process.env.NODE_ENV === 'production') {
    app.use(express.static(path.join(__dirname, 'dist')));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(__dirname, 'dist', 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`📡 ESP32 LoRa Telemetry Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal error starting server:', err);
  process.exit(1);
});
