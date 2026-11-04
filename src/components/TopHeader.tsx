import React from 'react';
import { Search, Bell, Radio, Menu } from 'lucide-react';

interface TopHeaderProps {
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  unackAlertsCount: number;
  onOpenAlerts: () => void;
  sseConnected: boolean;
  onToggleMobileMenu?: () => void;
}

export const TopHeader: React.FC<TopHeaderProps> = ({
  searchQuery,
  setSearchQuery,
  unackAlertsCount,
  onOpenAlerts,
  sseConnected,
  onToggleMobileMenu,
}) => {
  return (
    <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6">
      {/* Left: Greeting matching reference 'Hello, Nikky / Welcome back!' */}
      <div className="flex items-center justify-between">
        <div className="flex items-center space-x-3">
          {onToggleMobileMenu && (
            <button
              onClick={onToggleMobileMenu}
              className="md:hidden p-2 rounded-xl bg-[#222132] text-slate-300 hover:text-white"
            >
              <Menu className="w-5 h-5" />
            </button>
          )}
          <div>
            <h1 className="text-2xl font-bold text-white tracking-tight">Halo, Operator</h1>
            <p className="text-xs text-slate-400 mt-0.5">
              Selamat datang kembali! 5 node telemetri LoRa aktif memantau
            </p>
          </div>
        </div>

        {/* Mobile quick icons */}
        <div className="flex sm:hidden items-center space-x-2">
          <button
            onClick={onOpenAlerts}
            className="p-2.5 rounded-2xl bg-[#222132] text-slate-300 relative border border-white/[0.04]"
          >
            <Bell className="w-4 h-4" />
            {unackAlertsCount > 0 && (
              <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-rose-500" />
            )}
          </button>
        </div>
      </div>

      {/* Right Side: Search Pill, Alerts Icon, User Avatar */}
      <div className="flex items-center space-x-3.5">
        {/* Search Bar - Matching reference pill with search icon */}
        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Cari Node, ID ESP32..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 text-xs bg-[#222132] border border-white/[0.05] rounded-2xl text-slate-200 placeholder-slate-500 focus:outline-none focus:border-purple-500/50 shadow-inner"
          />
        </div>

        {/* Notification Bell Box - Matching reference envelope/bell box */}
        <button
          onClick={onOpenAlerts}
          className="hidden sm:flex relative p-3 rounded-2xl bg-[#222132] border border-white/[0.05] text-slate-300 hover:text-white hover:bg-[#28273c] transition shadow-sm"
          title="Peringatan Insiden"
        >
          <Bell className="w-4 h-4" />
          {unackAlertsCount > 0 && (
            <span className="absolute -top-1 -right-1 px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-rose-500 text-white shadow-sm shadow-rose-500/50 animate-pulse">
              {unackAlertsCount}
            </span>
          )}
        </button>

        {/* Realtime Stream Chip */}
        <div
          className={`hidden lg:flex items-center space-x-1.5 px-3 py-2 rounded-2xl text-[11px] font-medium border ${
            sseConnected
              ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
              : 'bg-amber-500/10 text-amber-400 border-amber-500/20'
          }`}
          title={sseConnected ? 'Server-Sent Events terhubung' : 'Mode Polling 3 Detik'}
        >
          <span
            className={`w-2 h-2 rounded-full ${
              sseConnected ? 'bg-emerald-400 animate-ping' : 'bg-amber-400'
            }`}
          />
          <span>{sseConnected ? 'Live RF' : 'Polling'}</span>
        </div>

        {/* User Profile Avatar - Matching reference circular photo with online dot */}
        <div className="relative cursor-pointer shrink-0">
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-purple-500 to-indigo-500 p-0.5 shadow-md">
            <div className="w-full h-full rounded-[14px] bg-[#1e1d2d] flex items-center justify-center overflow-hidden">
              <svg viewBox="0 0 40 40" className="w-full h-full">
                <rect width="40" height="40" fill="#2d2b42" />
                <circle cx="20" cy="15" r="7" fill="#c4b5fd" />
                <ellipse cx="20" cy="32" rx="12" ry="7" fill="#818cf8" />
              </svg>
            </div>
          </div>
          <span className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-emerald-400 border-2 border-[#181726]" />
        </div>
      </div>
    </header>
  );
};
