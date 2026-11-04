import { metric, hasGps } from '../utils/telemetry.ts';
import React, { useState } from 'react';
import {
  Search,
  Copy,
  Check,
  Edit2,
  ExternalLink,
  ChevronRight,
  Heart,
  Droplets,
  Wind,
  Thermometer,
  CloudRain,
  MapPin,
  AlertCircle,
} from 'lucide-react';
import { DeviceSummary } from '../types/telemetry.ts';
import {
  formatTimeRelative,
  formatDateTime,
  getSpo2Status,
  getCo2Status,
  getO2Status,
  getTempStatus,
} from '../utils/formatters.ts';

interface DeviceTableProps {
  devices: DeviceSummary[];
  onSelectDevice: (deviceId: string) => void;
  onUpdateDeviceName: (deviceId: string, newName: string) => Promise<void>;
}

export const DeviceTable: React.FC<DeviceTableProps> = ({
  devices,
  onSelectDevice,
  onUpdateDeviceName,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'online' | 'offline' | 'critical'>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  const [isSavingName, setIsSavingName] = useState(false);

  const handleCopy = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    navigator.clipboard.writeText(id);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleStartEdit = (device: DeviceSummary, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingId(device.deviceId);
    setEditingName(device.name || '');
  };

  const handleSaveEdit = async (deviceId: string, e: React.FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsSavingName(true);
    try {
      await onUpdateDeviceName(deviceId, editingName);
      setEditingId(null);
    } finally {
      setIsSavingName(false);
    }
  };

  const filteredDevices = devices.filter((d) => {
    const matchesSearch =
      d.deviceId.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (d.name && d.name.toLowerCase().includes(searchQuery.toLowerCase()));

    if (!matchesSearch) return false;

    if (statusFilter === 'online') return d.isOnline;
    if (statusFilter === 'offline') return !d.isOnline;
    if (statusFilter === 'critical') return d.healthStatus === 'critical';
    return true;
  });

  return (
    <div className="bg-slate-800/80 border border-slate-700/80 rounded-xl overflow-hidden shadow-sm">
      {/* Table Toolbar */}
      <div className="p-4 sm:p-5 border-b border-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          {/* Search Input */}
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Cari ID ESP32 atau nama..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9 pr-3 py-1.5 text-sm bg-slate-900 border border-slate-700 rounded-lg text-slate-200 placeholder-slate-500 focus:outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 w-full sm:w-64"
            />
          </div>

          {/* Status Tabs */}
          <div className="flex items-center space-x-1 bg-slate-900 p-1 rounded-lg border border-slate-800 text-xs">
            <button
              onClick={() => setStatusFilter('all')}
              className={`px-3 py-1 rounded-md font-medium transition ${
                statusFilter === 'all'
                  ? 'bg-slate-700 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Semua ({devices.length})
            </button>
            <button
              onClick={() => setStatusFilter('online')}
              className={`px-3 py-1 rounded-md font-medium transition ${
                statusFilter === 'online'
                  ? 'bg-emerald-600/30 text-emerald-300'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Online ({devices.filter((d) => d.isOnline).length})
            </button>
            <button
              onClick={() => setStatusFilter('offline')}
              className={`px-3 py-1 rounded-md font-medium transition ${
                statusFilter === 'offline'
                  ? 'bg-slate-700 text-slate-300'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Offline ({devices.filter((d) => !d.isOnline).length})
            </button>
            <button
              onClick={() => setStatusFilter('critical')}
              className={`px-3 py-1 rounded-md font-medium transition ${
                statusFilter === 'critical'
                  ? 'bg-rose-500/30 text-rose-300'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Kritis ({devices.filter((d) => d.healthStatus === 'critical').length})
            </button>
          </div>
        </div>

        <div className="text-xs text-slate-400 self-end sm:self-auto">
          Menampilkan <span className="text-slate-200 font-semibold">{filteredDevices.length}</span> node
        </div>
      </div>

      {/* Table Content */}
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-900/60 text-slate-400 text-xs uppercase tracking-wider border-b border-slate-700">
            <tr>
              <th className="py-3 px-4">Node ESP32</th>
              <th className="py-3 px-4">Status</th>
              <th className="py-3 px-3">SpO2 / HR</th>
              <th className="py-3 px-3">O2 Lingkungan</th>
              <th className="py-3 px-3">CO2</th>
              <th className="py-3 px-3">Suhu & RH</th>
              <th className="py-3 px-3">Lokasi GPS</th>
              <th className="py-3 px-4">Terakhir Terlihat</th>
              <th className="py-3 px-4 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-700/60 text-slate-300">
            {filteredDevices.length === 0 ? (
              <tr>
                <td colSpan={9} className="py-12 text-center text-slate-400">
                  <AlertCircle className="w-8 h-8 mx-auto text-slate-500 mb-2" />
                  <p className="text-sm font-medium">Tidak ada node telemetri yang cocok</p>
                  <p className="text-xs text-slate-500 mt-1">
                    Coba sesuaikan kata kunci pencarian atau ubah filter status
                  </p>
                </td>
              </tr>
            ) : (
              filteredDevices.map((device) => {
                const reading = device.lastReading;
                const spo2Status = reading ? getSpo2Status(reading.spo2) : null;
                const co2Status = reading ? getCo2Status(reading.co2) : null;
                const o2Status = reading ? getO2Status(reading.o2Env) : null;
                const tempStatus = reading ? getTempStatus(reading.temperature) : null;

                return (
                  <tr
                    key={device.deviceId}
                    onClick={() => onSelectDevice(device.deviceId)}
                    className="hover:bg-slate-750/70 cursor-pointer transition group"
                  >
                    {/* Device ID & Name */}
                    <td className="py-3.5 px-4">
                      <div className="flex flex-col">
                        <div className="flex items-center space-x-1.5">
                          <span className="font-mono font-semibold text-white tracking-wider text-xs bg-slate-900/90 px-2 py-0.5 rounded border border-slate-700">
                            {device.deviceId}
                          </span>
                          <button
                            onClick={(e) => handleCopy(device.deviceId, e)}
                            className="text-slate-500 hover:text-cyan-400 transition p-1"
                            title="Salin ID ESP32"
                          >
                            {copiedId === device.deviceId ? (
                              <Check className="w-3.5 h-3.5 text-emerald-400" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>

                        {editingId === device.deviceId ? (
                          <form
                            onSubmit={(e) => handleSaveEdit(device.deviceId, e)}
                            onClick={(e) => e.stopPropagation()}
                            className="flex items-center space-x-1 mt-1.5"
                          >
                            <input
                              type="text"
                              value={editingName}
                              onChange={(e) => setEditingName(e.target.value)}
                              className="px-2 py-0.5 text-xs bg-slate-900 border border-cyan-500 rounded text-white focus:outline-none"
                              autoFocus
                            />
                            <button
                              type="submit"
                              disabled={isSavingName}
                              className="px-2 py-0.5 text-xs bg-cyan-600 hover:bg-cyan-500 text-white rounded font-medium"
                            >
                              Simpan
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="px-2 py-0.5 text-xs bg-slate-700 text-slate-300 rounded"
                            >
                              Batal
                            </button>
                          </form>
                        ) : (
                          <div className="flex items-center space-x-1 mt-1">
                            <span className="text-xs text-slate-400 group-hover:text-slate-200">
                              {device.name || 'Node Tanpa Nama'}
                            </span>
                            <button
                              onClick={(e) => handleStartEdit(device, e)}
                              className="opacity-0 group-hover:opacity-100 text-slate-500 hover:text-slate-300 p-0.5 transition"
                              title="Ganti nama"
                            >
                              <Edit2 className="w-3 h-3" />
                            </button>
                          </div>
                        )}
                      </div>
                    </td>

                    {/* Online / Offline Status */}
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="flex items-center space-x-2">
                        <span
                          className={`w-2.5 h-2.5 rounded-full ${
                            device.isOnline
                              ? 'bg-emerald-400 shadow-sm shadow-emerald-400/50 animate-pulse'
                              : 'bg-slate-600'
                          }`}
                        />
                        <span
                          className={`text-xs font-medium px-2 py-0.5 rounded-md border ${
                            device.isOnline
                              ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/20'
                              : 'bg-slate-700/50 text-slate-400 border-slate-600/30'
                          }`}
                        >
                          {device.isOnline ? 'Online' : 'Offline'}
                        </span>
                      </div>
                    </td>

                    {/* SpO2 / Heart Rate */}
                    <td className="py-3.5 px-3">
                      {reading ? (
                        <div>
                          <div className="flex items-center space-x-1.5">
                            <Droplets className={`w-3.5 h-3.5 ${spo2Status?.color}`} />
                            <span className="font-semibold text-white">{reading.spo2}%</span>
                            <span
                              className={`text-[10px] px-1.5 py-0.2 rounded border font-medium ${spo2Status?.bg}`}
                            >
                              {spo2Status?.label}
                            </span>
                          </div>
                          <div className="flex items-center space-x-1 text-xs text-slate-400 mt-0.5">
                            <Heart className="w-3 h-3 text-rose-400" />
                            <span>{reading.heartRate} bpm</span>
                          </div>
                        </div>
                      ) : (
                        <span className="text-slate-500 text-xs">-</span>
                      )}
                    </td>

                    {/* O2 Lingkungan */}
                    <td className="py-3.5 px-3">
                      {reading ? (
                        <div className="flex items-center space-x-1.5">
                          <Wind className={`w-3.5 h-3.5 ${o2Status?.color}`} />
                          <span className="font-semibold text-white">{reading.o2Env}%</span>
                          {reading.o2Env != null && reading.o2Env < 19.5 && (
                            <span className="text-[10px] px-1.5 py-0.2 rounded bg-rose-500/20 text-rose-300 border border-rose-500/30">
                              Kritis
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="text-slate-500 text-xs">-</span>
                      )}
                    </td>

                    {/* CO2 PPM */}
                    <td className="py-3.5 px-3">
                      {reading ? (
                        <div className="flex items-center space-x-1.5">
                          <span className="font-semibold text-white">{reading.co2}</span>
                          <span className="text-xs text-slate-400">ppm</span>
                          <span
                            className={`text-[10px] px-1.5 py-0.2 rounded border font-medium ${co2Status?.bg}`}
                          >
                            {co2Status?.label}
                          </span>
                        </div>
                      ) : (
                        <span className="text-slate-500 text-xs">-</span>
                      )}
                    </td>

                    {/* Suhu & Kelembapan */}
                    <td className="py-3.5 px-3">
                      {reading ? (
                        <div>
                          <div className="flex items-center space-x-1 text-xs">
                            <Thermometer className="w-3 h-3 text-amber-400" />
                            <span className="font-medium text-white">{reading.temperature}°C</span>
                          </div>
                          <div className="flex items-center space-x-1 text-xs text-slate-400 mt-0.5">
                            <CloudRain className="w-3 h-3 text-cyan-400" />
                            <span>{reading.humidity}% RH</span>
                          </div>
                        </div>
                      ) : (
                        <span className="text-slate-500 text-xs">-</span>
                      )}
                    </td>

                    {/* Koordinat GPS */}
                    <td className="py-3.5 px-3">
                      {reading ? (
                        <div className="flex items-center space-x-1 text-xs text-slate-400">
                          <MapPin className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                          <span className="font-mono text-[11px]">
                            {hasGps(reading) ? `${reading.latitude.toFixed(4)}, ${reading.longitude.toFixed(4)}` : 'N/A'}
                          </span>
                        </div>
                      ) : (
                        <span className="text-slate-500 text-xs">-</span>
                      )}
                    </td>

                    {/* Terakhir Terlihat */}
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="text-xs font-medium text-slate-200">
                        {formatTimeRelative(device.lastSeenAt)}
                      </div>
                      <div className="text-[10px] text-slate-500">
                        {formatDateTime(device.lastSeenAt)}
                      </div>
                    </td>

                    {/* Aksi */}
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectDevice(device.deviceId);
                        }}
                        className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-md text-xs font-medium bg-slate-700/60 hover:bg-cyan-600 text-slate-200 hover:text-white transition group-hover:bg-cyan-600/80"
                      >
                        <span>Detail</span>
                        <ChevronRight className="w-3 h-3" />
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
