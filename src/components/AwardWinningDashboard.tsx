import React, { useState } from 'react';
import {
  Radio,
  Wifi,
  ChevronDown,
  ArrowUpRight,
  Droplets,
  Wind,
  Thermometer,
  CloudRain,
  Flame,
  Activity,
  Heart,
  ChevronRight,
  ChevronLeft,
} from 'lucide-react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  Tooltip,
} from 'recharts';
import { DeviceSummary } from '../types/telemetry.ts';
import { formatTimeRelative, getSpo2Status, getCo2Status } from '../utils/formatters.ts';

interface AwardWinningDashboardProps {
  devices: DeviceSummary[];
  onSelectDevice: (deviceId: string) => void;
  onOpenMap: () => void;
  onOpenAlerts: () => void;
}

export const AwardWinningDashboard: React.FC<AwardWinningDashboardProps> = ({
  devices,
  onSelectDevice,
  onOpenMap,
  onOpenAlerts,
}) => {
  const [reportTimeframe, setReportTimeframe] = useState<'24h' | '6h' | '1h'>('24h');
  const [cardIndex, setCardIndex] = useState(0);

  // Pick first 2 cards to display based on carousel offset
  const displayedCards = devices.slice(cardIndex, cardIndex + 2);
  if (displayedCards.length < 2 && devices.length >= 2) {
    displayedCards.push(devices[0]);
  }

  // Calculate health distribution for the 85% donut chart
  const total = devices.length || 1;
  const normalCount = devices.filter((d) => d.isOnline && d.healthStatus === 'normal').length;
  const warningCount = devices.filter((d) => d.isOnline && d.healthStatus === 'warning').length;
  const criticalCount = devices.filter((d) => !d.isOnline || d.healthStatus === 'critical').length;

  const normalPct = Math.round((normalCount / total) * 100);
  const warningPct = Math.round((warningCount / total) * 100);
  const criticalPct = Math.max(0, 100 - normalPct - warningPct);

  // Generate minimalist sparkline data for the "Reports" card
  const primaryDevice = devices[0]?.lastReading;
  const sampleTrends = [
    { name: '08:00', value: 96 },
    { name: '10:00', value: 97.5 },
    { name: '12:00', value: 98.2 },
    { name: '14:00', value: 95.8 },
    { name: '16:00', value: 98.0 },
    { name: '18:00', value: 98.4 },
    { name: '20:00', value: 97.9 },
  ];

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
      {/* LEFT & CENTER COLUMN (Span 8 out of 12) */}
      <div className="xl:col-span-8 space-y-6">
        {/* HERO BANNER - Matching reference 'Transfer money to Your Bank' with 3D character */}
        <div className="relative rounded-3xl bg-[#222132] p-7 border border-white/[0.05] shadow-xl overflow-hidden flex flex-col sm:flex-row items-center justify-between min-h-[170px]">
          {/* Subtle background gradient glow */}
          <div className="absolute -top-16 -left-16 w-48 h-48 bg-purple-600/10 rounded-full blur-3xl pointer-events-none" />
          <div className="absolute -bottom-16 right-32 w-48 h-48 bg-indigo-600/10 rounded-full blur-3xl pointer-events-none" />

          {/* Left Text & Status */}
          <div className="relative z-10 max-w-md">
            <h2 className="text-xl sm:text-2xl font-bold text-white tracking-tight leading-snug">
              Stasiun Gateway LoRa SX1276 Aktif
            </h2>
            <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
              Menerima telemetri kontinu dari {devices.length} titik node via frekuensi 915 MHz. Semua paket terotentikasi dan tersimpan di database.
            </p>

            {/* Quick Status Chips */}
            <div className="flex flex-wrap items-center gap-2 mt-4">
              <div className="flex items-center space-x-1.5 px-3 py-1.5 rounded-xl bg-white/[0.04] border border-white/[0.06] text-slate-300 text-xs">
                <Radio className="w-3.5 h-3.5 text-cyan-400" />
                <span>5 Node Siaga</span>
              </div>

              <button
                onClick={onOpenMap}
                className="flex items-center space-x-1.5 px-3 py-1.5 rounded-xl bg-purple-600/20 hover:bg-purple-600/30 border border-purple-500/30 text-purple-300 text-xs font-medium transition"
              >
                <span>Lihat Sebaran Peta</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Right: Friendly 3D-styled Tech Avatar illustration */}
          <div className="relative z-10 mt-6 sm:mt-0 w-36 h-32 flex items-center justify-center shrink-0">
            <svg viewBox="0 0 140 120" className="w-full h-full drop-shadow-xl">
              {/* Soft clay backdrop circle */}
              <circle cx="70" cy="65" r="46" fill="#2d2c42" />

              {/* Character Torso */}
              <path
                d="M45 105 C45 80 95 80 95 105 Z"
                fill="#f43f5e"
              />
              {/* Suspenders / shirt collar */}
              <rect x="58" y="85" width="4" height="20" rx="2" fill="#fbbf24" />
              <rect x="78" y="85" width="4" height="20" rx="2" fill="#38bdf8" />

              {/* Head / Clay Face */}
              <ellipse cx="70" cy="56" rx="19" ry="21" fill="#fbb686" />

              {/* Big friendly moustache & glasses like reference illustration */}
              <ellipse cx="64" cy="52" rx="4" ry="4" fill="#1e1d2d" />
              <ellipse cx="76" cy="52" rx="4" ry="4" fill="#1e1d2d" />
              <path
                d="M58 64 Q70 69 82 64 Q70 61 58 64 Z"
                fill="#1e1d2d"
              />

              {/* Hair */}
              <path
                d="M51 52 C51 36 89 36 89 52 C89 42 70 40 51 52 Z"
                fill="#1e1d2d"
              />

              {/* Small Laptop / Telemetry tablet held */}
              <rect
                x="85"
                y="68"
                width="34"
                height="22"
                rx="4"
                fill="#e2e8f0"
                transform="rotate(-15 85 68)"
              />
              <circle cx="98" cy="74" r="2.5" fill="#f43f5e" />
            </svg>
          </div>
        </div>

        {/* TWO-COLUMN SPLIT: "Top activities" & "Cards" */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* LEFT: "Top activities" - Matching reference circular progress items */}
          <div className="rounded-3xl bg-[#222132] p-6 border border-white/[0.05] shadow-xl flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-5">
                <h3 className="text-sm font-bold text-white tracking-tight">Top Aktivitas Sensor</h3>
                <span className="text-[11px] text-slate-400">Parameter Vital</span>
              </div>

              {/* Metric 1: SpO2 */}
              <div className="flex items-center justify-between py-3 border-b border-white/[0.04]">
                <div>
                  <div className="text-xs font-bold text-white flex items-center space-x-1.5">
                    <Droplets className="w-3.5 h-3.5 text-cyan-400" />
                    <span>SpO2 Pasien (MAX30102)</span>
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5">
                    Tercatat 98.2% • Saturasi Optimal
                  </div>
                </div>

                {/* Circular indicator: Cyan */}
                <div className="relative w-10 h-10 flex items-center justify-center">
                  <svg className="w-10 h-10 -rotate-90">
                    <circle cx="20" cy="20" r="16" stroke="#2e2d42" strokeWidth="3" fill="none" />
                    <circle
                      cx="20"
                      cy="20"
                      r="16"
                      stroke="#38bdf8"
                      strokeWidth="3"
                      strokeDasharray="100"
                      strokeDashoffset="12"
                      strokeLinecap="round"
                      fill="none"
                    />
                  </svg>
                  <span className="absolute text-[10px] font-bold text-cyan-300">98%</span>
                </div>
              </div>

              {/* Metric 2: O2 Lingkungan */}
              <div className="flex items-center justify-between py-3 border-b border-white/[0.04]">
                <div>
                  <div className="text-xs font-bold text-white flex items-center space-x-1.5">
                    <Wind className="w-3.5 h-3.5 text-purple-400" />
                    <span>O2 Lingkungan (Vol %)</span>
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5">
                    Tercatat 20.9% • Kadar Udara Normal
                  </div>
                </div>

                {/* Circular indicator: Purple */}
                <div className="relative w-10 h-10 flex items-center justify-center">
                  <svg className="w-10 h-10 -rotate-90">
                    <circle cx="20" cy="20" r="16" stroke="#2e2d42" strokeWidth="3" fill="none" />
                    <circle
                      cx="20"
                      cy="20"
                      r="16"
                      stroke="#c084fc"
                      strokeWidth="3"
                      strokeDasharray="100"
                      strokeDashoffset="28"
                      strokeLinecap="round"
                      fill="none"
                    />
                  </svg>
                  <span className="absolute text-[10px] font-bold text-purple-300">21%</span>
                </div>
              </div>

              {/* Metric 3: Suhu & RH */}
              <div className="flex items-center justify-between py-3 border-b border-white/[0.04]">
                <div>
                  <div className="text-xs font-bold text-white flex items-center space-x-1.5">
                    <Thermometer className="w-3.5 h-3.5 text-amber-400" />
                    <span>Suhu & Kelembapan</span>
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5">
                    29.5°C • 65% RH Tropis
                  </div>
                </div>

                {/* Circular indicator: Amber */}
                <div className="relative w-10 h-10 flex items-center justify-center">
                  <svg className="w-10 h-10 -rotate-90">
                    <circle cx="20" cy="20" r="16" stroke="#2e2d42" strokeWidth="3" fill="none" />
                    <circle
                      cx="20"
                      cy="20"
                      r="16"
                      stroke="#fbbf24"
                      strokeWidth="3"
                      strokeDasharray="100"
                      strokeDashoffset="45"
                      strokeLinecap="round"
                      fill="none"
                    />
                  </svg>
                  <span className="absolute text-[10px] font-bold text-amber-300">30°</span>
                </div>
              </div>

              {/* Metric 4: CO2 Lingkungan */}
              <div className="flex items-center justify-between py-3">
                <div>
                  <div className="text-xs font-bold text-white flex items-center space-x-1.5">
                    <Flame className="w-3.5 h-3.5 text-emerald-400" />
                    <span>CO2 Udara (MH-Z19B)</span>
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5">
                    650 ppm • Di Bawah Ambang 1000
                  </div>
                </div>

                {/* Circular indicator: Emerald */}
                <div className="relative w-10 h-10 flex items-center justify-center">
                  <svg className="w-10 h-10 -rotate-90">
                    <circle cx="20" cy="20" r="16" stroke="#2e2d42" strokeWidth="3" fill="none" />
                    <circle
                      cx="20"
                      cy="20"
                      r="16"
                      stroke="#34d399"
                      strokeWidth="3"
                      strokeDasharray="100"
                      strokeDashoffset="65"
                      strokeLinecap="round"
                      fill="none"
                    />
                  </svg>
                  <span className="absolute text-[10px] font-bold text-emerald-300">10%</span>
                </div>
              </div>
            </div>
          </div>

          {/* RIGHT: VIBRANT PHYSICAL ESP32 CARDS - Matching reference Pink & Cyan Credit Cards */}
          <div className="space-y-4">
            {/* Card 1: Coral / Pink pastel card with geometric circle pattern */}
            {displayedCards[0] && (
              <div
                onClick={() => onSelectDevice(displayedCards[0].deviceId)}
                className="relative rounded-3xl p-5 text-white shadow-xl cursor-pointer transition-transform hover:-translate-y-1 overflow-hidden"
                style={{
                  background: 'linear-gradient(135deg, #ff8ba7 0%, #ff6b8b 100%)',
                }}
              >
                {/* Modern geometric overlay shapes (matching credit card art) */}
                <div className="absolute right-0 top-0 w-36 h-36 rounded-full bg-white/20 translate-x-12 -translate-y-12 pointer-events-none" />
                <div className="absolute right-12 bottom-0 w-28 h-28 rounded-full bg-white/30 translate-y-8 pointer-events-none" />
                <div className="absolute right-4 bottom-4 w-12 h-12 rounded-full bg-black/15 pointer-events-none" />
                <div className="absolute right-10 bottom-4 w-12 h-12 rounded-full bg-black/10 pointer-events-none" />

                <div className="relative z-10 flex items-center justify-between mb-6">
                  {/* ESP32 Tech Logo Symbol */}
                  <div className="flex items-center space-x-1.5">
                    <div className="w-4 h-4 rounded-sm bg-white/90" />
                    <div className="w-2 h-4 rounded-full bg-white/60" />
                  </div>

                  {/* LoRa Contactless Wave Symbol */}
                  <div className="flex items-center space-x-1 opacity-90">
                    <Wifi className="w-4 h-4 text-white" />
                  </div>
                </div>

                {/* Masked ESP32 ID like card number `**** 5678` */}
                <div className="relative z-10 font-mono tracking-widest text-lg font-bold text-white mb-4 drop-shadow-sm">
                  •••• {displayedCards[0].deviceId.slice(-4)}
                </div>

                <div className="relative z-10 flex items-end justify-between">
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-wider text-white/80">
                      {displayedCards[0].name || 'Node Medis Alfa'}
                    </div>
                    <div className="text-[11px] font-medium text-white/95 mt-0.5">
                      SpO2: {displayedCards[0].lastReading?.spo2 || 98.2}% • HR: {displayedCards[0].lastReading?.heartRate || 74} bpm
                    </div>
                  </div>

                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white/30 text-white backdrop-blur-sm">
                    {displayedCards[0].isOnline ? 'Online' : 'Offline'}
                  </span>
                </div>
              </div>
            )}

            {/* Card 2: Cyan / Blue pastel card with geometric circle pattern */}
            {displayedCards[1] && (
              <div
                onClick={() => onSelectDevice(displayedCards[1].deviceId)}
                className="relative rounded-3xl p-5 text-white shadow-xl cursor-pointer transition-transform hover:-translate-y-1 overflow-hidden"
                style={{
                  background: 'linear-gradient(135deg, #48cae4 0%, #0096c7 100%)',
                }}
              >
                {/* Modern geometric overlay shapes (matching card 2 art) */}
                <div className="absolute right-0 top-0 w-36 h-36 rounded-full bg-white/20 translate-x-12 -translate-y-12 pointer-events-none" />
                <div className="absolute right-12 bottom-0 w-28 h-28 rounded-full bg-white/30 translate-y-8 pointer-events-none" />
                <div className="absolute right-4 bottom-4 w-12 h-12 rounded-full bg-black/15 pointer-events-none" />
                <div className="absolute right-10 bottom-4 w-12 h-12 rounded-full bg-black/10 pointer-events-none" />

                <div className="relative z-10 flex items-center justify-between mb-6">
                  {/* ESP32 Tech Logo Symbol */}
                  <div className="flex items-center space-x-1.5">
                    <div className="w-4 h-4 rounded-sm bg-white/90" />
                    <div className="w-2 h-4 rounded-full bg-white/60" />
                  </div>

                  {/* LoRa Contactless Wave Symbol */}
                  <div className="flex items-center space-x-1 opacity-90">
                    <Wifi className="w-4 h-4 text-white" />
                  </div>
                </div>

                {/* Masked ESP32 ID like card number `**** 5678` */}
                <div className="relative z-10 font-mono tracking-widest text-lg font-bold text-white mb-4 drop-shadow-sm">
                  •••• {displayedCards[1].deviceId.slice(-4)}
                </div>

                <div className="relative z-10 flex items-end justify-between">
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-wider text-white/80">
                      {displayedCards[1].name || 'Node Hazmat Bravo'}
                    </div>
                    <div className="text-[11px] font-medium text-white/95 mt-0.5">
                      CO2: {displayedCards[1].lastReading?.co2 || 650} ppm • O2: {displayedCards[1].lastReading?.o2Env || 20.9}%
                    </div>
                  </div>

                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white/30 text-white backdrop-blur-sm">
                    {displayedCards[1].isOnline ? 'Online' : 'Offline'}
                  </span>
                </div>
              </div>
            )}

            {/* Carousel navigation dots matching reference image */}
            <div className="flex items-center justify-center space-x-2 pt-1">
              {devices.slice(0, 4).map((_, i) => (
                <button
                  key={i}
                  onClick={() => setCardIndex(i)}
                  className={`h-1.5 rounded-full transition-all duration-200 ${
                    cardIndex === i ? 'w-5 bg-white' : 'w-1.5 bg-slate-600'
                  }`}
                />
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* RIGHT COLUMN (Span 4 out of 12) - Matching reference 'Reports' & '85% Donut' */}
      <div className="xl:col-span-4 space-y-6">
        {/* TOP CARD: "Reports" / Laporan Tren Sensor with smooth white line */}
        <div className="rounded-3xl bg-[#222132] p-6 border border-white/[0.05] shadow-xl flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-bold text-white tracking-tight">Laporan Tren</h3>
              <div className="flex items-center space-x-1 text-xs text-slate-400 bg-white/[0.04] px-2.5 py-1 rounded-xl border border-white/[0.05] cursor-pointer">
                <span>{reportTimeframe === '24h' ? 'Hari' : reportTimeframe === '6h' ? '6 Jam' : '1 Jam'}</span>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
              </div>
            </div>

            {/* Floating Expense-style metric badge matching reference */}
            <div className="mb-4">
              <div className="text-[10px] text-slate-400">Rata-rata SpO2</div>
              <div className="text-xl font-bold text-white tracking-tight">
                98.2% <span className="text-xs font-normal text-emerald-400">Stabil</span>
              </div>
            </div>

            {/* Smooth Minimalist Line Chart with white bezier curve */}
            <div className="h-40 w-full relative">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={sampleTrends} margin={{ top: 10, right: 10, left: 10, bottom: 0 }}>
                  <XAxis
                    dataKey="name"
                    stroke="#64748b"
                    fontSize={10}
                    tickLine={false}
                    axisLine={false}
                  />
                  <Tooltip
                    content={({ active, payload }) => {
                      if (active && payload && payload.length) {
                        return (
                          <div className="bg-[#181726] border border-white/10 px-2.5 py-1.5 rounded-xl shadow-lg text-[11px] text-white">
                            <span className="text-slate-400">Nilai: </span>
                            <span className="font-bold">{payload[0].value}%</span>
                          </div>
                        );
                      }
                      return null;
                    }}
                  />
                  <Line
                    type="natural"
                    dataKey="value"
                    stroke="#ffffff"
                    strokeWidth={2.5}
                    dot={{ fill: '#38bdf8', r: 3, stroke: '#181726', strokeWidth: 2 }}
                    activeDot={{ r: 5, fill: '#ffffff' }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        {/* BOTTOM CARD: "85% Donut Chart" - Matching the large circular progress donut */}
        <div className="rounded-3xl bg-[#222132] p-6 border border-white/[0.05] shadow-xl flex flex-col justify-between">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-bold text-white tracking-tight">Kesehatan Jaringan</h3>
            <span className="text-[11px] text-slate-400">Indeks Keamanan</span>
          </div>

          {/* Large Donut Ring with 85% in Center */}
          <div className="relative w-44 h-44 mx-auto my-2 flex items-center justify-center">
            <svg className="w-full h-full -rotate-90">
              {/* Background track */}
              <circle
                cx="88"
                cy="88"
                r="64"
                stroke="#2a293d"
                strokeWidth="12"
                fill="none"
              />
              {/* Normal Segment (Cyan) */}
              <circle
                cx="88"
                cy="88"
                r="64"
                stroke="#38bdf8"
                strokeWidth="12"
                strokeDasharray="402"
                strokeDashoffset={402 - (402 * normalPct) / 100}
                strokeLinecap="round"
                fill="none"
              />
              {/* Warning Segment (Purple) */}
              <circle
                cx="88"
                cy="88"
                r="64"
                stroke="#c084fc"
                strokeWidth="12"
                strokeDasharray="402"
                strokeDashoffset={402 - (402 * (normalPct + warningPct)) / 100}
                strokeLinecap="round"
                fill="none"
                opacity={warningPct > 0 ? 0.9 : 0}
              />
              {/* Critical Segment (Amber/Orange) */}
              <circle
                cx="88"
                cy="88"
                r="64"
                stroke="#fb923c"
                strokeWidth="12"
                strokeDasharray="402"
                strokeDashoffset={402 - (402 * 100) / 100}
                strokeLinecap="round"
                fill="none"
                opacity={criticalPct > 0 ? 0.9 : 0}
              />
            </svg>

            {/* Center Percentage - Exactly matching reference '85%' */}
            <div className="absolute flex flex-col items-center">
              <span className="text-3xl font-extrabold text-white tracking-tight">
                {normalPct}%
              </span>
              <span className="text-[10px] text-slate-400 font-medium">Kondisi Optimal</span>
            </div>
          </div>

          {/* Legend Items matching reference table */}
          <div className="space-y-2 mt-4 pt-3 border-t border-white/[0.04] text-xs">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <span className="w-2.5 h-2.5 rounded-full bg-cyan-400" />
                <span className="text-slate-300">Status Normal</span>
              </div>
              <span className="font-semibold text-white font-mono">{normalCount} Node</span>
            </div>

            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <span className="w-2.5 h-2.5 rounded-full bg-purple-400" />
                <span className="text-slate-300">Peringatan</span>
              </div>
              <span className="font-semibold text-white font-mono">{warningCount} Node</span>
            </div>

            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
                <span className="text-slate-300">Kritis / Offline</span>
              </div>
              <span className="font-semibold text-white font-mono">{criticalCount} Node</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
