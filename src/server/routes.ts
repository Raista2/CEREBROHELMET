import { Router, Request, Response } from 'express';
import { prisma } from '../lib/prisma.ts';
import { IngestPayloadSchema, NormalizedReading } from '../services/validationService.ts';
import { evaluateReadingAlerts } from '../services/alertService.ts';
import { eventBus } from '../services/eventBus.ts';
import { getEnvironmentNotices } from '../services/environmentNotices.ts';
import { healthStatus, isProximityDemo } from '../utils/telemetry.ts';
import { ALERT_CONFIG, MQ_NOTICE_CONFIG, OXYGEN_TREND_CONFIG } from '../config/alertConfig.ts';

const router = Router();

// Middleware: Authenticate x-api-key for ingest
function authenticateIngest(req: Request, res: Response, next: () => void) {
  const expectedKey = process.env.INGEST_API_KEY;
  if (!expectedKey) { res.status(503).json({ error: 'INGEST_API_KEY is not configured' }); return; }
  const providedKey = req.headers['x-api-key'] || req.query.api_key;

  if (!providedKey || providedKey !== expectedKey) {
    res.status(401).json({
      error: 'Autentikasi gagal',
      message: 'Header x-api-key tidak valid atau tidak disediakan',
    });
    return;
  }
  next();
}

/**
 * 1. POST /api/ingest
 * Ingest telemetry from LoRa Gateway (single or batch)
 */
router.post('/ingest', authenticateIngest, async (req: Request, res: Response) => {
  try {
    const parseResult = IngestPayloadSchema.safeParse(req.body);

    if (!parseResult.success) {
      res.status(400).json({
        error: 'Validasi data gagal',
        details: parseResult.error.format(),
      });
      return;
    }

    const rawData = parseResult.data;
    const items: NormalizedReading[] = Array.isArray(rawData) ? rawData : [rawData];

    if (items.length === 0) {
      res.status(400).json({ error: 'Payload kosong' });
      return;
    }

    const insertedReadings = [];
    let totalAlertsCreated = 0;

    for (const item of items) {
      // Commit a device, reading and its alerts together.
      const { device, reading, newAlerts } = await prisma.$transaction(async tx => {
        const previous = await tx.device.findUnique({ where: { deviceId: item.deviceId } });
        const link = { lastSeenAt: item.receivedAt, lastRssi: item.rssi, lastSnr: item.snr };
        const device = await tx.device.upsert({
          where: { deviceId: item.deviceId },
          update: !previous?.lastSeenAt || item.receivedAt >= previous.lastSeenAt ? link : {},
          create: { deviceId: item.deviceId, name: item.deviceId.replace('RESCUE-', 'Rescuer '),
            lastSeenAt: item.receivedAt, lastRssi: item.rssi, lastSnr: item.snr },
        });
        const reading = await tx.reading.create({ data: item });
        const newAlerts = await evaluateReadingAlerts(item, tx);
        return { device, reading, newAlerts };
      });
      insertedReadings.push(reading);
      totalAlertsCreated += newAlerts.length;

      // Broadcast telemetry to SSE clients
      eventBus.broadcast('reading', {
        reading,
        device: {
          id: device.id,
          deviceId: device.deviceId,
          name: device.name,
          lastSeenAt: device.lastSeenAt,
          lastRssi: device.lastRssi,
          lastSnr: device.lastSnr,
        },
      });

      for (const alert of newAlerts) {
        eventBus.broadcast('alert', {
          alert,
          deviceId: item.deviceId,
        });
      }
    }

    res.status(201).json({
      success: true,
      ingestedCount: insertedReadings.length,
      alertsTriggered: totalAlertsCreated,
      message: `Berhasil mencatat ${insertedReadings.length} telemetri`,
    });
  } catch (error: any) {
    console.error('Ingest error:', error);
    res.status(500).json({
      error: 'Kesalahan server saat memproses telemetri',
      message: error?.message || 'Internal Server Error',
    });
  }
});

