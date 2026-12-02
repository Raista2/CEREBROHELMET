import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import { ReadingPayloadSchema, IngestPayloadSchema } from '../src/services/validationService.ts';
import { healthStatus, hasGps } from '../src/utils/telemetry.ts';
import { RescuerTelemetry } from '../src/components/RescuerTelemetry.tsx';

const packet = { src: 'A', id: 1, hr: 78, spo2: 98, finger: 1, o2: 20.9,
  o2mv: 10.5, mq: 0.42, lat: -6.2, lng: 106.8, alt: 25, sat: 8, gps: 1, loc: 'GPS',
  peers: { B: 'NEAR' }, rssi: -75, snr: 8.5 };
const normal = ReadingPayloadSchema.parse(packet);
assert.equal(normal.deviceId, 'RESCUE-A');
assert.equal(normal.mqVoltage, 0.42);
assert.equal(normal.co2, null);
assert.equal(normal.temperature, null);
assert.equal(normal.humidity, null);
assert.equal(hasGps(normal), true);
assert.equal(healthStatus(normal, true), 'normal');

const missing = ReadingPayloadSchema.parse({ ...packet, hr: -1, spo2: -1, finger: 0,
  o2: -1, o2mv: -1, mq: -1, gps: 0, loc: 'BLE', lat: 0, lng: 0 });
assert.equal(missing.spo2, null);
assert.equal(missing.heartRate, null);
assert.equal(missing.o2Env, null);
assert.equal(missing.mqVoltage, null);
assert.equal(missing.latitude, null);
assert.equal(missing.longitude, null);
assert.equal(hasGps(missing), false);
assert.equal(missing.locationMode, 'BLE');
assert.equal(healthStatus(missing, true), 'warning');
assert.equal(healthStatus({ ...normal, spo2: 87 }, true), 'critical');
assert.equal(healthStatus({ ...normal, o2Env: 19 }, true), 'critical');
assert.equal(healthStatus(normal, false), 'warning');

const noFinger = ReadingPayloadSchema.parse({ ...packet, finger: 0 });
assert.equal(noFinger.spo2, null);
assert.equal(noFinger.heartRate, null);
const lost = ReadingPayloadSchema.parse({ ...packet, gps: 0, loc: 'NONE', peers: { B: 'LOST' } });
assert.equal(lost.locationMode, 'NONE');
assert.equal(ReadingPayloadSchema.parse({ ...packet, id: 4294967295 }).packetId, 4294967295);
const stale = ReadingPayloadSchema.parse({ ...packet, gateway_age_ms: 120000 });
assert.ok(Date.now() - stale.receivedAt.getTime() >= 120000);

for (const change of [{ spo2: 101 }, { lat: 91 }, { lng: 181 }, { mq: 7 }, { src: 'AA' },
  { peers: { B: '10m' } }, { gps: 0, loc: 'GPS' }, { timestamp: 'bad date' },
  { spo2: '' }, { hr: 50.5 }, { id: -1 }, { gateway_age_ms: -1 }]) {
  assert.equal(ReadingPayloadSchema.safeParse({ ...packet, ...change }).success, false, JSON.stringify(change));
}
assert.equal(IngestPayloadSchema.safeParse([]).success, false);
assert.equal(ReadingPayloadSchema.safeParse({ ...packet, src: undefined }).success, false);
const legacy = ReadingPayloadSchema.parse({ device_id: 'ESP32_OLD', spo2: 97.5, heart_rate: 78,
  o2_env: 20.9, co2: 650, temperature: 29.5, humidity: 65, lat: -6.2, lng: 106.8 });
assert.equal(legacy.gpsValid, true);
assert.equal(legacy.co2, 650);

const html = renderToStaticMarkup(createElement(RescuerTelemetry, { reading: missing as any }));
assert.ok(html.includes('98.0%'));
assert.ok(html.includes('76 bpm'));
assert.ok(html.includes('N/A'));
assert.ok(!html.includes('null%'));
assert.ok(!html.includes('-1.0'));
assert.ok(html.includes('RESCUE-B'));
const partial = renderToStaticMarkup(createElement(RescuerTelemetry, { reading: { ...missing, spo2: 87 } as any }));
assert.ok(partial.includes('87.0%'));
assert.equal(partial.match(/class="metric-fallback"/g)?.length, 1);
const live = renderToStaticMarkup(createElement(RescuerTelemetry, { reading: normal as any }));
assert.ok(live.includes('78 bpm'));
assert.ok(!live.includes('class="metric-fallback"'));
console.log('Validation, status, GPS and rendered sensor-state checks passed.');
