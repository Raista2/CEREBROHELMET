import { ALERT_CONFIG, OXYGEN_TREND_CONFIG as config } from '../config/alertConfig.ts';
import type { OxygenPrediction } from '../types/telemetry.ts';

export interface OxygenSample {
  o2Env: number | null;
  receivedAt: Date | string;
  packetId?: number | null;
}

/** Linear extrapolation of a fresh, contiguous, consistently falling O2 segment. */
export function predictOxygenTrend(samples: readonly OxygenSample[], now = Date.now()): OxygenPrediction | null {
  const ordered = samples.map(sample => ({ ...sample, time: new Date(sample.receivedAt).getTime() }))
    .sort((a, b) => b.time - a.time);
  const latest = ordered[0];
  if (!latest || !Number.isFinite(latest.time) || latest.time > now ||
      now - latest.time > config.maxReadingAgeSec * 1000) return null;

  const points: { time: number; value: number }[] = [];
  const seenPacketIds = new Set<number>();
  for (const sample of ordered.slice(0, config.maxSamples)) {
    if (!Number.isFinite(sample.time) || sample.time > now ||
        now - sample.time > config.windowSec * 1000) break;
    // A missing/invalid reading ends the usable segment; do not bridge it.
    if (sample.o2Env == null || !Number.isFinite(sample.o2Env) || sample.o2Env < 0 || sample.o2Env > 100) break;
    if (sample.packetId != null && seenPacketIds.has(sample.packetId)) continue;
    const previous = points[points.length - 1];
    if (previous?.time === sample.time) continue;
    if (previous && previous.time - sample.time > config.maxGapSec * 1000) break;
    points.push({ time: sample.time, value: sample.o2Env });
    if (sample.packetId != null) seenPacketIds.add(sample.packetId);
  }
  if (points.length < config.minSamples) return null;
  points.reverse(); // oldest first
  const first = points[0];
  const last = points[points.length - 1];
  const span = (last.time - first.time) / 1000;
  const threshold = ALERT_CONFIG.o2EnvCritical;
  if (span < config.minSpanSec || last.value <= threshold ||
      last.value > threshold + config.nearThresholdMargin ||
      first.value - last.value < config.minTotalDrop - 1e-9) return null;

  const falling = points.slice(1).filter((point, i) => point.value < points[i].value).length;
  // A sustained recovery or plateau at the end invalidates the old decline.
  if (falling / (points.length - 1) < config.minFallingFraction ||
      last.value >= points[points.length - 3].value) return null;

  const xs = points.map(point => (point.time - first.time) / 1000);
  const meanX = xs.reduce((sum, x) => sum + x, 0) / points.length;
  const meanY = points.reduce((sum, point) => sum + point.value, 0) / points.length;
  let xx = 0, xy = 0, yy = 0;
  points.forEach((point, i) => {
    const x = xs[i] - meanX;
    const y = point.value - meanY;
    xx += x * x;
    xy += x * y;
    yy += y * y;
  });
  if (xx === 0 || yy === 0) return null;
  const slopePerSecond = xy / xx;
  const slopePerMinute = slopePerSecond * 60;
  const rSquared = Math.min(1, Math.max(0, (xy * xy) / (xx * yy)));
  if (slopePerMinute > -config.minDeclinePerMinute || rSquared < config.minRSquared) return null;
  const seconds = (last.value - threshold) / -slopePerSecond;
  if (!Number.isFinite(seconds) || seconds <= 0 || seconds > config.horizonSec) return null;

  return {
    currentO2: last.value, threshold, slopePerMinute,
    estimatedSecondsToThreshold: seconds,
    projectedO2: last.value + slopePerSecond * config.horizonSec,
    horizonSec: config.horizonSec,
    sampleCount: points.length, observationSpanSec: span, rSquared,
    latestReceivedAt: new Date(last.time).toISOString(),
  };
}
