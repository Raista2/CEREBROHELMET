import React, { useEffect, useState } from 'react';
import { Activity, Bell, Map, RefreshCw, Settings, Users } from 'lucide-react';

interface RescuerNavbarProps {
  activeTab: 'hud' | 'map' | 'alerts' | 'settings' | 'detail';
  setActiveTab: (tab: 'hud' | 'map' | 'alerts' | 'settings') => void;
  unackAlertsCount: number;
  sseConnected: boolean;
  onRefresh: () => void;
}

export const RescuerNavbar: React.FC<RescuerNavbarProps> = ({
  activeTab, setActiveTab, unackAlertsCount, sseConnected, onRefresh,
}) => {
  const [clock, setClock] = useState('');
  useEffect(() => {
    const update = () => setClock(new Date().toLocaleTimeString('id-ID', { timeZone: 'Asia/Jakarta', hour12: false }));
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, []);
  const tabs = [
    { id: 'hud', label: 'Personel', icon: Users },
    { id: 'map', label: 'Peta lokasi', icon: Map },
    { id: 'alerts', label: 'Peringatan', icon: Bell },
    { id: 'settings', label: 'Koneksi', icon: Settings },
  ] as const;
  return <header className="app-header">
    <div className="app-width">
      <div className="header-top">
        <button className="app-brand" onClick={() => setActiveTab('hud')} aria-label="Beranda Rescue Monitor">
          <span className="brand-icon"><Activity size={20} strokeWidth={1.7} /></span>
          <span><span className="brand-name">Rescue Monitor</span><span className="brand-caption">Status personel lapangan</span></span>
        </button>
        <div className="header-actions">
          <time className="header-clock">{clock} <span>WIB</span></time>
          <span className={`connection-state ${sseConnected ? 'is-connected' : ''}`}>
            <span className="status-dot" />
            <span>{sseConnected ? 'Server terhubung' : 'Polling 3 detik'}</span>
          </span>
          <button className="icon-button" onClick={onRefresh} title="Perbarui telemetri" aria-label="Perbarui telemetri">
            <RefreshCw size={16} />
          </button>
        </div>
      </div>
      <nav className="app-navigation" aria-label="Navigasi utama">
        {tabs.map(({ id, label, icon: Icon }) => <button
          key={id}
          className={`nav-tab ${activeTab === id || (id === 'hud' && activeTab === 'detail') ? 'is-active' : ''}`}
          aria-current={activeTab === id || (id === 'hud' && activeTab === 'detail') ? 'page' : undefined}
          onClick={() => setActiveTab(id)}>
          <Icon size={16} strokeWidth={1.7} /><span>{label}</span>
          {id === 'alerts' && unackAlertsCount > 0 && <span className="nav-count">{unackAlertsCount}</span>}
        </button>)}
      </nav>
    </div>
  </header>;
};
