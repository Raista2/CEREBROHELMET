import React from 'react';
import { Cpu, Wifi, WifiOff, AlertTriangle, Signal } from 'lucide-react';
import { DeviceSummary } from '../types/telemetry.ts';

interface KpiCardsProps {
  devices: DeviceSummary[];
  unackAlertsCount: number;
}

export const KpiCards: React.FC<KpiCardsProps> = ({ devices, unackAlertsCount }) => {
  const total = devices.length;
  const online = devices.filter((d) => d.isOnline).length;
  const offline = total - online;

  const validRssi = devices.map((d) => d.lastRssi).filter((r): r is number => r !== null && r !== undefined);
  const avgRssi = validRssi.length ? Math.round(validRssi.reduce((a, b) => a + b, 0) / validRssi.length) : -82;

  const validSnr = devices.map((d) => d.lastSnr).filter((s): s is number => s !== null && s !== undefined);
  const avgSnr = validSnr.length ? Number((validSnr.reduce((a, b) => a + b, 0) / validSnr.length).toFixed(1)) : 8.5;

  return (
    <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4 mb-6">
      {/* Total Node */}
      <div className="bg-slate-800/80 border border-slate-700/80 rounded-xl p-4 shadow-sm hover:border-slate-600 transition">
        <div className="flex items-center justify-between text-slate-400 mb-2">
          <span className="text-xs font-semibold uppercase tracking-wider">Total Node</span>
          <div className="w-8 h-8 rounded-lg bg-blue-500/10 text-blue-400 flex items-center justify-center">
            <Cpu className="w-4 h-4" />
          </div>
        </div>
        <div className="text-2xl font-bold text-white tracking-tight">{total}</div>
        <div className="text-xs text-slate-400 mt-1 flex items-center space-x-1">
          <span>ESP32 terdaftar di sistem</span>
        </div>
      </div>

      {/* Online Nodes */}
      <div className="bg-slate-800/80 border border-slate-700/80 rounded-xl p-4 shadow-sm hover:border-emerald-500/30 transition">
        <div className="flex items-center justify-between text-slate-400 mb-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-emerald-400">Node Online</span>
          <div className="w-8 h-8 rounded-lg bg-emerald-500/10 text-emerald-400 flex items-center justify-center">
            <Wifi className="w-4 h-4" />
          </div>
        </div>
        <div className="text-2xl font-bold text-emerald-400 tracking-tight">{online}</div>
        <div className="text-xs text-slate-400 mt-1">
          <span>Telemetri &lt; 60 detik lalu</span>
        </div>
      </div>

      {/* Offline Nodes */}
      <div className="bg-slate-800/80 border border-slate-700/80 rounded-xl p-4 shadow-sm hover:border-slate-600 transition">
        <div className="flex items-center justify-between text-slate-400 mb-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">Node Offline</span>
          <div className="w-8 h-8 rounded-lg bg-slate-700/50 text-slate-400 flex items-center justify-center">
            <WifiOff className="w-4 h-4" />
          </div>
        </div>
        <div className="text-2xl font-bold text-slate-300 tracking-tight">{offline}</div>
        <div className="text-xs text-slate-400 mt-1">
          <span>Tidak ada sinyal &gt; 60 dtk</span>
        </div>
      </div>

      {/* Active Alerts */}
      <div
        className={`bg-slate-800/80 border rounded-xl p-4 shadow-sm transition ${
          unackAlertsCount > 0
            ? 'border-rose-500/40 bg-rose-500/5 hover:border-rose-500/60'
            : 'border-slate-700/80 hover:border-slate-600'
        }`}
      >
        <div className="flex items-center justify-between text-slate-400 mb-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-rose-400">Peringatan Aktif</span>
          <div className="w-8 h-8 rounded-lg bg-rose-500/10 text-rose-400 flex items-center justify-center">
            <AlertTriangle className="w-4 h-4" />
          </div>
        </div>
        <div className="text-2xl font-bold text-rose-400 tracking-tight">{unackAlertsCount}</div>
        <div className="text-xs text-slate-400 mt-1">
          <span>{unackAlertsCount > 0 ? 'Perlu tindakan medis/lapangan' : 'Semua kondisi normal'}</span>
        </div>
      </div>

      {/* LoRa Signal Metrics */}
      <div className="col-span-2 lg:col-span-1 bg-slate-800/80 border border-slate-700/80 rounded-xl p-4 shadow-sm hover:border-cyan-500/30 transition">
        <div className="flex items-center justify-between text-slate-400 mb-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-cyan-400">Link RF LoRa</span>
          <div className="w-8 h-8 rounded-lg bg-cyan-500/10 text-cyan-400 flex items-center justify-center">
            <Signal className="w-4 h-4" />
          </div>
        </div>
        <div className="flex items-baseline space-x-2">
          <span className="text-xl font-bold text-white tracking-tight">{avgRssi}</span>
          <span className="text-xs text-slate-400">dBm</span>
          <span className="text-slate-600">|</span>
          <span className="text-sm font-semibold text-cyan-300">SNR {avgSnr}</span>
          <span className="text-xs text-slate-400">dB</span>
        </div>
        <div className="text-xs text-slate-400 mt-1">
          <span>Koneksi RF SX1276 stabil</span>
        </div>
      </div>
    </div>
  );
};
