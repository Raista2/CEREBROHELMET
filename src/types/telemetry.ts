export interface Reading {
  id: string;
  deviceId: string;
  spo2: number | null;
  heartRate: number | null;
  o2Env: number | null;
  co2: number | null;
  temperature: number | null;
  humidity: number | null;
  latitude: number | null;
  longitude: number | null;
  rssi: number | null;
  snr: number | null;
  packetId: number | null;
  fingerDetected: boolean | null;
  o2Millivolts: number | null;
  mqVoltage: number | null;
  gpsValid: boolean;
  locationMode: 'GPS' | 'BLE' | 'NONE';
  altitude: number | null;
  satellites: number | null;
  peers: Record<string, 'NEAR' | 'MEDIUM' | 'FAR' | 'LOST'> | null;
  receivedAt: string;
  recordedAt: string;
  createdAt: string;
}

export interface Alert {
  id: string;
  deviceId: string;
  type: string;
  severity: 'critical' | 'warning' | 'info';
  message: string;
  value?: number | null;
  acknowledged: boolean;
  createdAt: string;
  device?: {
    deviceId: string;
    name?: string | null;
  };
}

export interface OxygenPrediction {
  currentO2: number;
  threshold: number;
  slopePerMinute: number;
  estimatedSecondsToThreshold: number;
  projectedO2: number;
  horizonSec: number;
  sampleCount: number;
  observationSpanSec: number;
  rSquared: number;
  latestReceivedAt: string;
}

export interface MqDeviation {
  volts: number;
  baselineVolts: number;
  thresholdVolts: number;
  durationSec: number;
  latestReceivedAt: string;
}

export interface DeviceSummary {
  id: string;
  deviceId: string;
  name?: string | null;
  createdAt: string;
  lastSeenAt?: string | null;
  lastRssi?: number | null;
  lastSnr?: number | null;
  isOnline: boolean;
  healthStatus: 'normal' | 'warning' | 'critical';
  unacknowledgedAlertsCount: number;
  activeAlerts: Alert[];
  lastReading?: Reading | null;
  oxygenPrediction?: OxygenPrediction | null;
  mqDeviation?: MqDeviation | null;
}

export interface DeviceDetail extends DeviceSummary {
  readings: Reading[];
  alerts: Alert[];
}

export interface SystemStatus {
  system: string;
  status: string;
  totalDevices: number;
  totalReadings: number;
  unackAlerts: number;
  sseClients: number;
  timestamp: string;
}
