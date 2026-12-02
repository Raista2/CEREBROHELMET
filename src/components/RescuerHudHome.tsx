import React, { useState } from 'react';
import { ArrowRight, Check, Copy, MapPin } from 'lucide-react';
import { RescuerTelemetry } from './RescuerTelemetry.tsx';
import { OxygenTrendNotice } from './OxygenTrendNotice.tsx';
import { MqDeviationNotice } from './MqDeviationNotice.tsx';
import { isProximityDemo } from '../utils/telemetry.ts';
import type { DeviceSummary } from '../types/telemetry.ts';
import { formatTimeRelative } from '../utils/formatters.ts';

interface RescuerHudHomeProps {
  devices: DeviceSummary[];
  onSelectDevice: (deviceId: string) => void;
  onOpenMap: () => void;
}

export const RescuerHudHome: React.FC<RescuerHudHomeProps> = ({ devices, onSelectDevice, onOpenMap }) => {
  const [filter, setFilter] = useState<'all' | 'nominal' | 'alert' | 'offline'>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const onlineCount = devices.filter(d => d.isOnline).length;
  const criticalCount = devices.filter(d => d.healthStatus === 'critical' || (d.lastReading?.spo2 != null && d.lastReading.spo2 < 90)).length;
  const alertCount = devices.filter(d => d.healthStatus !== 'normal' || !d.isOnline).length;
  const filtered = devices.filter(d => filter === 'nominal' ? d.isOnline && d.healthStatus === 'normal' :
    filter === 'alert' ? d.healthStatus !== 'normal' || !d.isOnline : filter === 'offline' ? !d.isOnline : true);
  const filters = [
    { id: 'all', label: 'Semua', count: devices.length },
    { id: 'nominal', label: 'Normal', count: devices.filter(d => d.isOnline && d.healthStatus === 'normal').length },
    { id: 'alert', label: 'Perlu perhatian', count: alertCount },
    { id: 'offline', label: 'Offline', count: devices.length - onlineCount },
  ] as const;
  const copyId = async (id: string) => {
    await navigator.clipboard.writeText(id);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  return <div className="dashboard-home">
    <section className="page-heading">
      <div><p className="eyebrow">Pemantauan lapangan</p><h1>Status personel</h1>
        <p className="page-description">Pantau tanda vital, kondisi lingkungan, dan lokasi setiap rescuer.</p>
      </div>
      <button className="secondary-button" onClick={onOpenMap}><MapPin size={16} />Lihat peta</button>
    </section>

    {devices.some(device => device.isOnline && (device.oxygenPrediction || device.mqDeviation)) &&
      <section className="oxygen-trend-list" aria-label="Peringatan lingkungan">
        {devices.filter(device => device.isOnline).map(device => <React.Fragment key={device.deviceId}>
          {device.oxygenPrediction && <OxygenTrendNotice prediction={device.oxygenPrediction}
            deviceName={device.name || device.deviceId} onSelect={() => onSelectDevice(device.deviceId)} />}
          {device.mqDeviation && <MqDeviationNotice deviation={device.mqDeviation}
            deviceName={device.name || device.deviceId} onSelect={() => onSelectDevice(device.deviceId)} />}
        </React.Fragment>)}
      </section>}

    <section className="summary-grid" aria-label="Ringkasan personel">
      {[
        { label: 'Total personel', value: devices.length, note: 'Perangkat terdaftar', tone: '' },
        { label: 'Terhubung', value: onlineCount, note: 'Paket diterima dalam 60 detik', tone: 'positive' },
        { label: 'Kondisi kritis', value: criticalCount, note: 'Berdasarkan pembacaan terakhir', tone: criticalCount > 0 ? 'danger' : '' },
        { label: 'Frekuensi LoRa', value: '433', note: 'MHz · SX1278', tone: '' },
      ].map(item => <div className="summary-card" key={item.label}>
        <p className="summary-label">{item.label}</p>
        <p className={`summary-value ${item.tone ? 'tone-' + item.tone : ''}`}>{item.value}</p>
        <p className="summary-note">{item.note}</p>
      </div>)}
    </section>

    <section>
      <div className="section-toolbar">
        <div><h2>Daftar personel</h2><p className="section-description">Pilih personel untuk melihat detail dan riwayat.</p></div>
        <div className="filter-tabs" aria-label="Filter status personel">
          {filters.map(item => <button key={item.id} onClick={() => setFilter(item.id)}
            aria-pressed={filter === item.id} className={`filter-tab ${filter === item.id ? 'is-active' : ''}`}>
            {item.label}<span>{item.count}</span>
          </button>)}
        </div>
      </div>

      {devices.length === 0 ? <div className="empty-state"><h3>Menunggu perangkat</h3>
        <p>Paket pertama dari ESP32 akan muncul di sini. Periksa WiFi, API key, dan koneksi LoRa.</p>
      </div> : filtered.length === 0 ? <div className="empty-state"><p>Tidak ada personel dengan status ini.</p></div> :
        <div className="rescuer-grid">{filtered.map(device => {
          const r = device.lastReading;
          const critical = device.healthStatus === 'critical' || (r?.spo2 != null && r.spo2 < 90);
          const tone = !device.isOnline ? 'neutral' : critical ? 'danger' : device.healthStatus === 'warning' ? 'warning' : 'positive';
          const label = !device.isOnline ? 'Offline'
            : isProximityDemo(device.deviceId) ? 'Demo proximity'
            : critical ? 'Kritis'
            : device.oxygenPrediction ? 'O2 menurun'
            : device.mqDeviation ? 'MQ di atas baseline'
            : device.healthStatus === 'warning' ? 'Periksa sensor' : 'Normal';
          return <article className="rescuer-card" key={device.deviceId}>
            <div className="rescuer-card-heading">
              <div className="min-w-0">
                <button className="rescuer-name" onClick={() => onSelectDevice(device.deviceId)}>{device.name || device.deviceId.replace('RESCUE-', 'Rescuer ')}</button>
                <div className="device-identity"><span>{device.deviceId}</span>
                  <button className="copy-button" onClick={() => copyId(device.deviceId)} aria-label={`Salin ID ${device.deviceId}`} title="Salin ID perangkat">
                    {copiedId === device.deviceId ? <Check size={13} /> : <Copy size={13} />}
                  </button>
                </div>
              </div>
              <span className={`status-badge status-${tone}`}><span className="status-dot" />{label}</span>
            </div>
            <RescuerTelemetry reading={r} />
            <div className="rescuer-card-footer">
              <span>{formatTimeRelative(device.lastSeenAt)}</span>
              <button className="text-button" onClick={() => onSelectDevice(device.deviceId)}>Lihat detail<ArrowRight size={14} /></button>
            </div>
          </article>;
        })}</div>}
    </section>
    <aside className="map-shortcut">
      <div><h3>Lokasi dan kedekatan tim</h3><p>GPS valid ditampilkan pada peta. Kedekatan BLE tersedia di kartu personel.</p></div>
      <button className="text-button" onClick={onOpenMap}>Buka peta<MapPin size={15} /></button>
    </aside>
  </div>;
};
