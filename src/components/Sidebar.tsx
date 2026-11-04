import React from 'react';
import {
  LayoutDashboard,
  CreditCard,
  BarChart3,
  MapPin,
  Bell,
  Settings,
  Zap,
} from 'lucide-react';

interface SidebarProps {
  activeTab: 'dashboard' | 'cards' | 'stats' | 'map' | 'alerts' | 'settings';
  setActiveTab: (tab: 'dashboard' | 'cards' | 'stats' | 'map' | 'alerts' | 'settings') => void;
  unackAlertsCount: number;
  onQuickSimulate: () => void;
  isSimulating: boolean;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  setActiveTab,
  unackAlertsCount,
  onQuickSimulate,
  isSimulating,
}) => {
  interface NavItem {
    id: 'dashboard' | 'cards' | 'stats' | 'map' | 'alerts' | 'settings';
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }

  const navItems: NavItem[] = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'cards', label: 'Kartu Node', icon: CreditCard },
    { id: 'stats', label: 'Statistik', icon: BarChart3 },
    { id: 'map', label: 'Peta Sebaran', icon: MapPin },
    {
      id: 'alerts',
      label: 'Peringatan',
      icon: Bell,
      badge: unackAlertsCount > 0 ? unackAlertsCount : undefined,
    },
    { id: 'settings', label: 'Pengaturan', icon: Settings },
  ];

  return (
    <aside className="w-64 bg-[#1e1d2d] shrink-0 flex flex-col justify-between p-6 border-r border-white/[0.04]">
      <div>
        {/* Brand Logo - 3 Geometric shapes matching reference */}
        <div
          className="flex items-center space-x-3 mb-10 cursor-pointer"
          onClick={() => setActiveTab('dashboard')}
        >
          <div className="flex items-center space-x-1.5">
            <div className="w-4 h-4 rounded-sm bg-cyan-400 shadow-sm shadow-cyan-400/50" />
            <div className="w-4 h-4 rounded-full bg-purple-500 shadow-sm shadow-purple-500/50" />
            <div
              className="w-0 h-0 border-y-[8px] border-y-transparent border-l-[14px] border-l-amber-500"
              style={{ filter: 'drop-shadow(0 2px 4px rgba(245, 158, 11, 0.4))' }}
            />
          </div>
          <div className="ml-2">
            <span className="text-white font-bold text-base tracking-tight">LoRa Pulse</span>
            <span className="block text-[10px] text-slate-400 tracking-wider">ESP32 TELEMETRY</span>
          </div>
        </div>

        {/* Navigation Items */}
        <nav className="space-y-2">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;

            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center justify-between px-4 py-3 rounded-2xl text-xs font-semibold transition-all duration-200 ${
                  isActive
                    ? 'bg-gradient-to-r from-purple-500/20 to-indigo-500/15 text-white border border-purple-500/30 shadow-lg shadow-purple-500/10'
                    : 'text-slate-400 hover:text-white hover:bg-white/[0.03]'
                }`}
              >
                <div className="flex items-center space-x-3.5">
                  <Icon
                    className={`w-4 h-4 transition-colors ${
                      isActive ? 'text-purple-400' : 'text-slate-400'
                    }`}
                  />
                  <span>{item.label}</span>
                </div>

                {item.badge !== undefined && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500 text-white shadow-sm shadow-rose-500/50">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Bottom Rocket Card Widget - Matching the reference image's 'Use our Premium features now!' card */}
      <div className="relative mt-8 rounded-3xl bg-gradient-to-b from-[#252438] to-[#1c1b2b] p-5 border border-white/[0.06] shadow-xl overflow-hidden group">
        {/* Soft background ambient light */}
        <div className="absolute -top-12 -right-12 w-32 h-32 bg-purple-500/15 rounded-full blur-2xl pointer-events-none" />

        {/* 3D-styled vector illustration of rocket with clouds & sensor beacon */}
        <div className="relative w-full h-24 mb-3 flex items-center justify-center">
          <svg viewBox="0 0 160 110" className="w-full h-full drop-shadow-md">
            {/* Fluffy clouds */}
            <ellipse cx="40" cy="88" rx="22" ry="12" fill="#36344d" opacity="0.7" />
            <ellipse cx="65" cy="85" rx="30" ry="15" fill="#423f5e" opacity="0.9" />
            <ellipse cx="105" cy="86" rx="26" ry="14" fill="#36344d" opacity="0.7" />
            <ellipse cx="80" cy="92" rx="40" ry="14" fill="#2d2b42" />

            {/* Fire flame exhaust */}
            <path
              d="M72 75 Q80 96 88 75 Q80 84 72 75 Z"
              fill="#fb923c"
              className="animate-pulse"
            />
            <path
              d="M75 75 Q80 90 85 75 Q80 80 75 75 Z"
              fill="#fef08a"
            />

            {/* Rocket fuselage */}
            <g transform="rotate(35 80 50)">
              {/* Fins */}
              <path d="M68 62 L58 72 L69 68 Z" fill="#e11d48" />
              <path d="M92 62 L102 72 L91 68 Z" fill="#e11d48" />

              {/* Main rocket body */}
              <path
                d="M80 20 C70 35 70 65 72 68 L88 68 C90 65 90 35 80 20 Z"
                fill="url(#rocketGrad)"
              />
              {/* Rocket nose cone */}
              <path d="M80 20 C74 30 74 36 80 36 C86 36 86 30 80 20 Z" fill="#f43f5e" />

              {/* Porthole window */}
              <circle cx="80" cy="45" r="5" fill="#38bdf8" stroke="#ffffff" strokeWidth="1.5" />
            </g>

            <defs>
              <linearGradient id="rocketGrad" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#ffffff" />
                <stop offset="50%" stopColor="#f1f5f9" />
                <stop offset="100%" stopColor="#cbd5e1" />
              </linearGradient>
            </defs>
          </svg>
        </div>

        <div className="relative text-center">
          <h4 className="text-xs font-bold text-white mb-1">Mode Simulasi Live</h4>
          <p className="text-[11px] text-slate-400 mb-3 leading-snug">
            Uji telemetri sensor LoRa instan tanpa hardware
          </p>

          <button
            onClick={onQuickSimulate}
            disabled={isSimulating}
            className="w-full py-2.5 px-3 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white text-xs font-bold shadow-lg shadow-purple-600/30 transition-all duration-200 flex items-center justify-center space-x-1.5 disabled:opacity-50"
          >
            <Zap className={`w-3.5 h-3.5 ${isSimulating ? 'animate-spin' : ''}`} />
            <span>{isSimulating ? 'Mengirim Data...' : 'Kirim Paket Demo'}</span>
          </button>
        </div>
      </div>
    </aside>
  );
};
