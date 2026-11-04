import React, { useState } from 'react';
import { Wifi, Copy, Check, ChevronRight, Activity, ArrowUpRight, Search } from 'lucide-react';
import { DeviceSummary } from '../types/telemetry.ts';

interface CardsViewProps {
  devices: DeviceSummary[];
  onSelectDevice: (deviceId: string) => void;
}

export const CardsView: React.FC<CardsViewProps> = ({ devices, onSelectDevice }) => {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  const handleCopy = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    navigator.clipboard.writeText(id);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const CARD_GRADIENTS = [
    'linear-gradient(135deg, #ff8ba7 0%, #ff6b8b 100%)', // Pink / Coral
    'linear-gradient(135deg, #48cae4 0%, #0096c7 100%)', // Cyan / Blue
    'linear-gradient(135deg, #a78bfa 0%, #7c3aed 100%)', // Violet / Purple
    'linear-gradient(135deg, #34d399 0%, #059669 100%)', // Emerald / Mint
    'linear-gradient(135deg, #fbbf24 0%, #d97706 100%)', // Amber / Sunset
  ];

  const filtered = devices.filter(
    (d) =>
      d.deviceId.toLowerCase().includes(search.toLowerCase()) ||
      (d.name && d.name.toLowerCase().includes(search.toLowerCase()))
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-white tracking-tight">Katalog Kartu Node ESP32</h2>
          <p className="text-xs text-slate-400 mt-1">
            Visualisasi fisik tiap modul telemetri LoRa yang terhubung di jaringan
          </p>
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Cari kartu node..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 py-2 text-xs bg-[#222132] border border-white/[0.06] rounded-xl text-white placeholder-slate-500 focus:outline-none"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {filtered.map((device, idx) => {
          const bg = CARD_GRADIENTS[idx % CARD_GRADIENTS.length];
          const reading = device.lastReading;

          return (
            <div
              key={device.deviceId}
              onClick={() => onSelectDevice(device.deviceId)}
              className="relative rounded-3xl p-6 text-white shadow-xl cursor-pointer transition-all duration-200 hover:-translate-y-1.5 overflow-hidden group"
              style={{ background: bg }}
            >
              {/* Modern geometric overlay shapes matching reference cards */}
              <div className="absolute right-0 top-0 w-40 h-40 rounded-full bg-white/20 translate-x-12 -translate-y-12 pointer-events-none" />
              <div className="absolute right-12 bottom-0 w-32 h-32 rounded-full bg-white/30 translate-y-10 pointer-events-none" />
              <div className="absolute right-4 bottom-4 w-14 h-14 rounded-full bg-black/15 pointer-events-none" />
              <div className="absolute right-10 bottom-4 w-14 h-14 rounded-full bg-black/10 pointer-events-none" />

              <div className="relative z-10 flex items-center justify-between mb-8">
                {/* ESP32 Tech Logo Symbol */}
                <div className="flex items-center space-x-1.5">
                  <div className="w-4 h-4 rounded-sm bg-white/90" />
                  <div className="w-2 h-4 rounded-full bg-white/60" />
                  <span className="text-xs font-bold tracking-wider text-white ml-1">ESP32</span>
                </div>

                {/* LoRa Contactless Wave Symbol */}
                <div className="flex items-center space-x-1.5">
                  <Wifi className="w-4 h-4 text-white" />
                  <button
                    onClick={(e) => handleCopy(device.deviceId, e)}
                    className="p-1 rounded-lg bg-black/20 hover:bg-black/30 transition"
                    title="Salin ID"
                  >
                    {copiedId === device.deviceId ? (
                      <Check className="w-3.5 h-3.5 text-white" />
                    ) : (
                      <Copy className="w-3.5 h-3.5 text-white/80" />
                    )}
                  </button>
                </div>
              </div>

              {/* Masked Card Number */}
              <div className="relative z-10 font-mono tracking-widest text-xl font-bold text-white mb-6 drop-shadow-sm">
                •••• {device.deviceId.slice(-4)}
              </div>

              <div className="relative z-10 flex items-end justify-between">
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-white/85">
                    {device.name || 'Node Telemetri'}
                  </div>
                  <div className="text-xs font-semibold text-white mt-1">
                    {reading
                      ? `SpO2: ${reading.spo2}% • CO2: ${reading.co2} ppm`
                      : 'Menunggu sinyal...'}
                  </div>
                </div>

                <div className="flex items-center space-x-1">
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white/30 text-white backdrop-blur-sm">
                    {device.isOnline ? 'Aktif' : 'Offline'}
                  </span>
                  <div className="w-6 h-6 rounded-full bg-white/20 flex items-center justify-center group-hover:translate-x-0.5 transition-transform">
                    <ChevronRight className="w-3.5 h-3.5 text-white" />
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
