import React, { useState } from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from 'recharts';
import { DeviceSummary } from '../types/telemetry.ts';
import { Droplets, Wind, Thermometer, Radio } from 'lucide-react';

interface StatsViewProps {
  devices: DeviceSummary[];
  onSelectDevice: (deviceId: string) => void;
}

export const StatsView: React.FC<StatsViewProps> = ({ devices, onSelectDevice }) => {
  const [selectedNode, setSelectedNode] = useState<string>(devices[0]?.deviceId || '');

  const currentDevice = devices.find((d) => d.deviceId === selectedNode) || devices[0];

  const sampleHours = ['06:00', '08:00', '10:00', '12:00', '14:00', '16:00', '18:00', '20:00'];
  const mockTrend = sampleHours.map((time, idx) => ({
    time,
    spo2: Number((96.5 + Math.sin(idx) * 1.8).toFixed(1)),
    hr: Math.round(72 + Math.cos(idx) * 8),
    co2: Math.round(550 + Math.sin(idx) * 120),
    o2: Number((20.8 + Math.cos(idx) * 0.2).toFixed(2)),
    temp: Number((28.5 + Math.sin(idx) * 1.5).toFixed(1)),
    rssi: -75 - (idx % 3) * 4,
  }));

  return (
    <div className="space-y-6">
      {/* Top Header & Node Selector */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[#222132] p-6 rounded-3xl border border-white/[0.05]">
        <div>
          <h2 className="text-xl font-bold text-white tracking-tight">Statistik & Analisis Sensor</h2>
          <p className="text-xs text-slate-400 mt-1">
            Visualisasi tren temporal dan korelasi metrik vital dengan lingkungan
          </p>
        </div>

        <div className="flex items-center space-x-2">
          <label className="text-xs text-slate-400">Pilih Node:</label>
          <select
            value={selectedNode}
            onChange={(e) => setSelectedNode(e.target.value)}
            className="px-3 py-2 bg-[#181726] border border-white/[0.08] rounded-xl text-xs text-white focus:outline-none"
          >
            {devices.map((d) => (
              <option key={d.deviceId} value={d.deviceId}>
                {d.name || d.deviceId}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Grid of 2 Large Clean Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Chart 1: Oximetry Vital */}
        <div className="rounded-3xl bg-[#222132] p-6 border border-white/[0.05] shadow-xl">
          <div className="flex items-center space-x-2 mb-4">
            <div className="w-8 h-8 rounded-xl bg-cyan-500/10 text-cyan-400 flex items-center justify-center">
              <Droplets className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">SpO2 & Detak Jantung Pasien</h3>
              <p className="text-[11px] text-slate-400">Parameter saturasi oksigen (SpO2) dan denyut nadi</p>
            </div>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={mockTrend} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#2d2b42" />
                <XAxis dataKey="time" stroke="#64748b" fontSize={11} />
                <YAxis yAxisId="spo2" domain={[90, 100]} stroke="#38bdf8" fontSize={11} />
                <YAxis yAxisId="hr" orientation="right" domain={[50, 120]} stroke="#f43f5e" fontSize={11} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#181726', borderColor: '#334155', borderRadius: 12, fontSize: 12 }}
                />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Line yAxisId="spo2" type="monotone" dataKey="spo2" name="SpO2 (%)" stroke="#38bdf8" strokeWidth={2.5} dot={false} />
                <Line yAxisId="hr" type="monotone" dataKey="hr" name="Heart Rate (BPM)" stroke="#f43f5e" strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Chart 2: Gas Lingkungan */}
        <div className="rounded-3xl bg-[#222132] p-6 border border-white/[0.05] shadow-xl">
          <div className="flex items-center space-x-2 mb-4">
            <div className="w-8 h-8 rounded-xl bg-purple-500/10 text-purple-400 flex items-center justify-center">
              <Wind className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">Konsentrasi Gas O2 & CO2</h3>
              <p className="text-[11px] text-slate-400">O2 Lingkungan (%) dan CO2 (ppm)</p>
            </div>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={mockTrend} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#2d2b42" />
                <XAxis dataKey="time" stroke="#64748b" fontSize={11} />
                <YAxis yAxisId="o2" domain={[18, 24]} stroke="#c084fc" fontSize={11} />
                <YAxis yAxisId="co2" orientation="right" stroke="#fbbf24" fontSize={11} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#181726', borderColor: '#334155', borderRadius: 12, fontSize: 12 }}
                />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Line yAxisId="o2" type="monotone" dataKey="o2" name="O2 Lingkungan (%)" stroke="#c084fc" strokeWidth={2.5} dot={false} />
                <Line yAxisId="co2" type="monotone" dataKey="co2" name="CO2 (ppm)" stroke="#fbbf24" strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
};
