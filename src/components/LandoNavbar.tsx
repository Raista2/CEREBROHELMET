import React from 'react';
import { Radio, Zap, Bell, Map, Settings, Activity, RefreshCw } from 'lucide-react';

interface LandoNavbarProps {
  activeTab: 'home' | 'map' | 'alerts' | 'settings' | 'detail';
  setActiveTab: (tab: 'home' | 'map' | 'alerts' | 'settings') => void;
  unackAlertsCount: number;
  sseConnected: boolean;
  onRefresh: () => void;
  onQuickSimulate: () => void;
  isSimulating: boolean;
}

export const LandoNavbar: React.FC<LandoNavbarProps> = ({
  activeTab,
  setActiveTab,
  unackAlertsCount,
  sseConnected,
  onRefresh,
  onQuickSimulate,
  isSimulating,
}) => {
  return (
    <header className="sticky top-0 z-50 bg-[#0a0b0e]/95 backdrop-blur-md border-b border-white/[0.08]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-20">
          {/* Brand Wordmark - Lando Norris Racing Aesthetic */}
          <div
            className="flex items-center space-x-3.5 cursor-pointer group"
            onClick={() => setActiveTab('home')}
          >
            {/* LN4 Style Number Badge */}
            <div className="w-12 h-12 bg-[#14151b] border-2 border-[#e2ff00] rounded-xl flex items-center justify-center shadow-[0_0_15px_rgba(226,255,0,0.25)] group-hover:bg-[#e2ff00] group-hover:text-black transition-all duration-300">
              <span
                className="font-black text-xl italic tracking-tighter text-[#e2ff00] group-hover:text-black"
                style={{ fontFamily: "'Barlow Condensed', sans-serif" }}
              >
                04
              </span>
            </div>

            <div>
              <div className="flex items-center space-x-2">
                <span
                  className="font-black text-xl tracking-tight text-white uppercase italic"
                  style={{ fontFamily: "'Barlow Condensed', sans-serif" }}
                >
                  LN // TELEMETRY
                </span>
                <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded bg-[#e2ff00] text-black">
                  915 MHz
                </span>
              </div>
              <p className="text-[11px] font-mono text-[#8b8f9e] uppercase tracking-wider hidden sm:block">
                ESP32 & LORA SENSOR MONITORING SYSTEM
              </p>
            </div>
          </div>

          {/* Navigation Links - Clean, Bold, Minimalist */}
          <nav className="hidden md:flex items-center space-x-1">
            <button
              onClick={() => setActiveTab('home')}
              className={`px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-wider transition-all duration-200 ${
                activeTab === 'home' || activeTab === 'detail'
                  ? 'bg-white/10 text-[#e2ff00] border-b-2 border-[#e2ff00]'
                  : 'text-[#8b8f9e] hover:text-white hover:bg-white/[0.03]'
              }`}
            >
              Dashboard
            </button>

            <button
              onClick={() => setActiveTab('map')}
              className={`px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-wider transition-all duration-200 flex items-center space-x-1.5 ${
                activeTab === 'map'
                  ? 'bg-white/10 text-[#e2ff00] border-b-2 border-[#e2ff00]'
                  : 'text-[#8b8f9e] hover:text-white hover:bg-white/[0.03]'
              }`}
            >
              <Map className="w-3.5 h-3.5" />
              <span>Peta Sebaran</span>
            </button>

            <button
              onClick={() => setActiveTab('alerts')}
              className={`px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-wider transition-all duration-200 flex items-center space-x-1.5 relative ${
                activeTab === 'alerts'
                  ? 'bg-white/10 text-[#e2ff00] border-b-2 border-[#e2ff00]'
                  : 'text-[#8b8f9e] hover:text-white hover:bg-white/[0.03]'
              }`}
            >
              <Bell className="w-3.5 h-3.5" />
              <span>Peringatan</span>
              {unackAlertsCount > 0 && (
                <span className="px-1.5 py-0.2 rounded-full text-[10px] font-black bg-rose-500 text-white">
                  {unackAlertsCount}
                </span>
              )}
            </button>

            <button
              onClick={() => setActiveTab('settings')}
              className={`px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-wider transition-all duration-200 flex items-center space-x-1.5 ${
                activeTab === 'settings'
                  ? 'bg-white/10 text-[#e2ff00] border-b-2 border-[#e2ff00]'
                  : 'text-[#8b8f9e] hover:text-white hover:bg-white/[0.03]'
              }`}
            >
              <Settings className="w-3.5 h-3.5" />
              <span>Pengaturan</span>
            </button>
          </nav>

          {/* Right Action Bar */}
          <div className="flex items-center space-x-3">
            {/* Live Telemetry Status Pill */}
            <div
              className={`hidden sm:flex items-center space-x-2 px-3 py-1.5 rounded-full text-[11px] font-mono font-bold tracking-wider uppercase border ${
                sseConnected
                  ? 'bg-[#e2ff00]/10 text-[#e2ff00] border-[#e2ff00]/30'
                  : 'bg-amber-500/10 text-amber-400 border-amber-500/30'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  sseConnected ? 'bg-[#e2ff00] shadow-[0_0_8px_#e2ff00] animate-pulse' : 'bg-amber-400'
                }`}
              />
              <span>{sseConnected ? 'LIVE FEED' : 'POLLING 3S'}</span>
            </div>

            {/* Quick Simulate Button - Signature Fluro Neon Yellow */}
            <button
              onClick={onQuickSimulate}
              disabled={isSimulating}
              className="flex items-center space-x-2 px-4 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider bg-[#e2ff00] hover:bg-[#ccff00] text-black shadow-[0_0_20px_rgba(226,255,0,0.3)] transition-all duration-200 disabled:opacity-50 hover:scale-105 active:scale-95"
            >
              <Zap className={`w-3.5 h-3.5 ${isSimulating ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">{isSimulating ? 'TRANSMITTING...' : 'SIMULASI PAKET'}</span>
              <span className="sm:hidden">SIMULASI</span>
            </button>

            {/* Refresh Button */}
            <button
              onClick={onRefresh}
              className="p-2.5 rounded-xl bg-white/[0.04] border border-white/[0.08] text-[#8b8f9e] hover:text-white hover:bg-white/10 transition"
              title="Perbarui Data"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </header>
  );
};
