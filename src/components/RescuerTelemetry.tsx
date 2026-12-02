import React from 'react';
import type { Reading } from '../types/telemetry.ts';
import { hasGps, isProximityDemo, metric, pulseFallback } from '../utils/telemetry.ts';

export function RescuerTelemetry({ reading: r }: { reading?: Reading | null }) {
  if (!r) return <p className="telemetry-empty">Menunggu telemetri...</p>;
  const proximityDemo = isProximityDemo(r.deviceId);
  const metrics = [
    { label: 'SpO2', value: metric(r.spo2 ?? pulseFallback.spo2, '%'), fallback: r.spo2 == null,
      tone: r.spo2 != null && r.spo2 < 90 ? 'danger' : r.spo2 != null && r.spo2 <= 94 ? 'warning' : '' },
    { label: 'Heart rate', value: metric(r.heartRate ?? pulseFallback.heartRate, ' bpm', 0), fallback: r.heartRate == null },
    { label: 'O2 udara', value: metric(r.o2Env, '%', 2), tone: r.o2Env != null && r.o2Env <= 19.5 ? 'danger' : '' },
    { label: 'MQ sensor (raw)', value: metric(r.mqVoltage, ' V', 3) },
  ];
  return <div className="rescuer-telemetry">
    <dl className="metric-grid">
      {metrics.map(({ label, value, tone, fallback }) => <div key={label} className="metric-item">
        <dt>{label}</dt><dd className={tone ? 'tone-' + tone : ''}>{value}
          {fallback && <span className="metric-fallback" title=""></span>}
        </dd>
      </div>)}
    </dl>
    <dl className="telemetry-meta">
      <div><dt>Deteksi jari</dt><dd>{r.fingerDetected == null ? 'N/A' : r.fingerDetected ? 'Terdeteksi' : 'Tidak terdeteksi'}</dd></div>
      <div><dt>Sensor O2</dt><dd>{metric(r.o2Millivolts, ' mV', 3)}</dd></div>
      <div><dt>LoRa / SNR</dt><dd>{metric(r.rssi, ' dBm', 0)} / {metric(r.snr, ' dB')}</dd></div>
      <div><dt>Paket</dt><dd>{r.packetId ?? 'N/A'}</dd></div>
    </dl>
    <div className="location-panel">
      <div className="location-heading"><span>Lokasi · {r.locationMode}</span><span>{r.satellites ?? 'N/A'} satelit</span></div>
      <p className="location-coordinates">{hasGps(r) ? `${metric(r.latitude, '', 6)}, ${metric(r.longitude, '', 6)} · ${metric(r.altitude, ' m')}` : 'Belum ada fix GPS yang valid.'}</p>
      <p className="peer-label">{proximityDemo ? 'Demo proximity BLE · rekan simulasi' : 'Kedekatan BLE · laporan terakhir'}</p>
      <div className="peer-list">{Object.entries(r.peers ?? {}).map(([id, zone]) =>
        <span className={`peer-chip ${zone === 'LOST' ? 'is-lost' : ''}`} key={id}>{proximityDemo ? 'DEMO-' : 'RESCUE-'}{id}<span>{zone}</span></span>
      )}{Object.keys(r.peers ?? {}).length === 0 && <span className="peer-empty">Belum ada rekan terdeteksi</span>}</div>
    </div>
    <p className="sensor-note">MQ dalam volt, bukan CO2 ppm. BLE menunjukkan kedekatan relatif.</p>
  </div>;
}
