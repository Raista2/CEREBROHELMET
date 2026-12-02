import type { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma.ts';
import { ALERT_CONFIG, AlertType, AlertSeverity, MQ_NOTICE_CONFIG } from '../config/alertConfig.ts';
import { NormalizedReading } from './validationService.ts';
import { getEnvironmentNotices } from './environmentNotices.ts';
import { PROXIMITY_DEMO_PREFIX } from '../utils/telemetry.ts';

interface AlertEvaluationResult {
  type: AlertType;
  severity: AlertSeverity;
  message: string;
  value: number;
}

export async function evaluateReadingAlerts(reading: NormalizedReading, db: Prisma.TransactionClient = prisma) {
  const candidates: AlertEvaluationResult[] = [];

  // 1. SpO2 evaluation
  if (reading.spo2 != null && reading.spo2 < ALERT_CONFIG.spo2Critical) {
    candidates.push({
      type: 'SPO2_CRITICAL',
      severity: 'critical',
      message: `Tingkat SpO2 kritis (${reading.spo2}%) di bawah batas aman ${ALERT_CONFIG.spo2Critical}%. Bahaya hipoksia segera!`,
      value: reading.spo2,
    });
  } else if (reading.spo2 != null && reading.spo2 <= ALERT_CONFIG.spo2Warning) {
    candidates.push({
      type: 'SPO2_WARNING',
      severity: 'warning',
      message: `Tingkat SpO2 rendah (${reading.spo2}%) terdeteksi di bawah ${ALERT_CONFIG.spo2Warning}%. Pantau pasien.`,
      value: reading.spo2,
    });
  }

  // 2. Ambient O2 evaluation
  if (reading.o2Env != null && reading.o2Env <= ALERT_CONFIG.o2EnvCritical) {
    candidates.push({
      type: 'O2_CRITICAL',
      severity: 'critical',
      message: `Konsentrasi O2 lingkungan kritis (${reading.o2Env}%) mencapai atau melewati ambang ${ALERT_CONFIG.o2EnvCritical}%.`,
      value: reading.o2Env,
    });
  }

  // Prediction uses history committed in this same transaction. Delayed
  // backlog/retries cannot create a fresh early warning from an older sample.
  if ((reading.o2Env != null && reading.o2Env > ALERT_CONFIG.o2EnvCritical) ||
      (reading.mqVoltage != null && reading.mqVoltage >= MQ_NOTICE_CONFIG.thresholdVolts)) {
    const { oxygenPrediction: prediction, mqDeviation } = await getEnvironmentNotices(reading.deviceId, db);
    if (mqDeviation && mqDeviation.latestReceivedAt === reading.receivedAt.toISOString()) {
      candidates.push({
        type: 'MQ_ABOVE_BASELINE', severity: 'warning', value: mqDeviation.volts,
        message: `MQ di atas baseline: ${mqDeviation.volts.toFixed(3)} V. Tegangan bertahan pada atau di atas ${mqDeviation.thresholdVolts.toFixed(2)} V selama minimal ${mqDeviation.durationSec} detik.`,
      });
    }
    if (prediction && prediction.latestReceivedAt === reading.receivedAt.toISOString()) {
      candidates.push({
        type: 'O2_DECLINING', severity: 'warning', value: prediction.currentO2,
        message: `Peringatan dini O2: ${prediction.currentO2.toFixed(2)}%, turun ${Math.abs(prediction.slopePerMinute).toFixed(2)} poin persentase/menit. Diperkirakan mencapai ${prediction.threshold}% dalam sekitar ${Math.max(5, Math.round(prediction.estimatedSecondsToThreshold / 5) * 5)} detik dari pembacaan terakhir jika tren berlanjut.`,
      });
    }
  }

  // 3. CO2 evaluation
  if (reading.co2 != null && reading.co2 > ALERT_CONFIG.co2Critical) {
    candidates.push({
      type: 'CO2_CRITICAL',
      severity: 'critical',
      message: `Konsentrasi CO2 sangat berbahaya (${reading.co2} ppm) melampaui ${ALERT_CONFIG.co2Critical} ppm. Evakuasi area!`,
      value: reading.co2,
    });
  } else if (reading.co2 != null && reading.co2 > ALERT_CONFIG.co2Warning) {
    candidates.push({
      type: 'CO2_WARNING',
      severity: 'warning',
      message: `Konsentrasi CO2 tinggi (${reading.co2} ppm) melampaui ambang normal ${ALERT_CONFIG.co2Warning} ppm. Periksa ventilasi.`,
      value: reading.co2,
    });
  }

  // 4. Temperature evaluation
  if (reading.temperature != null && reading.temperature > ALERT_CONFIG.tempWarning) {
    candidates.push({
      type: 'TEMP_WARNING',
      severity: 'warning',
      message: `Suhu ekstrem terdeteksi (${reading.temperature}°C) melampaui ${ALERT_CONFIG.tempWarning}°C.`,
      value: reading.temperature,
    });
  }

  if (candidates.length === 0) {
    return [];
  }

  const cutoff = new Date(Date.now() - ALERT_CONFIG.cooldownMs);
  const createdAlerts = [];

  for (const candidate of candidates) {
    // Check cooldown: any alert of this type for this device within the last 5 minutes?
    const recentAlert = await db.alert.findFirst({
      where: {
        deviceId: reading.deviceId,
        type: candidate.type,
        createdAt: {
          gte: cutoff,
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });

    if (!recentAlert) {
      const alert = await db.alert.create({
        data: {
          deviceId: reading.deviceId,
          type: candidate.type,
          severity: candidate.severity,
          message: candidate.message,
          value: candidate.value,
          acknowledged: false,
        },
      });
      createdAlerts.push(alert);
    }
  }

  return createdAlerts;
}

export async function checkOfflineDevices() {
  const cutoff = new Date(Date.now() - ALERT_CONFIG.offlineThresholdSec * 1000);
  const cooldownCutoff = new Date(Date.now() - ALERT_CONFIG.cooldownMs);

  // Find devices whose lastSeenAt is older than 60s
  const offlineDevices = await prisma.device.findMany({
    where: {
      NOT: { deviceId: { startsWith: PROXIMITY_DEMO_PREFIX } },
      lastSeenAt: {
        lt: cutoff,
      },
    },
  });

  const createdAlerts = [];
  for (const device of offlineDevices) {
    const recentOfflineAlert = await prisma.alert.findFirst({
      where: {
        deviceId: device.deviceId,
        type: 'NODE_OFFLINE',
        createdAt: {
          gte: cooldownCutoff,
        },
      },
    });

    if (!recentOfflineAlert) {
      const diffSec = device.lastSeenAt
        ? Math.round((Date.now() - device.lastSeenAt.getTime()) / 1000)
        : 60;
      const alert = await prisma.alert.create({
        data: {
          deviceId: device.deviceId,
          type: 'NODE_OFFLINE',
          severity: 'warning',
          message: `Node ${device.name || device.deviceId} tidak mengirim telemetri selama lebih dari ${diffSec} detik. Periksa daya atau sinyal LoRa.`,
          value: diffSec,
          acknowledged: false,
        },
      });
      createdAlerts.push(alert);
    }
  }

  return createdAlerts;
}