/**
 * 2. GET /api/devices
 * List all devices with their latest reading and online/offline status
 */
router.get('/devices', async (_req: Request, res: Response) => {
  try {
    const devices = await prisma.device.findMany({
      orderBy: { lastSeenAt: 'desc' },
      include: {
        _count: { select: { alerts: { where: { acknowledged: false } } } },
        readings: {
          orderBy: { recordedAt: 'desc' },
          take: 1,
        },
        alerts: {
          where: { acknowledged: false },
          orderBy: { createdAt: 'desc' },
          take: 5,
        },
      },
    });

    const now = Date.now();
    const offlineThresholdMs = ALERT_CONFIG.offlineThresholdSec * 1000;

    const formatted = await Promise.all(devices.map(async (dev) => {
      const lastReading = dev.readings[0] || null;
      const isOnline = dev.lastSeenAt
        ? now - new Date(dev.lastSeenAt).getTime() <= offlineThresholdMs
        : false;
      if (!isOnline && isProximityDemo(dev.deviceId)) return null;
      const notices = isOnline ? await getEnvironmentNotices(dev.deviceId, prisma, now) : { oxygenPrediction: null, mqDeviation: null };

      return {
        id: dev.id,
        deviceId: dev.deviceId,
        name: dev.name,
        createdAt: dev.createdAt,
        lastSeenAt: dev.lastSeenAt,
        lastRssi: dev.lastRssi,
        lastSnr: dev.lastSnr,
        isOnline,
        healthStatus: healthStatus(lastReading, isOnline, !!(notices.oxygenPrediction || notices.mqDeviation)),
        ...notices,
        unacknowledgedAlertsCount: dev._count.alerts,
        activeAlerts: dev.alerts,
        lastReading,
      };
    }));

    res.json(formatted.filter(device => device !== null));
  } catch (error: any) {
    console.error('Fetch devices error:', error);
    res.status(500).json({ error: 'Gagal mengambil data perangkat' });
  }
});

/**
 * 3. GET /api/devices/:deviceId
 * Get device details with recent readings and alerts
 */
router.get('/devices/:deviceId', async (req: Request, res: Response) => {
  try {
    const { deviceId } = req.params;
    const device = await prisma.device.findUnique({
      where: { deviceId },
      include: {
        readings: {
          orderBy: { recordedAt: 'desc' },
          take: 100,
        },
        alerts: {
          orderBy: { createdAt: 'desc' },
          take: 20,
        },
      },
    });

    if (!device) {
      res.status(404).json({ error: 'Perangkat tidak ditemukan' });
      return;
    }

    const now = Date.now();
    const isOnline = device.lastSeenAt
      ? now - new Date(device.lastSeenAt).getTime() <= ALERT_CONFIG.offlineThresholdSec * 1000
      : false;
    const notices = isOnline ? await getEnvironmentNotices(deviceId, prisma, now) : { oxygenPrediction: null, mqDeviation: null };

    res.json({
      ...device,
      isOnline,
      healthStatus: healthStatus(device.readings[0], isOnline, !!(notices.oxygenPrediction || notices.mqDeviation)),
      ...notices,
      lastReading: device.readings[0] || null,
    });
  } catch (error: any) {
    console.error('Fetch device detail error:', error);
    res.status(500).json({ error: 'Gagal mengambil rincian perangkat' });
  }
});

/**
 * 4. PATCH /api/devices/:deviceId
 * Update device name
 */
router.patch('/devices/:deviceId', async (req: Request, res: Response) => {
  try {
    const { deviceId } = req.params;
    const { name } = req.body;

    if (name !== undefined && typeof name !== 'string') {
      res.status(400).json({ error: 'Nama harus berupa string' });
      return;
    }

    const updated = await prisma.device.update({
      where: { deviceId },
      data: { name: name?.trim() || null },
    });

    eventBus.broadcast('device_updated', updated);

    res.json({
      success: true,
      message: 'Nama perangkat berhasil diperbarui',
      device: updated,
    });
  } catch (error: any) {
    console.error('Update device error:', error);
    res.status(500).json({ error: 'Gagal memperbarui nama perangkat' });
  }
});

