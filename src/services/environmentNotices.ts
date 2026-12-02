import type { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma.ts';
import { MQ_NOTICE_CONFIG as mq, OXYGEN_TREND_CONFIG } from '../config/alertConfig.ts';
import type { MqDeviation } from '../types/telemetry.ts';
import { predictOxygenTrend } from './oxygenTrend.ts';

type MqSample = { mqVoltage: number | null; receivedAt: Date; packetId: number | null };

// Receives samples in descending reception order from the database.
function detectMqDeviation(samples: MqSample[], now: number): MqDeviation | null {
  const latest = samples[0];
  if (!latest || latest.mqVoltage == null || latest.mqVoltage < mq.thresholdVolts ||
      now - latest.receivedAt.getTime() > mq.maxReadingAgeSec * 1000) return null;

  const packetIds = new Set<number>();
  let previousTime = Infinity;
  let sampleCount = 0;
  const latestTime = latest.receivedAt.getTime();
  for (const sample of samples) {
    if (sample.mqVoltage == null || sample.mqVoltage < mq.thresholdVolts) break;
    const time = sample.receivedAt.getTime();
    if (time === previousTime || (sample.packetId != null && packetIds.has(sample.packetId))) continue;
    if (sampleCount && previousTime - time > mq.maxGapSec * 1000) break;
    previousTime = time;
    if (sample.packetId != null) packetIds.add(sample.packetId);
    sampleCount++;
    if (sampleCount >= mq.minSamples && latestTime - time >= mq.durationSec * 1000) {
      return {
        volts: latest.mqVoltage,
        baselineVolts: mq.baselineVolts,
        thresholdVolts: mq.thresholdVolts,
        durationSec: mq.durationSec,
        latestReceivedAt: latest.receivedAt.toISOString(),
      };
    }
  }
  return null;
}

export async function getEnvironmentNotices(deviceId: string, db: Prisma.TransactionClient = prisma, now = Date.now()) {
  const samples = await db.reading.findMany({
    where: { deviceId, receivedAt: { gte: new Date(now - OXYGEN_TREND_CONFIG.windowSec * 1000), lte: new Date(now) } },
    orderBy: [{ receivedAt: 'desc' }, { createdAt: 'desc' }],
    take: OXYGEN_TREND_CONFIG.maxSamples,
    select: { o2Env: true, mqVoltage: true, receivedAt: true, packetId: true },
  });
  return { oxygenPrediction: predictOxygenTrend(samples, now), mqDeviation: detectMqDeviation(samples, now) };
}
