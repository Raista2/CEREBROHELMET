import type { Reading } from '../types/telemetry.ts';

export const pulseFallback = { spo2: 98, heartRate: 76 };
export const PROXIMITY_DEMO_PREFIX = 'DEMO-PROX-';

export function isProximityDemo(deviceId: string) {
  return deviceId.startsWith(PROXIMITY_DEMO_PREFIX);
}

export function metric(value: number | null | undefined, unit = '', digits = 1) {
  return value == null || !Number.isFinite(value) ? 'N/A' : `${value.toFixed(digits)}${unit}`;
}
export function hasGps<T extends Pick<Reading, 'gpsValid' | 'latitude' | 'longitude'>>(reading: T | null | undefined): reading is T & { gpsValid: true; latitude: number; longitude: number } {
  return !!reading?.gpsValid && reading.latitude != null && reading.longitude != null &&
    Number.isFinite(reading.latitude) && Number.isFinite(reading.longitude);
}
export function healthStatus(reading: Pick<Reading, 'spo2' | 'heartRate' | 'o2Env' | 'co2' | 'temperature'> | null | undefined, online: boolean, hasEnvironmentNotice = false): 'normal' | 'warning' | 'critical' {
  if (reading && ((reading.spo2 != null && reading.spo2 < 90) || (reading.o2Env != null && reading.o2Env <= 19.5) || (reading.co2 != null && reading.co2 > 5000))) return 'critical';
  if (hasEnvironmentNotice || !online || !reading || reading.spo2 == null || reading.heartRate == null || reading.o2Env == null ||
      reading.spo2 <= 94 || (reading.co2 != null && reading.co2 > 1000) || (reading.temperature != null && reading.temperature > 38)) return 'warning';
  return 'normal';
}
