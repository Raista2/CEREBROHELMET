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
  console.log('API integration passed: auth, SQLite persistence, null readings, SSE, GPS/BLE, alerts/cooldown, rename, history, CSV, reset guard and offline detection.');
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
