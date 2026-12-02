export interface AlertThresholds {
  spo2Critical: number;    // < 90%
  spo2Warning: number;     // 90% - 94%
  o2EnvCritical: number;   // <= 19.5%
  co2Warning: number;      // > 1000 ppm
  co2Critical: number;     // > 5000 ppm
  tempWarning: number;     // > 38.0 °C
  offlineThresholdSec: number; // 60 detik
  cooldownMs: number;      // 5 menit = 300_000 ms
}

export const ALERT_CONFIG: AlertThresholds = {
  spo2Critical: 90.0,
  spo2Warning: 94.0,
  o2EnvCritical: 19.5,
  co2Warning: 1000,
  co2Critical: 5000,
  tempWarning: 38.0,
  offlineThresholdSec: 60,
  cooldownMs: 5 * 60 * 1000, // 5 menit cooldown per device per alert type
};

// Engineering defaults for an early trend notice; not a validated safety model.
export const OXYGEN_TREND_CONFIG = {
  windowSec: 60,
  maxSamples: 64,
  minSamples: 6,
  minSpanSec: 25,
  maxGapSec: 15,
  maxReadingAgeSec: 15,
  nearThresholdMargin: 1.0, // percentage points above the critical threshold
  horizonSec: 120,
  minDeclinePerMinute: 0.05, // percentage points/minute
  minTotalDrop: 0.1, // percentage points across the observation window
  minRSquared: 0.75,
  minFallingFraction: 0.75,
};

export const MQ_NOTICE_CONFIG = {
  baselineVolts: 0.510,
  thresholdVolts: 0.60,
  durationSec: 20,
  minSamples: 4,
  maxGapSec: 12,
  maxReadingAgeSec: 15,
};

export type AlertType =
  | 'SPO2_CRITICAL'
  | 'SPO2_WARNING'
  | 'O2_CRITICAL'
  | 'O2_DECLINING'
  | 'MQ_ABOVE_BASELINE'
  | 'CO2_CRITICAL'
  | 'CO2_WARNING'
  | 'TEMP_WARNING'
  | 'NODE_OFFLINE';

export type AlertSeverity = 'critical' | 'warning' | 'info';
