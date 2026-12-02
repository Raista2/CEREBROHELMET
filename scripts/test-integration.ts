import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import express from 'express';

const testRoot = path.resolve('.test-data');
fs.mkdirSync(testRoot, { recursive: true });
const dir = fs.mkdtempSync(path.join(testRoot, 'rescuer-api-'));
fs.closeSync(fs.openSync(path.join(dir, 'test.db'), 'w'));
process.env.DATABASE_URL = 'file:' + path.join(dir, 'test.db').replaceAll('\\', '/');
process.env.INGEST_API_KEY = 'integration-test-key';
process.env.ENABLE_DEMO = 'false';
const push = spawnSync(process.execPath, ['node_modules/prisma/build/index.js', 'db', 'push', '--skip-generate'], {
  env: process.env, encoding: 'utf8',
});
assert.equal(push.status, 0, push.stdout + push.stderr);
const { default: router } = await import('../src/server/routes.ts');
const { prisma } = await import('../src/lib/prisma.ts');
const { checkOfflineDevices } = await import('../src/services/alertService.ts');
const app = express();
app.use(express.json());
app.use('/api', router);
const server = app.listen(0, '127.0.0.1');
await new Promise<void>(resolve => server.once('listening', resolve));
const address = server.address() as { port: number };
const base = `http://127.0.0.1:${address.port}/api`;
const request = (url: string, method = 'GET', body?: unknown, key = process.env.INGEST_API_KEY) =>
  fetch(base + url, { method, headers: { 'Content-Type': 'application/json', 'x-api-key': key ?? '' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
const packet = { src: 'A', id: 1, hr: 78, spo2: 98, finger: 1, o2: 20.9, o2mv: 10.5,
  mq: 0.42, gps: 1, loc: 'GPS', lat: -6.2, lng: 106.8, alt: 25, sat: 8, peers: { B: 'NEAR' }, rssi: -75, snr: 8.5 };
let exitCode = 0;
let streamAbort: AbortController | undefined;
try {
  assert.equal((await request('/ingest', 'POST', packet, 'wrong')).status, 401);
  assert.equal((await request('/ingest', 'POST', { ...packet, spo2: 105 })).status, 400);
  streamAbort = new AbortController();
  const stream = await fetch(base + '/stream', { signal: streamAbort.signal });
  assert.ok(stream.headers.get('content-type')?.includes('text/event-stream'));
  const reader = stream.body!.getReader();
  const greeting = new TextDecoder().decode((await reader.read()).value);
  assert.ok(greeting.includes('event: connected'));
  const ingested = await request('/ingest', 'POST', packet);
  assert.equal(ingested.status, 201);
  assert.equal((await ingested.json()).alertsTriggered, 0);
  const update = new TextDecoder().decode((await reader.read()).value);
  assert.ok(update.includes('event: reading'));
  await reader.cancel();
  streamAbort.abort();

  const devices = await (await request('/devices')).json();
  assert.equal(devices.length, 1);
  assert.equal(devices[0].deviceId, 'RESCUE-A');
  assert.equal(devices[0].healthStatus, 'normal');
  assert.equal(devices[0].lastReading.co2, null);
  assert.deepEqual(devices[0].lastReading.peers, { B: 'NEAR' });
  assert.equal(devices[0].lastReading.gpsValid, true);

  const absent = { ...packet, id: 2, hr: -1, spo2: -1, finger: 0, o2: -1, mq: -1, o2mv: -1, gps: 0, loc: 'BLE', lat: 0, lng: 0 };
  const absentRes = await request('/ingest', 'POST', absent);
  assert.equal(absentRes.status, 201);
  assert.equal((await absentRes.json()).alertsTriggered, 0);
  let detail = await (await request('/devices/RESCUE-A')).json();
  assert.equal(detail.lastReading.spo2, null);
  assert.equal(detail.lastReading.latitude, null);
  assert.equal(detail.lastReading.locationMode, 'BLE');
  assert.equal(detail.healthStatus, 'warning');

  assert.equal((await request('/ingest', 'POST', { ...packet, id: 3, spo2: 87 })).status, 201);
  assert.equal((await request('/ingest', 'POST', { ...packet, id: 4, spo2: 86 })).status, 201);
  let alerts = await (await request('/alerts')).json();
  assert.equal(alerts.filter((a: any) => a.type === 'SPO2_CRITICAL').length, 1, 'Cooldown prevents repeated alerts');
  assert.equal((await request('/alerts/' + alerts[0].id, 'PATCH', { acknowledged: true })).status, 200);
  assert.equal((await request('/devices/RESCUE-A', 'PATCH', { name: 'Team Alpha' })).status, 200);
  detail = await (await request('/devices/RESCUE-A')).json();
  assert.equal(detail.name, 'Team Alpha');

  const history = await (await request('/devices/RESCUE-A/readings?limit=2')).json();
  assert.equal(history.total, 4);
  assert.equal(history.readings.length, 2);
  const csv = await (await request('/readings/export?deviceId=RESCUE-A')).text();
  assert.ok(csv.includes('MQ_Volts'));
  assert.ok(csv.includes('BLE_Peers'));
  assert.ok(csv.includes('RESCUE-A'));
  assert.equal((await request('/simulate/reset', 'POST', {})).status, 403);
  assert.equal(await prisma.reading.count(), 4);

  // A delayed retry from the same node must not make a currently live node offline.
  assert.equal((await request('/ingest', 'POST', { ...packet, id: 9, gateway_age_ms: 120000 })).status, 201);
  const stillLive = await (await request('/devices/RESCUE-A')).json();
  assert.equal(stillLive.isOnline, true);
  assert.equal(stillLive.lastReading.packetId, 4);

  // Buffered data is historical; it must not reset online status to "now".
  assert.equal((await request('/ingest', 'POST', { ...packet, src: 'C', gateway_age_ms: 120000 })).status, 201);
  const stale = await (await request('/devices/RESCUE-C')).json();
  assert.equal(stale.isOnline, false);
  const offline = await checkOfflineDevices();
  assert.ok(offline.some(a => a.deviceId === 'RESCUE-C' && a.type === 'NODE_OFFLINE'));
  assert.equal((await checkOfflineDevices()).length, 0);

  // Firmware-shaped, timestamped-by-gateway history should raise an early warning.
  const trendPayload = [20.4, 20.35, 20.30, 20.25, 20.20, 20.15].map((o2, i) => ({
    ...packet, src: 'P', id: i + 1, o2, gateway_age_ms: (5 - i) * 5000,
  }));
  const trendResult = await request('/ingest', 'POST', trendPayload);
  assert.equal(trendResult.status, 201);
  assert.equal((await trendResult.json()).alertsTriggered, 1);
  let predictedDevice = await (await request('/devices/RESCUE-P')).json();
  assert.ok(predictedDevice.oxygenPrediction);
  assert.equal(predictedDevice.healthStatus, 'warning');
  assert.equal(predictedDevice.oxygenPrediction.currentO2, 20.15);
  assert.ok(predictedDevice.oxygenPrediction.estimatedSecondsToThreshold < 120);
  const listWithPrediction = await (await request('/devices')).json();
  assert.ok(listWithPrediction.find((d: any) => d.deviceId === 'RESCUE-P').oxygenPrediction);
  let trendAlerts = await (await request('/alerts?deviceId=RESCUE-P')).json();
  assert.equal(trendAlerts.filter((a: any) => a.type === 'O2_DECLINING').length, 1);
  assert.equal(trendAlerts[0].severity, 'warning');

  // A late queued reading cannot create another early warning or replace live status.
  await request('/ingest', 'POST', { ...packet, src: 'P', id: 50, o2: 20.05, gateway_age_ms: 120000 });
  await request('/ingest', 'POST', { ...packet, src: 'P', id: 7, o2: 20.10 });
  trendAlerts = await (await request('/alerts?deviceId=RESCUE-P')).json();
  assert.equal(trendAlerts.filter((a: any) => a.type === 'O2_DECLINING').length, 1, 'Trend alert cooldown');
  assert.equal((await request('/alerts/' + trendAlerts[0].id, 'PATCH', { acknowledged: true })).status, 200);
  predictedDevice = await (await request('/devices/RESCUE-P')).json();
  assert.ok(predictedDevice.oxygenPrediction, 'Acknowledging history does not hide an active forecast');

  // Recovery removes the active notice but preserves the event in alert history.
  await request('/ingest', 'POST', { ...packet, src: 'P', id: 8, o2: 20.4 });
  predictedDevice = await (await request('/devices/RESCUE-P')).json();
  assert.equal(predictedDevice.oxygenPrediction, null);
  assert.equal(predictedDevice.healthStatus, 'normal');
  trendAlerts = await (await request('/alerts?deviceId=RESCUE-P&acknowledged=all')).json();
  assert.equal(trendAlerts.filter((a: any) => a.type === 'O2_DECLINING').length, 1);

  // Critical alerts use a different cooldown key: an early warning cannot suppress one.
  await request('/ingest', 'POST', { ...packet, src: 'P', id: 9, o2: 19.5 });
  predictedDevice = await (await request('/devices/RESCUE-P')).json();
  assert.equal(predictedDevice.oxygenPrediction, null);
  assert.equal(predictedDevice.healthStatus, 'critical');
  trendAlerts = await (await request('/alerts?deviceId=RESCUE-P&acknowledged=all')).json();
  assert.equal(trendAlerts.filter((a: any) => a.type === 'O2_CRITICAL').length, 1);

  // Missing fresh measurements and wholly buffered old trends cannot create forecasts.
  await request('/ingest', 'POST', trendPayload.map(p => ({ ...p, src: 'R', o2: -1 })));
  assert.equal((await (await request('/devices/RESCUE-R')).json()).oxygenPrediction, null);
  await request('/ingest', 'POST', trendPayload.map(p => ({ ...p, src: 'S', gateway_age_ms: p.gateway_age_ms + 120000 })));
  assert.equal((await (await request('/devices/RESCUE-S')).json()).oxygenPrediction, null);
  assert.equal((await (await request('/alerts?deviceId=RESCUE-S')).json()).length, 0);

  // Use the same payload as the serial-controlled LoRa proximity sketch.
  const demoPacket = { device_id: 'DEMO-PROX-A', id: 1, gps: 0, peers: { B: 'NEAR' }, rssi: -75, snr: 8.5 };
  const demoResult = await request('/ingest', 'POST', demoPacket);
  assert.equal(demoResult.status, 201);
  assert.equal((await demoResult.json()).alertsTriggered, 0);
  const demoDetail = await (await request('/devices/DEMO-PROX-A')).json();
  assert.equal(demoDetail.lastReading.locationMode, 'BLE');
  assert.deepEqual(demoDetail.lastReading.peers, { B: 'NEAR' });
  assert.equal(demoDetail.lastReading.spo2, null);
  assert.equal(demoDetail.lastReading.heartRate, null);
  assert.equal((await (await request('/devices/RESCUE-A')).json()).lastReading.packetId, 4);
  assert.equal((await request('/ingest', 'POST', {
    ...demoPacket, id: 2, peers: { B: 'LOST' },
  })).status, 201);
  const roster = await (await request('/devices')).json();
  const lostDemo = roster.find((device: { deviceId: string }) => device.deviceId === 'DEMO-PROX-A');
  assert.equal(lostDemo.lastReading.locationMode, 'NONE');
  assert.deepEqual(lostDemo.lastReading.peers, { B: 'LOST' });
  await prisma.device.update({
    where: { deviceId: 'DEMO-PROX-A' },
    data: { lastSeenAt: new Date(Date.now() - 61000) },
  });
  const afterDemo = await (await request('/devices')).json();
  assert.ok(!afterDemo.some((device: { deviceId: string }) => device.deviceId === 'DEMO-PROX-A'));
  assert.ok(!(await checkOfflineDevices()).some(alert => alert.deviceId === 'DEMO-PROX-A'));
  const mqSamples = (src: string, values: number[], ages: number[]) =>
    values.map((mq, i) => ({ ...packet, src, id: i + 1, mq, gateway_age_ms: ages[i] }));
  const mqAges = [21000, 15000, 10000, 5000, 0];
  const shortMqResult = await request('/ingest', 'POST', mqSamples('U', [0.61, 0.62, 0.63, 0.64], [15000, 10000, 5000, 0]));
  assert.equal(shortMqResult.status, 201);
  assert.equal((await shortMqResult.json()).alertsTriggered, 0);
  const gappedMqResult = await request('/ingest', 'POST', mqSamples('V', [0.61, 0.62, 0.63, 0.64], [25000, 20000, 5000, 0]));
  assert.equal(gappedMqResult.status, 201);
  assert.equal((await gappedMqResult.json()).alertsTriggered, 0);
  const brokenMqResult = await request('/ingest', 'POST', mqSamples('W', [0.61, 0.62, -1, 0.63, 0.64], mqAges));
  assert.equal(brokenMqResult.status, 201);
  assert.equal((await brokenMqResult.json()).alertsTriggered, 0);
  const sustainedMqResult = await request('/ingest', 'POST', mqSamples('X', [0.60, 0.61, 0.62, 0.65, 0.66], mqAges));
  assert.equal(sustainedMqResult.status, 201);
  assert.equal((await sustainedMqResult.json()).alertsTriggered, 1);
  let mqDevice = await (await request('/devices/RESCUE-X')).json();
  assert.equal(mqDevice.mqDeviation.volts, 0.66);
  assert.equal(mqDevice.mqDeviation.baselineVolts, 0.510);
  assert.equal(mqDevice.healthStatus, 'warning');
  const mqDevices = await (await request('/devices')).json();
  assert.ok(mqDevices.find((device: { deviceId: string }) => device.deviceId === 'RESCUE-X').mqDeviation);
  const repeatedHigh = await request('/ingest', 'POST', { ...packet, src: 'X', id: 6, mq: 0.71 });
  assert.equal((await repeatedHigh.json()).alertsTriggered, 0);
  const mqAlerts = await (await request('/alerts?deviceId=RESCUE-X')).json();
  assert.equal(mqAlerts.length, 1);
  assert.equal(mqAlerts[0].type, 'MQ_ABOVE_BASELINE');
  await request('/ingest', 'POST', { ...packet, src: 'X', id: 7, mq: 0.51 });
  mqDevice = await (await request('/devices/RESCUE-X')).json();
  assert.equal(mqDevice.mqDeviation, null);
  assert.equal(mqDevice.healthStatus, 'normal');
  console.log('API integration passed, including sustained MQ, cooldown and recovery.');
} catch (error) {
  console.error(error);
  exitCode = 1;
} finally {
  streamAbort?.abort();
  server.closeAllConnections();
  await new Promise<void>(resolve => server.close(() => resolve()));
  await prisma.$disconnect();
  assert.ok(path.resolve(dir).startsWith(testRoot + path.sep));
  fs.rmSync(dir, { recursive: true, force: true });
}
process.exit(exitCode); // Event bus heartbeat otherwise holds this test process open.
