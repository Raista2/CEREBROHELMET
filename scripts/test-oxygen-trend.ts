import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { predictOxygenTrend } from '../src/services/oxygenTrend.ts';
import { RescuerHudHome } from '../src/components/RescuerHudHome.tsx';
import type { DeviceSummary } from '../src/types/telemetry.ts';
import { OxygenTrendNotice } from '../src/components/OxygenTrendNotice.tsx';
import { healthStatus } from '../src/utils/telemetry.ts';

const now = Date.parse('2026-12-01T08:00:00Z');
const series = (values: (number | null)[], offsets?: number[]) => values.map((o2Env, i) => ({
  o2Env, packetId: i + 1,
  receivedAt: new Date(now + (offsets?.[i] ?? (i - values.length + 1) * 5) * 1000),
}));
const declining = series([20.4, 20.35, 20.30, 20.25, 20.20, 20.15]);
const prediction = predictOxygenTrend(declining, now);
assert.ok(prediction);
assert.ok(Math.abs(prediction.slopePerMinute + 0.6) < 1e-8);
assert.ok(Math.abs(prediction.estimatedSecondsToThreshold - 65) < 1e-8);
assert.equal(prediction.sampleCount, 6);
assert.equal(prediction.observationSpanSec, 25);
assert.ok(prediction.projectedO2 < 19.5);
assert.deepEqual(predictOxygenTrend([...declining].reverse(), now), prediction);

const suppressed: [string, ReturnType<typeof series>][] = [
  ['flat', series([20, 20, 20, 20, 20, 20])],
  ['rising', series([19.9, 19.95, 20, 20.05, 20.1, 20.15])],
  ['not near threshold', series([21.4, 21.3, 21.2, 21.1, 21.0, 20.9])],
  ['crossing too far away', series([20.25, 20.23, 20.21, 20.19, 20.17, 20.15])],
  ['single spike', series([20.4, 20.4, 20.4, 20.4, 20.4, 19.8])],
  ['zigzag', series([20.3, 20.1, 20.35, 20.05, 20.25, 19.9])],
  ['poor regression fit', series([20.5, 20.499, 20.498, 20.497, 20.496, 19.9])],
  ['recovering tail', series([20.5, 20.45, 20.4, 20.35, 20.3, 20.25, 20.2, 20.15, 20.18, 20.20])],
  ['flat tail', series([20.5, 20.4, 20.3, 20.2, 20.1, 20, 19.9, 19.9, 19.9])],
  ['missing measurement', series([20.4, 20.35, null, 20.25, 20.2, 20.15])],
  ['invalid sentinel', series([20.4, 20.35, -1, 20.25, 20.2, 20.15])],
  ['long packet gap', series([20.4, 20.35, 20.3, 20.25, 20.2, 20.15], [-50, -45, -40, -10, -5, 0])],
  ['already at threshold', series([20.0, 19.9, 19.8, 19.7, 19.6, 19.5])],
  ['already below threshold', series([20.0, 19.9, 19.8, 19.7, 19.6, 19.49])],
  ['too few samples', declining.slice(1)],
  ['insufficient time span', series([20.4, 20.35, 20.3, 20.25, 20.2, 20.15], [-5, -4, -3, -2, -1, 0])],
  ['duplicate timestamps', declining.map(p => ({ ...p, receivedAt: new Date(now) }))],
  ['duplicate packets', declining.map(p => ({ ...p, packetId: 1 }))],
];
for (const [label, points] of suppressed) assert.equal(predictOxygenTrend(points, now), null, label);
assert.equal(predictOxygenTrend(declining, now + 16000), null, 'stale data');
assert.equal(predictOxygenTrend(declining, now - 1), null, 'future data');
assert.ok(predictOxygenTrend(declining, now + 15000), 'freshness boundary');
assert.equal(predictOxygenTrend([...declining, { o2Env: null, receivedAt: new Date(now + 1), packetId: 7 }], now + 1), null);
const normal = { spo2: 98, heartRate: 78, o2Env: 20.15, co2: null, temperature: null };
assert.equal(healthStatus(normal, true, true), 'warning');
assert.equal(healthStatus({ ...normal, o2Env: 19.5 }, true, true), 'critical');
const html = renderToStaticMarkup(createElement(OxygenTrendNotice, { prediction, deviceName: 'Rescuer A' }));
assert.ok(html.includes('Peringatan dini O2'));
assert.ok(html.includes('65 detik'));
assert.ok(html.includes('jika tren berlanjut'));
const device: DeviceSummary = {
  id: 'device-a', deviceId: 'RESCUE-A', name: 'Rescuer A', createdAt: new Date(now).toISOString(),
  isOnline: true, healthStatus: 'warning', unacknowledgedAlertsCount: 1, activeAlerts: [],
  lastReading: null, oxygenPrediction: prediction,
};
const renderHome = (online: boolean) => renderToStaticMarkup(createElement(RescuerHudHome, {
  devices: [{ ...device, isOnline: online }], onSelectDevice: () => {}, onOpenMap: () => {},
}));
assert.ok(renderHome(true).includes('Peringatan dini O2'));
assert.ok(renderHome(true).includes('O2 menurun'));
assert.ok(!renderHome(false).includes('Peringatan dini O2'));
console.log('Oxygen trend checks passed: extrapolation, fit, direction, recovery, freshness, gaps, missing/duplicate readings, thresholds and rendered notice.');
