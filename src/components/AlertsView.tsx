import React, { useState, useEffect } from 'react';
import {
  Bell,
  AlertTriangle,
  CheckCircle2,
  Filter,
  RefreshCw,
  Clock,
  ArrowRight,
  ShieldAlert,
  Flame,
  Droplets,
  Wind,
  WifiOff,
  TrendingDown,
} from 'lucide-react';
import { Alert } from '../types/telemetry.ts';
import { formatDateTime, formatTimeRelative } from '../utils/formatters.ts';

interface AlertsViewProps {
  onSelectDevice: (deviceId: string) => void;
  onRefreshAlerts?: () => void;
}

export const AlertsView: React.FC<AlertsViewProps> = ({ onSelectDevice, onRefreshAlerts }) => {
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [loading, setLoading] = useState(true);
  const [severityFilter, setSeverityFilter] = useState<string>('all');
  const [ackFilter, setAckFilter] = useState<string>('false'); // default unacknowledged first
  const [acknowledgingId, setAcknowledgingId] = useState<string | null>(null);

  const fetchAlerts = async () => {
    try {
      let url = `/api/alerts?acknowledged=${ackFilter}&limit=100`;
      if (severityFilter !== 'all') {
        url += `&severity=${severityFilter}`;
      }
      const res = await fetch(url);
      if (res.ok) {
        const data = await res.json();
        setAlerts(data);
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAlerts();
    const interval = setInterval(fetchAlerts, 4000);
    return () => clearInterval(interval);
  }, [severityFilter, ackFilter]);

  const handleAcknowledge = async (alertId: string) => {
    setAcknowledgingId(alertId);
    try {
      const res = await fetch(`/api/alerts/${alertId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ acknowledged: true }),
      });
      if (res.ok) {
        setAlerts((prev) =>
          prev.map((a) => (a.id === alertId ? { ...a, acknowledged: true } : a))
        );
        onRefreshAlerts?.();
      }
    } finally {
      setAcknowledgingId(null);
    }
  };

  const getAlertIcon = (type: string) => {
    if (type === 'O2_DECLINING') return <TrendingDown className="w-5 h-5 text-warning" />;
    if (type.includes('SPO2')) return <Droplets className="w-5 h-5 text-danger" />;
    if (type.includes('CO2')) return <Flame className="w-5 h-5 text-warning" />;
    if (type.includes('O2')) return <Wind className="w-5 h-5 text-danger" />;
    if (type.includes('OFFLINE')) return <WifiOff className="w-5 h-5 text-muted" />;
    return <AlertTriangle className="w-5 h-5 text-warning" />;
  };

  return (
    <div className="space-y-6">
      {/* Header & Filters */}
      <div className="bg-panel border border-line p-5 rounded-lg  flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-ink flex items-center space-x-2">
            <ShieldAlert className="w-5 h-5 text-danger" />
            <span>Peringatan lapangan</span>
          </h2>
          <p className="text-xs text-muted mt-0.5">
            Riwayat tanda vital, oksigen lingkungan, dan koneksi perangkat.
          </p>
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Status Ack Filter */}
          <div className="flex items-center space-x-1 bg-inset p-1 rounded-lg border border-line text-xs">
            <button
              onClick={() => setAckFilter('false')}
              className={`px-3 py-1 rounded-md font-medium transition ${
                ackFilter === 'false'
                  ? 'bg-danger/30 text-danger border border-danger/40'
                  : 'text-muted hover:text-ink'
              }`}
            >
              Belum Diakui
            </button>
            <button
              onClick={() => setAckFilter('true')}
              className={`px-3 py-1 rounded-md font-medium transition ${
                ackFilter === 'true'
                  ? 'bg-control text-ink'
                  : 'text-muted hover:text-ink'
              }`}
            >
              Sudah Diakui
            </button>
            <button
              onClick={() => setAckFilter('all')}
              className={`px-3 py-1 rounded-md font-medium transition ${
                ackFilter === 'all'
                  ? 'bg-control text-ink'
                  : 'text-muted hover:text-ink'
              }`}
            >
              Semua
            </button>
          </div>

          {/* Severity Filter */}
          <select
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value)}
            className="px-3 py-1.5 bg-inset border border-line rounded-lg text-xs text-ink focus:outline-none"
          >
            <option value="all">Semua Keparahan</option>
            <option value="critical">Hanya Kritis</option>
            <option value="warning">Hanya Peringatan</option>
          </select>

          <button
            onClick={fetchAlerts}
            className="p-1.5 rounded-lg bg-inset border border-line text-muted hover:text-ink"
            title="Muat Ulang"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Alerts List */}
      {loading ? (
        <div className="py-12 text-center text-muted text-sm">
          Memuat daftar peringatan...
        </div>
      ) : alerts.length === 0 ? (
        <div className="py-16 text-center bg-panel rounded-lg border border-line">
          <CheckCircle2 className="w-12 h-12 mx-auto text-positive mb-3" />
          <h3 className="text-base font-semibold text-ink">Tidak ada peringatan yang cocok</h3>
          <p className="text-xs text-muted mt-1 max-w-md mx-auto">
            Tidak ada peringatan untuk filter yang dipilih.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {alerts.map((alert) => {
            const isCritical = alert.severity === 'critical';
            return (
              <div
                key={alert.id}
                className={`p-4 rounded-lg border transition  flex flex-col md:flex-row md:items-center justify-between gap-4 ${
                  alert.acknowledged
                    ? 'bg-panel border-line opacity-70'
                    : isCritical
                    ? 'bg-danger/10 border-danger/40 hover:border-danger/70'
                    : 'bg-warning/10 border-warning/40 hover:border-warning/70'
                }`}
              >
                <div className="flex items-start space-x-3.5">
                  <div
                    className={`p-2.5 rounded-lg shrink-0 ${
                      isCritical ? 'bg-danger/20' : 'bg-warning/20'
                    }`}
                  >
                    {getAlertIcon(alert.type)}
                  </div>

                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`text-xs font-semibold px-2 py-0.5 rounded-md   ${
                          isCritical
                            ? 'bg-danger/15 text-ink '
                            : 'bg-warning/20 text-warning border border-warning/40'
                        }`}
                      >
                        {alert.type === 'O2_DECLINING' ? 'Peringatan dini O2'
                          : alert.type === 'MQ_ABOVE_BASELINE' ? 'MQ di atas baseline'
                          : isCritical ? 'Bahaya Kritis' : 'Peringatan'}
                      </span>

                      <button
                        onClick={() => onSelectDevice(alert.deviceId)}
                        className="text-xs font-semibold text-accent hover:text-accent bg-inset px-2 py-0.5 rounded border border-line"
                      >
                        {alert.deviceId}
                      </button>

                      {alert.device?.name && (
                        <span className="text-xs text-muted">({alert.device.name})</span>
                      )}

                      <span className="text-xs text-muted">•</span>

                      <span className="text-xs text-muted flex items-center space-x-1">
                        <Clock className="w-3 h-3" />
                        <span>{formatTimeRelative(alert.createdAt)}</span>
                      </span>
                    </div>

                    <p className="text-sm font-medium text-ink mt-1.5">{alert.message}</p>
                    <div className="text-[11px] text-muted mt-0.5">
                      Waktu Kejadian: {formatDateTime(alert.createdAt)}
                    </div>
                  </div>
                </div>

                {/* Right Action buttons */}
                <div className="flex items-center space-x-3 self-end md:self-auto shrink-0">
                  <button
                    onClick={() => onSelectDevice(alert.deviceId)}
                    className="flex items-center space-x-1 px-3 py-1.5 rounded-lg text-xs font-medium text-muted hover:text-ink bg-control hover:bg-control transition"
                  >
                    <span>Periksa Node</span>
                    <ArrowRight className="w-3 h-3" />
                  </button>

                  {!alert.acknowledged ? (
                    <button
                      onClick={() => handleAcknowledge(alert.id)}
                      disabled={acknowledgingId === alert.id}
                      className="flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-positive/15 hover:bg-positive/15 text-ink  transition disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{acknowledgingId === alert.id ? 'Memproses...' : 'Tandai Diakui'}</span>
                    </button>
                  ) : (
                    <span className="text-xs text-positive flex items-center space-x-1 font-medium bg-positive/10 px-2.5 py-1 rounded-md border border-positive/20">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Telah Diakui</span>
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
