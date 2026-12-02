import { RescuerTelemetry } from './RescuerTelemetry.tsx';
import { OxygenTrendNotice } from './OxygenTrendNotice.tsx';
import { MqDeviationNotice } from './MqDeviationNotice.tsx';
import { hasGps, metric } from '../utils/telemetry.ts';
import React, { useState, useEffect } from 'react';
import {
  ArrowLeft,
  Copy,
  Check,
  Edit2,
  Download,
  Activity,
  Heart,
  Droplets,
  Wind,
  Thermometer,
  CloudRain,
  MapPin,
  Radio,
  Signal,
  Clock,
  Calendar,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ReferenceLine,
  Legend,
} from 'recharts';
import L from 'leaflet';
import { DeviceDetail, Reading } from '../types/telemetry.ts';
import {
  formatDateTime,
  formatTimeRelative,
  getSpo2Status,
  getCo2Status,
  getO2Status,
  getTempStatus,
} from '../utils/formatters.ts';

interface DeviceDetailViewProps {
  deviceId: string;
  onBack: () => void;
  onUpdateName: (deviceId: string, newName: string) => Promise<void>;
}

export const DeviceDetailView: React.FC<DeviceDetailViewProps> = ({
  deviceId,
  onBack,
  onUpdateName,
}) => {
  const [device, setDevice] = useState<DeviceDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Time range filter for charts: 1h, 6h, 24h, 7d
  const [timeRange, setTimeRange] = useState<'1h' | '6h' | '24h' | '7d'>('24h');

  // Copy status
  const [copied, setCopied] = useState(false);

  // Inline rename
  const [isEditingName, setIsEditingName] = useState(false);
  const [newName, setNewName] = useState('');
  const [savingName, setSavingName] = useState(false);

  // Pagination for readings table
  const [page, setPage] = useState(1);
  const [limit] = useState(15);
  const [totalReadings, setTotalReadings] = useState(0);
  const [tableReadings, setTableReadings] = useState<Reading[]>([]);
  const [tableLoading, setTableLoading] = useState(false);

  // Fetch device details
  const fetchDeviceData = async () => {
    try {
      const res = await fetch(`/api/devices/${deviceId}`);
      if (!res.ok) throw new Error('Gagal memuat rincian perangkat');
      const data: DeviceDetail = await res.json();
      setDevice(data);
      setError(null);
      setNewName(data.name || '');
    } catch (err: any) {
      setError(err.message || 'Terjadi kesalahan');
    } finally {
      setLoading(false);
    }
  };

  // Fetch paginated readings for history table
  const fetchTableReadings = async (targetPage = 1) => {
    setTableLoading(true);
    try {
      const res = await fetch(`/api/devices/${deviceId}/readings?page=${targetPage}&limit=${limit}`);
      if (res.ok) {
        const json = await res.json();
        setTableReadings(json.readings);
        setTotalReadings(json.total);
        setPage(json.page);
      }
    } catch {
      // ignore
    } finally {
      setTableLoading(false);
    }
  };

  useEffect(() => {
    fetchDeviceData();
    fetchTableReadings(1);
    const interval = setInterval(() => {
      fetchDeviceData();
      fetchTableReadings(page);
    }, 4000);
    return () => clearInterval(interval);
  }, [deviceId, page]);

  const handleCopy = () => {
    navigator.clipboard.writeText(deviceId);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingName(true);
    try {
      await onUpdateName(deviceId, newName);
      if (device) setDevice({ ...device, name: newName });
      setIsEditingName(false);
    } finally {
      setSavingName(false);
    }
  };

  // Filter readings for chart based on timeRange
  const filterChartReadings = () => {
    if (!device?.readings) return [];
    const now = Date.now();
    let durationMs = 24 * 60 * 60 * 1000; // 24h
    if (timeRange === '1h') durationMs = 1 * 60 * 60 * 1000;
    if (timeRange === '6h') durationMs = 6 * 60 * 60 * 1000;
    if (timeRange === '7d') durationMs = 7 * 24 * 60 * 60 * 1000;

    const cutoff = now - durationMs;
    return device.readings
      .filter((r) => new Date(r.recordedAt).getTime() >= cutoff)
      .slice()
      .reverse() // oldest to newest for charts
      .map((r) => {
        const d = new Date(r.recordedAt);
        const timeStr = `${d.getHours().toString().padStart(2, '0')}:${d.getMinutes().toString().padStart(2, '0')}:${d.getSeconds().toString().padStart(2, '0')}`;
        return {
          ...r,
          formattedTime: timeStr,
        };
      });
  };

  const chartData = filterChartReadings();
  const lastReading = device?.readings?.[0];

  // Mini Map rendering
  const miniMapRef = React.useRef<HTMLDivElement>(null);
  const miniMapInstance = React.useRef<L.Map | null>(null);

  useEffect(() => {
    if (!miniMapRef.current || !device?.readings?.some(hasGps)) return;

    if (!miniMapInstance.current) {
      const first = device.readings.find(hasGps)!;
      const map = L.map(miniMapRef.current, {
        center: [first.latitude, first.longitude],
        zoom: 15,
        zoomControl: false,
      });

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap',
        maxZoom: 19,
      }).addTo(map);

      miniMapInstance.current = map;
    }

    const map = miniMapInstance.current;
    // Draw trail
    const coords: [number, number][] = device.readings
      .filter(hasGps)
      .map((r) => [r.latitude, r.longitude]);

    if (coords.length > 0) {
      // Clear old layers except tile
      map.eachLayer((layer) => {
        if (layer instanceof L.Polyline || layer instanceof L.Marker || layer instanceof L.CircleMarker) {
          map.removeLayer(layer);
        }
      });

      // Trail polyline
      L.polyline(coords, { color: '#a0bcd5', weight: 4, opacity: 0.7, dashArray: '6, 6' }).addTo(map);

      // Latest position marker
      const latest = coords[0];
      L.circleMarker(latest, {
        radius: 8,
        fillColor: '#a0bcd5',
        color: '#e6e9ed',
        weight: 3,
        opacity: 1,
        fillOpacity: 0.9,
      }).addTo(map);

      map.panTo(latest);
    }
  }, [device]);

  useEffect(() => () => { miniMapInstance.current?.remove(); miniMapInstance.current = null; }, []);

  if (loading) {
    return (
      <div className="py-20 text-center">
        <Activity className="w-8 h-8 mx-auto text-accent animate-spin mb-3" />
        <p className="text-muted text-sm">Memuat rincian telemetri node {deviceId}...</p>
      </div>
    );
  }

  if (error || !device) {
    return (
      <div className="py-12 text-center bg-panel rounded-lg border border-line">
        <AlertTriangle className="w-10 h-10 mx-auto text-danger mb-3" />
        <h3 className="text-lg font-semibold text-ink mb-1">Gagal Membuka Node</h3>
        <p className="text-muted text-sm mb-4">{error || 'Perangkat tidak ditemukan'}</p>
        <button
          onClick={onBack}
          className="px-4 py-2 bg-control hover:bg-control text-ink rounded-lg text-sm"
        >
          Kembali ke Dashboard
        </button>
      </div>
    );
  }

  const spo2Status = lastReading ? getSpo2Status(lastReading.spo2) : null;
  const co2Status = lastReading ? getCo2Status(lastReading.co2) : null;
  const o2Status = lastReading ? getO2Status(lastReading.o2Env) : null;
  const tempStatus = lastReading ? getTempStatus(lastReading.temperature) : null;

  return (
    <div className="device-detail space-y-6">
      {/* Top Header & Actions */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-panel border border-line p-5 rounded-lg">
        <div className="flex items-start sm:items-center space-x-3 sm:space-x-4">
          <button
            onClick={onBack}
            className="p-2 rounded-lg bg-inset border border-line hover:bg-control text-muted transition shrink-0"
            title="Kembali ke Dashboard"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-lg font-semibold text-accent bg-inset px-3 py-1 rounded-lg border border-line">
                {device.deviceId}
              </span>
              <button
                onClick={handleCopy}
                className="p-1.5 rounded-lg bg-inset border border-line hover:bg-control text-muted hover:text-ink transition"
                title="Salin ID ESP32"
              >
                {copied ? <Check className="w-4 h-4 text-positive" /> : <Copy className="w-4 h-4" />}
              </button>
              <span
                className={`text-xs font-semibold px-2.5 py-1 rounded-full border ${
                  device.isOnline
                    ? 'bg-positive/10 text-positive border-positive/30'
                    : 'bg-control text-muted border-line'
                }`}
              >
                {device.isOnline ? 'Online (Aktif)' : 'Offline (>60 detik)'}
              </span>
            </div>

            {/* Editable Name */}
            {isEditingName ? (
              <form onSubmit={handleSaveName} className="flex items-center space-x-2 mt-2">
                <input
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  className="px-2.5 py-1 text-sm bg-inset border border-accent/35 rounded text-ink focus:outline-none"
                  autoFocus
                />
                <button
                  type="submit"
                  disabled={savingName}
                  className="px-3 py-1 text-xs bg-accent/15 hover:bg-accent/15 text-ink rounded font-medium"
                >
                  Simpan
                </button>
                <button
                  type="button"
                  onClick={() => setIsEditingName(false)}
                  className="px-3 py-1 text-xs bg-control text-muted rounded"
                >
                  Batal
                </button>
              </form>
            ) : (
              <div className="flex items-center space-x-2 mt-1">
                <h1 className="text-xl font-semibold text-ink">{device.name || 'Node Tanpa Nama'}</h1>
                <button
                  onClick={() => setIsEditingName(true)}
                  className="text-muted hover:text-accent p-1"
                  title="Ganti nama node"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Right Info & Export */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="text-xs text-muted bg-inset px-3 py-2 rounded-lg border border-line">
            <div>Terakhir terlihat: <span className="text-ink font-medium">{formatTimeRelative(device.lastSeenAt)}</span></div>
            <div className="text-[10px] text-muted">{formatDateTime(device.lastSeenAt)}</div>
          </div>

          <a
            href={`/api/readings/export?deviceId=${device.deviceId}`}
            download
            className="flex items-center space-x-2 px-3.5 py-2 rounded-lg bg-control hover:bg-control text-ink text-xs font-semibold border border-line  transition"
          >
            <Download className="w-4 h-4 text-accent" />
            <span>Ekspor CSV</span>
          </a>
        </div>
      </div>

      {device.isOnline && device.oxygenPrediction && <OxygenTrendNotice prediction={device.oxygenPrediction} />}
      {device.isOnline && device.mqDeviation && <MqDeviationNotice deviation={device.mqDeviation} />}
      <div className="bg-panel border border-line rounded-lg p-5"><RescuerTelemetry reading={lastReading} /></div>

      {/* Charts Section with Time Filter */}
      <div className="bg-panel border border-line rounded-lg p-5 ">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-line gap-3">
          <div>
            <h2 className="text-base font-semibold text-ink flex items-center space-x-2">
              <Activity className="w-4 h-4 text-accent" />
              <span>Grafik Riwayat Telemetri Sensor</span>
            </h2>
            <p className="text-xs text-muted">Grafik menampilkan maksimal 100 pembacaan terakhir dalam rentang yang dipilih. N/A tidak digabung menjadi garis kontinu.</p>
          </div>

          {/* Time Range Selector */}
          <div className="flex items-center space-x-1 bg-inset p-1 rounded-lg border border-line text-xs">
            {(['1h', '6h', '24h', '7d'] as const).map((range) => (
              <button
                key={range}
                onClick={() => setTimeRange(range)}
                className={`px-3 py-1 rounded-md font-medium transition ${
                  timeRange === range
                    ? 'bg-accent/15 text-ink '
                    : 'text-muted hover:text-ink'
                }`}
              >
                {range === '1h' ? '1 Jam' : range === '6h' ? '6 Jam' : range === '24h' ? '24 Jam' : '7 Hari'}
              </button>
            ))}
          </div>
        </div>

        {/* Chart 1: Oximetry (SpO2 & Heart Rate) */}
        <div className="mt-6">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-xs font-semibold text-muted   flex items-center space-x-2">
              <Droplets className="w-3.5 h-3.5 text-accent" />
              <span>1. Saturasi Oksigen Pasien (SpO2 %) & Heart Rate (BPM)</span>
            </h3>
            <span className="text-[11px] text-muted">Garis merah: Batas Kritis (&lt;90%) | Kuning: Peringatan (94%)</span>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#343c46" />
                <XAxis dataKey="formattedTime" stroke="#a8b1bc" fontSize={11} />
                <YAxis yAxisId="spo2" domain={[70, 100]} stroke="#a0bcd5" fontSize={11} />
                <YAxis yAxisId="hr" orientation="right" domain={[40, 160]} stroke="#dc9999" fontSize={11} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#1e232a', borderColor: '#343c46', borderRadius: 8, fontSize: 12 }}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <ReferenceLine yAxisId="spo2" y={90} stroke="#dc9999" strokeDasharray="4 4" label={{ value: 'Kritis (90%)', fill: '#dc9999', fontSize: 10 }} />
                <ReferenceLine yAxisId="spo2" y={94} stroke="#d0b384" strokeDasharray="4 4" label={{ value: 'Peringatan (94%)', fill: '#d0b384', fontSize: 10 }} />
                <Line yAxisId="spo2" type="monotone" dataKey="spo2" name="SpO2 (%)" stroke="#a0bcd5" strokeWidth={2.5} dot={false} />
                <Line yAxisId="hr" type="monotone" dataKey="heartRate" name="Heart Rate (BPM)" stroke="#dc9999" strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Chart 2: Ambient oxygen and raw MQ voltage */}
        <div className="mt-8 pt-6 border-t border-line">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-xs font-semibold text-muted   flex items-center space-x-2">
              <Wind className="w-3.5 h-3.5 text-positive" />
              <span>2. O2 Udara (%) & MQ Sensor (V)</span>
            </h3>
            <span className="text-[11px] text-muted">MQ: tegangan mentah, belum dikalibrasi ke konsentrasi gas</span>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#343c46" />
                <XAxis dataKey="formattedTime" stroke="#a8b1bc" fontSize={11} />
                <YAxis yAxisId="o2" domain={[15, 25]} stroke="#9abdac" fontSize={11} />
                <YAxis yAxisId="mq" orientation="right" stroke="#d0b384" fontSize={11} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#1e232a', borderColor: '#343c46', borderRadius: 8, fontSize: 12 }}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <ReferenceLine yAxisId="o2" y={19.5} stroke="#dc9999" strokeDasharray="4 4" label={{ value: 'O2 Kritis (19.5%)', fill: '#dc9999', fontSize: 10 }} />

                <Line yAxisId="o2" type="monotone" dataKey="o2Env" name="O2 Lingkungan (%)" stroke="#9abdac" strokeWidth={2.5} dot={false} />
                <Line yAxisId="mq" type="monotone" dataKey="mqVoltage" name="MQ (V)" stroke="#d0b384" strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

      </div>

      {/* Mini GPS & Trail Map */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-1 bg-panel border border-line rounded-lg p-4  flex flex-col justify-between">
          <div>
            <h3 className="text-sm font-semibold text-ink flex items-center space-x-2 mb-2">
              <MapPin className="w-4 h-4 text-accent" />
              <span>Lokasi & Jejak Pergerakan Node</span>
            </h3>
            <p className="text-xs text-muted mb-3">
              Hanya titik dengan fix GPS valid ditampilkan pada jejak riwayat.
            </p>
            {lastReading && (
              <div className="bg-inset p-3 rounded-lg border border-line text-xs space-y-1 mb-3">
                <div className="flex justify-between">
                  <span className="text-muted">Latitude:</span>
                  <span className="font-mono text-accent font-semibold">{hasGps(lastReading) ? metric(lastReading.latitude, '', 6) : 'N/A'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted">Longitude:</span>
                  <span className="font-mono text-accent font-semibold">{hasGps(lastReading) ? metric(lastReading.longitude, '', 6) : 'N/A'}</span>
                </div>
                <div className="flex justify-between pt-1 border-t border-line">
                  <span className="text-muted">Waktu GPS:</span>
                  <span className="text-ink">{formatDateTime(lastReading.recordedAt)}</span>
                </div>
              </div>
            )}
          </div>

          {!hasGps(lastReading) && <p className="text-xs text-warning mb-2">GPS saat ini tidak valid. Peta hanya menunjukkan riwayat fix yang valid jika ada.</p>}
          <div className="h-56 rounded-lg overflow-hidden border border-line">
            <div ref={miniMapRef} className="w-full h-full bg-inset" />
          </div>
        </div>

        {/* Historical Readings Table */}
        <div className="lg:col-span-2 bg-panel border border-line rounded-lg overflow-hidden  flex flex-col justify-between">
          <div>
            <div className="p-4 border-b border-line flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-ink flex items-center space-x-2">
                  <Clock className="w-4 h-4 text-accent" />
                  <span>Log Riwayat Telemetri</span>
                </h3>
                <p className="text-xs text-muted">Menampilkan {tableReadings.length} dari {totalReadings} data tersimpan</p>
              </div>

              <a
                href={`/api/readings/export?deviceId=${device.deviceId}`}
                download
                className="text-xs flex items-center space-x-1 text-accent hover:text-accent font-medium"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Unduh Lengkap</span>
              </a>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-inset text-muted   border-b border-line">
                  <tr>
                    <th className="py-2.5 px-3">Waktu</th>
                    <th className="py-2.5 px-2">SpO2</th>
                    <th className="py-2.5 px-2">HR</th>
                    <th className="py-2.5 px-2">O2</th>
                    <th className="py-2.5 px-2">MQ (V)</th>
                    <th className="py-2.5 px-2">Lokasi</th>
                    <th className="py-2.5 px-2">Paket</th>
                    <th className="py-2.5 px-2">LoRa</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-700/60 text-muted">
                  {tableLoading ? (
                    <tr>
                      <td colSpan={8} className="py-8 text-center text-muted">
                        Memuat data riwayat...
                      </td>
                    </tr>
                  ) : tableReadings.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-8 text-center text-muted">
                        Belum ada data telemetri tercatat
                      </td>
                    </tr>
                  ) : (
                    tableReadings.map((r) => (
                      <tr key={r.id} className="hover:bg-control">
                        <td className="py-2 px-3 whitespace-nowrap text-muted font-mono">
                          {formatDateTime(r.recordedAt)}
                        </td>
                        <td className="py-2 px-2 font-semibold text-ink">{metric(r.spo2, '%')}</td>
                        <td className="py-2 px-2 text-danger">{metric(r.heartRate, ' bpm', 0)}</td>
                        <td className="py-2 px-2 text-positive">{metric(r.o2Env, '%', 2)}</td>
                        <td className="py-2 px-2 text-warning">{metric(r.mqVoltage, '', 3)}</td>
                        <td className="py-2 px-2">{r.locationMode}</td>
                        <td className="py-2 px-2">{r.packetId ?? 'N/A'}</td>
                        <td className="py-2 px-2 text-muted font-mono text-[11px] whitespace-nowrap">
                          {metric(r.rssi, ' dBm', 0)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Pagination Toolbar */}
          <div className="p-3 bg-inset border-t border-line flex items-center justify-between text-xs text-muted">
            <span>
              Halaman {page} dari {Math.max(1, Math.ceil(totalReadings / limit))}
            </span>
            <div className="flex items-center space-x-1">
              <button
                disabled={page <= 1}
                onClick={() => fetchTableReadings(page - 1)}
                className="p-1 rounded bg-panel hover:bg-control disabled:opacity-40 transition"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                disabled={page >= Math.ceil(totalReadings / limit)}
                onClick={() => fetchTableReadings(page + 1)}
                className="p-1 rounded bg-panel hover:bg-control disabled:opacity-40 transition"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