/**
 * 5. GET /api/devices/:deviceId/readings
 * Historical readings with filter and pagination
 */
router.get('/devices/:deviceId/readings', async (req: Request, res: Response) => {
  try {
    const { deviceId } = req.params;
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.min(1000, Math.max(1, parseInt(req.query.limit as string) || 50));
    const skip = (page - 1) * limit;

    const fromQuery = req.query.from as string;
    const toQuery = req.query.to as string;

    const whereClause: any = { deviceId };

    if (fromQuery || toQuery) {
      whereClause.recordedAt = {};
      if (fromQuery) {
        whereClause.recordedAt.gte = new Date(fromQuery);
      }
      if (toQuery) {
        whereClause.recordedAt.lte = new Date(toQuery);
      }
    }

    const [total, readings] = await Promise.all([
      prisma.reading.count({ where: whereClause }),
      prisma.reading.findMany({
        where: whereClause,
        orderBy: { recordedAt: 'desc' },
        skip,
        take: limit,
      }),
    ]);

    res.json({
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
      readings,
    });
  } catch (error: any) {
    console.error('Fetch readings error:', error);
    res.status(500).json({ error: 'Gagal mengambil riwayat telemetri' });
  }
});

/**
 * 6. GET /api/readings/export
 * Export readings as CSV
 */
router.get('/readings/export', async (req: Request, res: Response) => {
  try {
    const { deviceId, from, to } = req.query;

    const whereClause: any = {};
    if (deviceId && typeof deviceId === 'string') {
      whereClause.deviceId = deviceId;
    }

    if (from || to) {
      whereClause.recordedAt = {};
      if (typeof from === 'string') whereClause.recordedAt.gte = new Date(from);
      if (typeof to === 'string') whereClause.recordedAt.lte = new Date(to);
    }

    const readings = await prisma.reading.findMany({
      where: whereClause,
      orderBy: { recordedAt: 'asc' },
      include: {
        device: {
          select: { name: true },
        },
      },
      take: 10000,
    });

    const headers = [
      'ID_Perangkat',
      'Nama_Perangkat',
      'Waktu_Tercatat',
      'SpO2_Persen',
      'Detak_Jantung_BPM',
      'O2_Lingkungan_Persen',
      'CO2_PPM',
      'Suhu_Celsius',
      'Kelembapan_RH_Persen',
      'Latitude',
      'Longitude',
      'LoRa_RSSI_dBm',
      'LoRa_SNR_dB',
      'Packet_ID', 'Finger_Detected', 'O2_mV', 'MQ_Volts', 'GPS_Valid', 'Location_Mode', 'Altitude_m', 'Satellites', 'BLE_Peers',
    ];

    const rows = readings.map((r) => [
      r.deviceId,
      r.device?.name || '',
      r.recordedAt.toISOString(),
      r.spo2,
      r.heartRate,
      r.o2Env,
      r.co2,
      r.temperature,
      r.humidity,
      r.latitude,
      r.longitude,
      r.rssi,
      r.snr, r.packetId, r.fingerDetected, r.o2Millivolts, r.mqVoltage, r.gpsValid, r.locationMode, r.altitude, r.satellites, JSON.stringify(r.peers),
    ]);

    const csvContent = [
      headers.join(','),
      ...rows.map((row) => row.map((val) => `"${String(val ?? '').replace(/"/g, '""')}"`).join(',')),
    ].join('\n');

    const filename = `telemetri_lora_${deviceId || 'semua'}_${new Date().toISOString().slice(0, 10)}.csv`;

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.status(200).send(csvContent);
  } catch (error: any) {
    console.error('Export CSV error:', error);
    res.status(500).json({ error: 'Gagal mengekspor data CSV' });
  }
});

