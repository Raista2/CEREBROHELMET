import React, { useState, useEffect, useCallback, useRef } from 'react';
import { RescuerNavbar } from './components/RescuerNavbar.tsx';
import { RescuerHudHome } from './components/RescuerHudHome.tsx';
import { DeviceMap } from './components/DeviceMap.tsx';
import { DeviceDetailView } from './components/DeviceDetailView.tsx';
import { AlertsView } from './components/AlertsView.tsx';
import { SettingsView } from './components/SettingsView.tsx';
import { DeviceSummary, Alert } from './types/telemetry.ts';
import { AlertCircle, CheckCircle } from 'lucide-react';

export default function App() {
  const [activeTab, setActiveTab] = useState<'hud' | 'map' | 'alerts' | 'settings' | 'detail'>('hud');
  const [devices, setDevices] = useState<DeviceSummary[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string | null>(null);
  const [unackAlertsCount, setUnackAlertsCount] = useState<number>(0);
  const [sseConnected, setSseConnected] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<{
    text: string;
    type: 'success' | 'alert' | 'info';
  } | null>(null);

  const eventSourceRef = useRef<EventSource | null>(null);

  const showToast = (text: string, type: 'success' | 'alert' | 'info' = 'info') => {
    setToastMessage({ text, type });
    setTimeout(() => {
      setToastMessage(null);
    }, 4500);
  };

  // Fetch all field devices
  const fetchDevices = useCallback(async () => {
    try {
      const res = await fetch('/api/devices');
      if (res.ok) {
        const data: DeviceSummary[] = await res.json();
        setDevices(data);
      }
    } catch (err) {
      console.error('Fetch devices error:', err);
    }
  }, []);

  // Fetch unacknowledged alerts count
  const fetchAlertsCount = useCallback(async () => {
    try {
      const res = await fetch('/api/alerts?acknowledged=false&limit=1');
      if (res.ok) {
        const data: Alert[] = await res.json();
        const statusRes = await fetch('/api/status');
        if (statusRes.ok) {
          const statusData = await statusRes.json();
          setUnackAlertsCount(statusData.unackAlerts ?? data.length);
        }
      }
    } catch {
      // ignore
    }
  }, []);

  // Setup Server-Sent Events (SSE)
  useEffect(() => {
    fetchDevices();
    fetchAlertsCount();

    const connectSSE = () => {
      try {
        const es = new EventSource('/api/stream');
        eventSourceRef.current = es;

        es.onopen = () => {
          setSseConnected(true);
        };

        // Fetch the authoritative snapshot: queued old packets must not replace newer data.
        es.addEventListener('reading', () => { fetchDevices(); });

        es.addEventListener('alert', (e) => {
          try {
            const data = JSON.parse(e.data);
            fetchAlertsCount();
            fetchDevices();
            showToast(
              `Peringatan [${data.deviceId}]: ${data.alert?.message || 'Periksa kondisi personel.'}`,
              'alert'
            );
          } catch {
            // ignore
          }
        });

        es.addEventListener('alert_acknowledged', () => {
          fetchAlertsCount();
        });

        es.onerror = () => {
          setSseConnected(false);
          // EventSource reconnects automatically; cleanup closes the single stream.
        };
      } catch {
        setSseConnected(false);
      }
    };

    connectSSE();

    const pollingInterval = setInterval(() => {
      fetchDevices();
      fetchAlertsCount();
    }, 3000);

    return () => {
      clearInterval(pollingInterval);
      if (eventSourceRef.current) {
        eventSourceRef.current.close();
      }
    };
  }, [fetchDevices, fetchAlertsCount]);

  const handleSelectDevice = (deviceId: string) => {
    setSelectedDeviceId(deviceId);
    setActiveTab('detail');
  };

  const handleUpdateDeviceName = async (deviceId: string, newName: string) => {
    const res = await fetch(`/api/devices/${deviceId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: newName }),
    });

    if (res.ok) {
      setDevices((prev) =>
        prev.map((d) => (d.deviceId === deviceId ? { ...d, name: newName } : d))
      );
      showToast(`Call sign ${deviceId} diperbarui menjadi "${newName}"`, 'success');
    }
  };

  return (
    <div className="app-shell">
      {toastMessage && (
        <div className={`app-toast is-${toastMessage.type}`} role={toastMessage.type === 'alert' ? 'alert' : 'status'}>
          {toastMessage.type === 'alert' ? <AlertCircle size={18} /> : <CheckCircle size={18} />}
          <span>{toastMessage.text}</span>
        </div>
      )}

      {/* Tactical Navbar */}
      <RescuerNavbar
        activeTab={activeTab}
        setActiveTab={(tab) => {
          setActiveTab(tab);
          setSelectedDeviceId(null);
        }}
        unackAlertsCount={unackAlertsCount}
        sseConnected={sseConnected}
        onRefresh={() => {
          fetchDevices();
          fetchAlertsCount();
          showToast('Telemetri skuad diperbarui', 'info');
        }}
      />

      {/* Main Tactical Viewport */}
      <main className="app-main app-width">
        {/* TAB 1: RESCUER BIOMETRIC HUD (The 5 field operatives live on the home page) */}
        {activeTab === 'hud' && (
          <RescuerHudHome
            devices={devices}
            onSelectDevice={handleSelectDevice}
            onOpenMap={() => setActiveTab('map')}
          />
        )}

        {/* TAB 2: TACTICAL SECTOR MAP (Leaflet Radar) */}
        {activeTab === 'map' && (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="page-title">Peta lokasi</h2>
                <p className="page-description">
                  Posisi satelit GPS NEO-6M dari seluruh personel penyelamat di zona pencarian
                </p>
              </div>
            </div>
            <DeviceMap
              devices={devices}
              onSelectDevice={handleSelectDevice}
              selectedDeviceId={selectedDeviceId}
            />
          </div>
        )}

        {/* TAB 3: RESCUER BIOMETRIC DETAIL VIEW */}
        {activeTab === 'detail' && selectedDeviceId && (
          <DeviceDetailView
            deviceId={selectedDeviceId}
            onBack={() => setActiveTab('hud')}
            onUpdateName={handleUpdateDeviceName}
          />
        )}

        {/* TAB 4: INCIDENT ALERTS (Emergency Logs) */}
        {activeTab === 'alerts' && (
          <AlertsView
            onSelectDevice={handleSelectDevice}
            onRefreshAlerts={fetchAlertsCount}
          />
        )}

        {/* TAB 5: SETTINGS & INGEST PROTOCOL */}
        {activeTab === 'settings' && (
          <SettingsView />
        )}
      </main>

      <footer className="app-footer">
        <div className="app-width"><span>Rescue Monitor</span><span>Telemetri ESP32 · LoRa 433 MHz</span></div>
      </footer>
    </div>
  );
}
