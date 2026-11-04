import React, { useState } from 'react';
import {
  Radio,
  Wifi,
  Copy,
  Check,
  Droplets,
  Heart,
  Wind,
  Flame,
  Thermometer,
  CloudRain,
  MapPin,
  ArrowUpRight,
  Zap,
  Activity,
  AlertTriangle,
  ChevronRight,
  Layers,
} from 'lucide-react';
import { DeviceSummary } from '../types/telemetry.ts';
import {
  formatTimeRelative,
  getSpo2Status,
  getCo2Status,
  getO2Status,
  getTempStatus,
} from '../utils/formatters.ts';

interface LandoHomeProps {
  devices: DeviceSummary[];
  onSelectDevice: (deviceId: string) => void;
  onTriggerSimulate: (scenario?: string) => Promise<void>;
  isSimulating: boolean;
  onOpenMap: () => void;
}

export const LandoHome: React.FC<LandoHomeProps> = ({
  devices,
  onSelectDevice,
  onTriggerSimulate,
  isSimulating,
  onOpenMap,
}) => {
  const [filter, setFilter] = useState<'all' | 'online' | 'offline' | 'alert'>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleCopy = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    navigator.clipboard.writeText(id);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const onlineCount = devices.filter((d) => d.isOnline).length;
  const offlineCount = devices.length - onlineCount;
  const alertCount = devices.filter((d) => d.healthStatus !== 'normal' || !d.isOnline).length;

  const filteredDevices = devices.filter((d) => {
    if (filter === 'online') return d.isOnline;
    if (filter === 'offline') return !d.isOnline;
    if (filter === 'alert') return d.healthStatus !== 'normal' || !d.isOnline;
    return true;
  });

  return (
    <div className="space-y-10">
      {/* HERO SECTION - Lando Norris High-Speed Telemetry Header */}
      <section className="relative rounded-3xl bg-gradient-to-r from-[#121319] via-[#161722] to-[#121319] p-8 sm:p-10 border border-white/[0.08] shadow-2xl overflow-hidden">
        {/* Fluro Neon Ambient Glow Accent */}
        <div className="absolute top-0 right-0 w-96 h-96 bg-[#e2ff00]/5 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute bottom-0 left-1/3 w-64 h-64 bg-cyan-500/5 rounded-full blur-3xl pointer-events-none" />

        {/* Diagonal Racing Stripe Decorative */}
        <div className="absolute top-0 right-12 w-32 h-full opacity-5 pointer-events-none flex space-x-2 skew-x-[-20deg]">
          <div className="w-8 h-full bg-[#e2ff00]" />
          <div className="w-4 h-full bg-[#e2ff00]" />
          <div className="w-2 h-full bg-[#e2ff00]" />
        </div>

        <div className="relative z-10 max-w-4xl">
          {/* Telemetry Tag */}
          <div className="flex items-center space-x-2 text-[11px] font-mono font-bold tracking-widest text-[#e2ff00] uppercase mb-3">
            <span className="w-2 h-2 rounded-full bg-[#e2ff00] animate-ping" />
            <span>OFFICIAL TELEMETRY HUB // MULTI-NODE ESP32 SYSTEM</span>
          </div>

          <h1
            className="text-4xl sm:text-6xl font-black italic tracking-tight text-white uppercase leading-[0.95]"
            style={{ fontFamily: "'Barlow Condensed', sans-serif" }}
          >
            LIVE TELEMETRY COCKPIT
          </h1>

          <p className="text-sm sm:text-base text-[#8b8f9e] mt-4 max-w-2xl leading-relaxed">
            Sistem pemantauan berkecepatan tinggi berbasis LoRa SX1276 untuk parameter vital SpO2, Heart Rate, O2, CO2, Suhu, Kelembapan, dan GPS dari 5 titik node secara real-time.
          </p>

          {/* Quick HUD Metrics Bar */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mt-8 pt-6 border-t border-white/[0.08]">
            <div>
              <div className="text-[10px] font-mono text-[#8b8f9e] uppercase tracking-wider">TOTAL NODES</div>
              <div
                className="text-3xl font-black text-white italic tracking-tight mt-0.5"
                style={{ fontFamily: "'Barlow Condensed', sans-serif" }}
              >
                05 <span className="text-xs font-normal text-[#8b8f9e] not-italic">UNIT</span>
              </div>
            </div>

            <div>
              <div className="text-[10px] font-mono text-[#8b8f9e] uppercase tracking-wider">ONLINE STATUS</div>
              <div
                className="text-3xl font-black text-[#e2ff00] italic tracking-tight mt-0.5"
                style={{ fontFamily: "'Barlow Condensed', sans-serif" }}
              >
                0{onlineCount} <span className="text-xs font-normal text-[#e2ff00]/70 not-italic">LIVE FEED</span>
              </div>
            </div>

            <div>
              <div className="text-[10px] font-mono text-[#8b8f9e] uppercase tracking-wider">RF FREQUENCY</div>
              <div
                className="text-3xl font-black text-white italic tracking-tight mt-0.5"
                style={{ fontFamily: "'Barlow Condensed', sans-serif" }}
              >
                915 <span className="text-xs font-normal text-[#8b8f9e] not-italic">MHz</span>
              </div>
            </div>

            <div>
              <div className="text-[10px] font-mono text-[#8b8f9e] uppercase tracking-wider">GATEWAY UPTIME</div>
              <div
                className="text-3xl font-black text-cyan-400 italic tracking-tight mt-0.5"
                style={{ fontFamily: "'Barlow Condensed', sans-serif" }}
              >
                100% <span className="text-xs font-normal text-cyan-400/70 not-italic">OPERASIONAL</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* QUICK SCENARIO SIMULATOR STRIP - Interactive Buttons */}
      <section className="bg-[#121319] p-5 rounded-2xl border border-white/[0.06] flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center space-x-3">
          <div className="w-9 h-9 rounded-xl bg-[#e2ff00]/10 border border-[#e2ff00]/30 flex items-center justify-center text-[#e2ff00] shrink-0">
            <Zap className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-white">
              KONTROL SIMULATOR CEPAT (UJI COBA REAL-TIME)
            </h3>
            <p className="text-[11px] text-[#8b8f9e]">
              Klik tombol di samping untuk menguji alur telemetri dan memicu respon alert secara instan
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => onTriggerSimulate('normal')}
            disabled={isSimulating}
            className="px-3.5 py-2 rounded-xl text-xs font-bold uppercase tracking-wider bg-white/10 hover:bg-white/20 text-white transition disabled:opacity-50"
          >
            Kirim Normal
          </button>
          <button
            onClick={() => onTriggerSimulate('spo2_drop')}
            disabled={isSimulating}
            className="px-3.5 py-2 rounded-xl text-xs font-bold uppercase tracking-wider bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 border border-rose-500/40 transition disabled:opacity-50"
          >
            Picu SpO2 Drop (&lt;90%)
          </button>
          <button
            onClick={() => onTriggerSimulate('co2_spike')}
            disabled={isSimulating}
            className="px-3.5 py-2 rounded-xl text-xs font-bold uppercase tracking-wider bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 transition disabled:opacity-50"
          >
            Picu CO2 Spike (&gt;5000)
          </button>
        </div>
      </section>

      {/* NODE TELEMETRY COCKPIT SECTION */}
      <section className="space-y-6">
        {/* Section Header with Segmented Filter */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center space-x-2">
              <span className="w-2.5 h-2.5 bg-[#e2ff00] rotate-45" />
              <h2
                className="text-2xl sm:text-3xl font-black italic tracking-tight text-white uppercase"
                style={{ fontFamily: "'Barlow Condensed', sans-serif" }}
              >
                STATUS SELURUH NODE ESP32 & TELEMETRI SENSOR
              </h2>
            </div>
            <p className="text-xs text-[#8b8f9e] mt-1">
              Data telemetri langsung dari tiap perangkat di lapangan • Klik kartu untuk melihat rincian riwayat grafik
            </p>
          </div>

          {/* Filter Pills */}
          <div className="flex items-center space-x-1.5 bg-[#14151b] p-1.5 rounded-xl border border-white/[0.08] text-xs font-mono">
            <button
              onClick={() => setFilter('all')}
              className={`px-3 py-1.5 rounded-lg font-bold transition ${
                filter === 'all'
                  ? 'bg-[#e2ff00] text-black shadow-sm'
                  : 'text-[#8b8f9e] hover:text-white'
              }`}
            >
              SEMUA ({devices.length})
            </button>
            <button
              onClick={() => setFilter('online')}
              className={`px-3 py-1.5 rounded-lg font-bold transition ${
                filter === 'online'
                  ? 'bg-emerald-500 text-white shadow-sm'
                  : 'text-[#8b8f9e] hover:text-white'
              }`}
            >
              ONLINE ({onlineCount})
            </button>
            <button
              onClick={() => setFilter('offline')}
              className={`px-3 py-1.5 rounded-lg font-bold transition ${
                filter === 'offline'
                  ? 'bg-slate-700 text-white shadow-sm'
                  : 'text-[#8b8f9e] hover:text-white'
              }`}
            >
              OFFLINE ({offlineCount})
            </button>
            <button
              onClick={() => setFilter('alert')}
              className={`px-3 py-1.5 rounded-lg font-bold transition ${
                filter === 'alert'
                  ? 'bg-rose-500 text-white shadow-sm'
                  : 'text-[#8b8f9e] hover:text-white'
              }`}
            >
              PERINGATAN ({alertCount})
            </button>
          </div>
        </div>

        {/* GRID OF TELEMETRY COCKPIT CARDS */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredDevices.map((device, idx) => {
            const reading = device.lastReading;
            const spo2Info = reading ? getSpo2Status(reading.spo2) : null;
            const co2Info = reading ? getCo2Status(reading.co2) : null;
            const isOnline = device.isOnline;

            // Formatted Node Number: 01, 02, etc.
            const nodeNumber = String(idx + 1).padStart(2, '0');

            return (
              <div
                key={device.deviceId}
                onClick={() => onSelectDevice(device.deviceId)}
                className="group relative rounded-3xl bg-[#13141c] hover:bg-[#161724] border border-white/[0.08] hover:border-[#e2ff00]/50 p-6 shadow-xl transition-all duration-300 hover:-translate-y-1 cursor-pointer flex flex-col justify-between overflow-hidden"
              >
                {/* Subtle top edge neon highlight line on hover */}
                <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-transparent via-[#e2ff00] to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />

                <div>
                  {/* Card Header: Node Number & MAC ID & Status */}
                  <div className="flex items-start justify-between mb-4">
                    <div className="flex items-center space-x-3">
                      {/* Big Racing Driver Number like Lando's #4 */}
                      <span
                        className="text-4xl font-black italic text-[#e2ff00] group-hover:scale-105 transition-transform"
                        style={{ fontFamily: "'Barlow Condensed', sans-serif" }}
                      >
                        {nodeNumber}
                      </span>

                      <div>
                        <div className="flex items-center space-x-1.5">
                          <span className="font-mono text-xs font-bold text-white bg-white/10 px-2 py-0.5 rounded">
                            {device.deviceId}
                          </span>
                          <button
                            onClick={(e) => handleCopy(device.deviceId, e)}
                            className="p-1 rounded text-[#8b8f9e] hover:text-white transition"
                            title="Salin ID"
                          >
                            {copiedId === device.deviceId ? (
                              <Check className="w-3.5 h-3.5 text-[#e2ff00]" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                        <h3 className="text-sm font-bold text-white mt-1 group-hover:text-[#e2ff00] transition-colors">
                          {device.name || 'Node Telemetri'}
                        </h3>
                      </div>
                    </div>

                    {/* Status Badge */}
                    <span
                      className={`text-[10px] font-mono font-bold tracking-wider px-2.5 py-1 rounded-full border uppercase ${
                        isOnline
                          ? device.healthStatus === 'critical'
                            ? 'bg-rose-500/20 text-rose-300 border-rose-500/40 animate-pulse'
                            : 'bg-[#e2ff00]/15 text-[#e2ff00] border-[#e2ff00]/30 shadow-[0_0_10px_rgba(226,255,0,0.15)]'
                          : 'bg-slate-800 text-slate-400 border-slate-700'
                      }`}
                    >
                      {isOnline ? (device.healthStatus === 'critical' ? 'KRITIS' : 'LIVE FEED') : 'OFFLINE'}
                    </span>
                  </div>

                  {/* SENSOR TELEMETRY METERS GRID */}
                  {reading ? (
                    <div className="grid grid-cols-2 gap-3 my-4">
                      {/* Metric 1: SpO2 */}
                      <div className="bg-[#191a24] p-3 rounded-2xl border border-white/[0.04]">
                        <div className="flex items-center justify-between text-[11px] text-[#8b8f9e] mb-1">
                          <span className="flex items-center space-x-1">
                            <Droplets className="w-3.5 h-3.5 text-cyan-400" />
                            <span>SpO2 Pasien</span>
                          </span>
                          <span className={`text-[10px] font-bold ${spo2Info?.color}`}>
                            {spo2Info?.label}
                          </span>
                        </div>
                        <div className="flex items-baseline space-x-1">
                          <span className="text-2xl font-black font-mono text-white tracking-tight">
                            {reading.spo2}
                          </span>
                          <span className="text-xs text-[#8b8f9e]">%</span>
                        </div>
                      </div>

                      {/* Metric 2: Heart Rate */}
                      <div className="bg-[#191a24] p-3 rounded-2xl border border-white/[0.04]">
                        <div className="flex items-center justify-between text-[11px] text-[#8b8f9e] mb-1">
                          <span className="flex items-center space-x-1">
                            <Heart className="w-3.5 h-3.5 text-rose-400" />
                            <span>Heart Rate</span>
                          </span>
                          <span className="text-[10px] text-slate-400">Normal</span>
                        </div>
                        <div className="flex items-baseline space-x-1">
                          <span className="text-2xl font-black font-mono text-rose-400 tracking-tight">
                            {reading.heartRate}
                          </span>
                          <span className="text-xs text-[#8b8f9e]">BPM</span>
                        </div>
                      </div>

                      {/* Metric 3: O2 Lingkungan */}
                      <div className="bg-[#191a24] p-3 rounded-2xl border border-white/[0.04]">
                        <div className="flex items-center justify-between text-[11px] text-[#8b8f9e] mb-1">
                          <span className="flex items-center space-x-1">
                            <Wind className="w-3.5 h-3.5 text-purple-400" />
                            <span>O2 Udara</span>
                          </span>
                          <span className="text-[10px] text-slate-400">&gt;19.5%</span>
                        </div>
                        <div className="flex items-baseline space-x-1">
                          <span className="text-2xl font-black font-mono text-white tracking-tight">
                            {reading.o2Env}
                          </span>
                          <span className="text-xs text-[#8b8f9e]">%</span>
                        </div>
                      </div>

                      {/* Metric 4: CO2 Lingkungan */}
                      <div className="bg-[#191a24] p-3 rounded-2xl border border-white/[0.04]">
                        <div className="flex items-center justify-between text-[11px] text-[#8b8f9e] mb-1">
                          <span className="flex items-center space-x-1">
                            <Flame className="w-3.5 h-3.5 text-amber-400" />
                            <span>CO2 Udara</span>
                          </span>
                          <span className={`text-[10px] font-bold ${co2Info?.color}`}>
                            {co2Info?.label}
                          </span>
                        </div>
                        <div className="flex items-baseline space-x-1">
                          <span className="text-2xl font-black font-mono text-white tracking-tight">
                            {reading.co2}
                          </span>
                          <span className="text-xs text-[#8b8f9e]">ppm</span>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="py-8 text-center text-xs text-[#8b8f9e]">
                      Belum ada paket telemetri masuk dari node ini
                    </div>
                  )}

                  {/* Sub-strip: Suhu, Kelembapan, Sinyal LoRa */}
                  {reading && (
                    <div className="bg-black/30 p-2.5 rounded-xl text-[11px] font-mono flex items-center justify-between text-[#8b8f9e] mb-4">
                      <div className="flex items-center space-x-1">
                        <Thermometer className="w-3.5 h-3.5 text-amber-400" />
                        <span className="text-white">{reading.temperature}°C</span>
                        <span className="text-slate-500">/</span>
                        <span className="text-cyan-300">{reading.humidity}% RH</span>
                      </div>

                      <div className="flex items-center space-x-1">
                        <Radio className="w-3.5 h-3.5 text-[#e2ff00]" />
                        <span className="text-white">{reading.rssi} dBm</span>
                      </div>
                    </div>
                  )}
                </div>

                {/* Card Footer: GPS Location & Action Button */}
                <div className="pt-3 border-t border-white/[0.06] flex items-center justify-between text-xs">
                  <div className="text-[11px] text-[#8b8f9e]">
                    <span>Terakhir: </span>
                    <span className="text-white font-mono">{formatTimeRelative(device.lastSeenAt)}</span>
                  </div>

                  <div className="flex items-center space-x-1 text-xs font-bold text-[#e2ff00] group-hover:translate-x-1 transition-transform">
                    <span>DETAIL GRAFIK</span>
                    <ChevronRight className="w-4 h-4" />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* QUICK MAP & SECTOR OVERVIEW BANNER */}
      <section className="bg-gradient-to-r from-[#14151f] to-[#121319] p-6 rounded-3xl border border-white/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center space-x-4">
          <div className="w-12 h-12 rounded-2xl bg-[#e2ff00]/10 border border-[#e2ff00]/30 flex items-center justify-center text-[#e2ff00] shrink-0">
            <MapPin className="w-6 h-6" />
          </div>
          <div>
            <h3
              className="text-lg font-black italic uppercase text-white tracking-tight"
              style={{ fontFamily: "'Barlow Condensed', sans-serif" }}
            >
              SEBARAN GEOSPASIAL GPS & JEJAK PERGERAKAN NODE
            </h3>
            <p className="text-xs text-[#8b8f9e]">
              Semua node terhubung dengan modul GPS NEO-6M untuk pemantauan koordinat personel dan zona industri.
            </p>
          </div>
        </div>

        <button
          onClick={onOpenMap}
          className="flex items-center space-x-2 px-5 py-3 rounded-xl bg-white/10 hover:bg-[#e2ff00] hover:text-black text-white text-xs font-black uppercase tracking-wider transition-all duration-200 shrink-0"
        >
          <span>BUKA PETA SEBARAN LENGKAP</span>
          <ArrowUpRight className="w-4 h-4" />
        </button>
      </section>
    </div>
  );
};
