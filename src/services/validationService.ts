import { z } from 'zod';

// -1 is the firmware's unavailable-sensor sentinel. Null never becomes zero.
const sensor = (min: number, max: number, integer = false) =>
  z.union([z.literal(-1), integer ? z.number().int().min(min).max(max) : z.number().min(min).max(max)])
    .nullish().transform(value => value == null || value === -1 ? null : value);
const flag = z.union([z.boolean(), z.literal(0), z.literal(1)]).transform(Boolean);
const timestamp = z.union([z.number().finite(), z.string(), z.date()]).transform((value, ctx) => {
  const date = value instanceof Date ? value : new Date(typeof value === 'number' && value < 1e11 ? value * 1000 : value);
  if (!Number.isFinite(date.getTime())) {
    ctx.addIssue({ code: 'custom', message: 'Invalid timestamp' });
    return z.NEVER;
  }
  return date;
});

export const ReadingPayloadSchema = z.object({
  src: z.string().regex(/^[A-Z]$/).optional(),
  device_id: z.string().trim().min(3).max(64).optional(),
  deviceId: z.string().trim().min(3).max(64).optional(),
  id: z.number().int().min(0).max(4294967295).optional(),
  spo2: sensor(0, 100),
  hr: sensor(20, 250, true),
  heart_rate: sensor(20, 250, true),
  heartRate: sensor(20, 250, true),
  finger: flag.optional(),
  o2: sensor(0, 100),
  o2_env: sensor(0, 100),
  o2Env: sensor(0, 100),
  o2mv: sensor(0, 4096),
  mq: sensor(0, 4.096),
  // Legacy fields remain optional. MQ voltage is NOT CO2 ppm.
  co2: sensor(200, 15000, true),
  temperature: z.number().min(-40).max(85).nullish(),
  humidity: sensor(0, 100),
  lat: z.number().min(-90).max(90).nullish(),
  latitude: z.number().min(-90).max(90).nullish(),
  lng: z.number().min(-180).max(180).nullish(),
  longitude: z.number().min(-180).max(180).nullish(),
  gps: flag.optional(),
  loc: z.enum(['GPS', 'BLE', 'NONE']).optional(),
  alt: z.number().finite().nullish(),
  sat: z.number().int().min(0).max(255).nullish(),
  peers: z.record(z.string().regex(/^[A-Z]$/), z.enum(['NEAR', 'MEDIUM', 'FAR', 'LOST'])).default({}),
  rssi: z.number().int().min(-150).max(10).nullish(),
  snr: z.number().min(-30).max(30).nullish(),
  gateway_age_ms: z.number().int().min(0).max(4294967295).default(0),
  timestamp: timestamp.optional(),
  recordedAt: timestamp.optional(),
}).superRefine((data, ctx) => {
  if (!data.src && !data.device_id && !data.deviceId) ctx.addIssue({ code: 'custom', message: 'src or device_id is required', path: ['src'] });
  const lat = data.lat ?? data.latitude;
  const lng = data.lng ?? data.longitude;
  if ((data.gps === true || data.loc === 'GPS') && (lat == null || lng == null))
    ctx.addIssue({ code: 'custom', message: 'GPS fix requires coordinates', path: ['gps'] });
  if (data.gps === false && data.loc === 'GPS') ctx.addIssue({ code: 'custom', message: 'GPS mode conflicts with invalid fix', path: ['loc'] });
}).transform(data => {
  const lat = data.lat ?? data.latitude ?? null;
  const lng = data.lng ?? data.longitude ?? null;
  const gpsValid = data.gps ?? (data.loc === 'GPS' || (!data.src && lat != null && lng != null));
  const locationMode = gpsValid ? 'GPS' : Object.values(data.peers).some(zone => zone !== 'LOST') ? 'BLE' : 'NONE';
  const receivedAt = new Date(Date.now() - data.gateway_age_ms);
  return {
    receivedAt,
    deviceId: data.src ? `RESCUE-${data.src}` : (data.device_id ?? data.deviceId)!,
    packetId: data.id ?? null,
    spo2: data.finger === false ? null : data.spo2,
    heartRate: data.finger === false ? null : data.hr ?? data.heart_rate ?? data.heartRate,
    fingerDetected: data.finger ?? null,
    o2Env: data.o2 ?? data.o2_env ?? data.o2Env,
    o2Millivolts: data.o2mv,
    mqVoltage: data.mq,
    co2: data.co2,
    temperature: data.temperature ?? null,
    humidity: data.humidity,
    latitude: gpsValid ? lat : null,
    longitude: gpsValid ? lng : null,
    gpsValid, locationMode,
    altitude: gpsValid ? data.alt ?? null : null,
    satellites: data.sat ?? null,
    peers: data.peers,
    rssi: data.rssi ?? null,
    snr: data.snr ?? null,
    recordedAt: data.timestamp ?? data.recordedAt ?? receivedAt,
  };
});

export const IngestPayloadSchema = z.union([ReadingPayloadSchema, z.array(ReadingPayloadSchema).min(1).max(100)]);
export type NormalizedReading = z.infer<typeof ReadingPayloadSchema>;