/**
 * 7. GET /api/alerts
 * Fetch alerts list with filters
 */
router.get('/alerts', async (req: Request, res: Response) => {
  try {
    const { acknowledged, severity, deviceId, limit } = req.query;

    const whereClause: any = {};
    if (acknowledged !== undefined && acknowledged !== 'all') {
      whereClause.acknowledged = acknowledged === 'true';
    }
    if (severity && severity !== 'all' && typeof severity === 'string') {
      whereClause.severity = severity;
    }
    if (deviceId && typeof deviceId === 'string') {
      whereClause.deviceId = deviceId;
    }

    const maxLimit = Math.min(200, Math.max(1, parseInt(limit as string) || 50));

    const alerts = await prisma.alert.findMany({
      where: whereClause,
      orderBy: { createdAt: 'desc' },
      take: maxLimit,
      include: {
        device: {
          select: {
            deviceId: true,
            name: true,
          },
        },
      },
    });

    res.json(alerts);
  } catch (error: any) {
    console.error('Fetch alerts error:', error);
    res.status(500).json({ error: 'Gagal mengambil daftar peringatan' });
  }
});

/**
 * 8. PATCH /api/alerts/:id
 * Acknowledge an alert
 */
router.patch('/alerts/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { acknowledged = true } = req.body;

    const updated = await prisma.alert.update({
      where: { id },
      data: { acknowledged: Boolean(acknowledged) },
    });

    eventBus.broadcast('alert_acknowledged', updated);

    res.json({
      success: true,
      message: 'Status peringatan berhasil diperbarui',
      alert: updated,
    });
  } catch (error: any) {
    console.error('Acknowledge alert error:', error);
    res.status(500).json({ error: 'Gagal memperbarui status peringatan' });
  }
});

/**
 * 9. GET /api/stream
 * Server-Sent Events (SSE) realtime push endpoint
 */
router.get('/stream', (req: Request, res: Response) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  eventBus.addClient(res);

  // Send greeting/connected event
  res.write(`event: connected\ndata: ${JSON.stringify({ time: Date.now(), connected: true })}\n\n`);

  req.on('close', () => {
    eventBus.removeClient(res);
  });
});

/**
 * 10. GET /api/status
 * Global stats and configuration
 */
router.get('/status', async (_req: Request, res: Response) => {
  try {
    const [totalDevices, totalReadings, unackAlerts] = await Promise.all([
      prisma.device.count(),
      prisma.reading.count(),
      prisma.alert.count({ where: { acknowledged: false } }),
    ]);

    res.json({
      system: 'ESP32 LoRa Gateway Telemetry Server',
      status: 'operational',
      totalDevices,
      totalReadings,
      unackAlerts,
      sseClients: eventBus.getClientCount(),
      thresholds: ALERT_CONFIG,
      oxygenTrend: OXYGEN_TREND_CONFIG,
      mqNotice: MQ_NOTICE_CONFIG,
      ingestEndpoint: '/api/ingest',
      timestamp: new Date().toISOString(),
    });
  } catch (error: any) {
    res.status(500).json({ error: 'Gagal mengambil status server' });
  }
});

/**
 * 11. POST /api/simulate/reset
 * Clear database or reseed for demo testing
 */
router.post('/simulate/reset', authenticateIngest, async (_req: Request, res: Response) => {
  if (process.env.ENABLE_DEMO !== 'true') { res.status(403).json({ error: 'Demo reset disabled' }); return; }
  try {
    await prisma.$transaction([prisma.alert.deleteMany({}), prisma.reading.deleteMany({}), prisma.device.deleteMany({})]);

    res.json({ success: true, message: 'Database telemetri berhasil direset' });
  } catch (error: any) {
    res.status(500).json({ error: 'Gagal mereset database' });
  }
});

export default router;
