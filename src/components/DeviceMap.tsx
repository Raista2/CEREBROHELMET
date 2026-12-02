import { hasGps, metric, pulseFallback } from '../utils/telemetry.ts';
import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import { DeviceSummary } from '../types/telemetry.ts';
import { formatTimeRelative, getSpo2Status, getCo2Status } from '../utils/formatters.ts';
import { Maximize2, Layers } from 'lucide-react';

interface DeviceMapProps {
  devices: DeviceSummary[];
  onSelectDevice: (deviceId: string) => void;
  selectedDeviceId?: string | null;
}

export const DeviceMap: React.FC<DeviceMapProps> = ({
  devices,
  onSelectDevice,
  selectedDeviceId,
}) => {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markersGroupRef = useRef<L.LayerGroup | null>(null);

  // Initialize Map
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    // Default center Jakarta / Indonesia Monas
    const map = L.map(mapContainerRef.current, {
      center: [-6.175392, 106.827153],
      zoom: 14,
      zoomControl: true,
    });

    // Darker CartoDB or OpenStreetMap tiles
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      maxZoom: 19,
    }).addTo(map);

    const markersGroup = L.layerGroup().addTo(map);
    markersGroupRef.current = markersGroup;
    mapInstanceRef.current = map;

    return () => {
      map.remove();
      mapInstanceRef.current = null;
    };
  }, []);

  // Update Markers when devices change
  useEffect(() => {
    const map = mapInstanceRef.current;
    const markersGroup = markersGroupRef.current;
    if (!map || !markersGroup) return;

    markersGroup.clearLayers();
    const bounds: L.LatLngTuple[] = [];

    devices.forEach((device) => {
      const reading = device.lastReading;
      if (!hasGps(reading)) return;

      const lat = reading.latitude;
      const lng = reading.longitude;
      bounds.push([lat, lng]);

      // Determine marker color based on health status & online state
      let pinColor = '#9abdac'; // green normal
      let statusLabel = 'Normal';

      if (!device.isOnline) {
        pinColor = '#89939f'; // slate offline
        statusLabel = 'Offline';
      } else if (device.healthStatus === 'critical') {
        pinColor = '#dc9999'; // rose critical
        statusLabel = 'Kritis';
      } else if (device.healthStatus === 'warning') {
        pinColor = '#d0b384'; // amber warning
        statusLabel = 'Peringatan';
      }

      const isSelected = selectedDeviceId === device.deviceId;

      // Custom Leaflet DivIcon
      const customIcon = L.divIcon({
        className: 'custom-lora-marker',
        html: `<div style="width: 20px; height: 20px; margin: 6px; border-radius: 50%; background: ${pinColor}; border: 3px solid #1e232a; outline: ${isSelected ? '2px solid #a0bcd5' : '1px solid #343c46'};"></div>`,
        iconSize: [32, 32],
        iconAnchor: [16, 16],
        popupAnchor: [0, -16],
      });

      const marker = L.marker([lat, lng], { icon: customIcon });

      const spo2Info = getSpo2Status(reading.spo2);
      const co2Info = getCo2Status(reading.co2);

      // Popup Content
      const escapeHtml = (value: string) => value.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]!));
      const popupHtml = `
        <div style="font-family: system-ui, -apple-system, sans-serif; color: #e6e9ed; min-width: 220px; padding: 2px;">
          <div style="display: flex; align-items: center; justify-content: space-between; border-bottom: 1px solid #343c46; padding-bottom: 6px; margin-bottom: 8px;">
            <div>
              <div style="font-size: 11px; font-variant-numeric: tabular-nums; font-weight: 600; color: #a0bcd5;">${escapeHtml(device.deviceId)}</div>
              <div style="font-size: 13px; font-weight: 600; color: #e6e9ed;">${escapeHtml(device.name || 'Node Telemetri')}</div>
            </div>
            <span style="font-size: 10px; padding: 2px 6px; border-radius: 4px; font-weight: 600; background: ${pinColor}22; color: ${pinColor}; border: 1px solid ${pinColor}44;">
              ${statusLabel}
            </span>
          </div>

          <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 6px; font-size: 12px; margin-bottom: 8px;">
            <div style="background: #191e24; padding: 4px 6px; border-radius: 6px;">
              <span style="color: #a8b1bc; font-size: 10px;">SpO2 / HR</span>
              <div style="font-weight: 600; color: #e6e9ed;">${metric(reading.spo2 ?? pulseFallback.spo2, '%')}${reading.spo2 == null ? ' <small class="metric-fallback"></small>' : ''}</div>
              <div>${metric(reading.heartRate ?? pulseFallback.heartRate, ' bpm', 0)}${reading.heartRate == null ? ' <small class="metric-fallback">Fallback</small>' : ''}</div>
            </div>
            <div style="background: #191e24; padding: 4px 6px; border-radius: 6px;">
              <span style="color: #a8b1bc; font-size: 10px;">MQ sensor (raw)</span>
              <div style="font-weight: 600; color: #e6e9ed;">${metric(reading.mqVoltage, ' V', 3)}</div>
            </div>
            <div style="background: #191e24; padding: 4px 6px; border-radius: 6px;">
              <span style="color: #a8b1bc; font-size: 10px;">O2 Udara</span>
              <div style="font-weight: 600; color: #e6e9ed;">${metric(reading.o2Env, '%', 2)}</div>
            </div>
            <div style="background: #191e24; padding: 4px 6px; border-radius: 6px;">
              <span style="color: #a8b1bc; font-size: 10px;">GPS / Satelit</span>
              <div style="font-weight: 600; color: #e6e9ed;">${reading.locationMode} / ${reading.satellites ?? 'N/A'}</div>
            </div>
          </div>

          <div style="display: flex; justify-content: space-between; font-size: 10px; color: #a8b1bc; margin-bottom: 8px; border-top: 1px solid #191e24; padding-top: 4px;">
            <span>LoRa RSSI: ${metric(reading.rssi, ' dBm', 0)} (SNR ${metric(reading.snr)})</span>
            <span>${formatTimeRelative(device.lastSeenAt)}</span>
          </div>

          <button id="btn-detail-${escapeHtml(device.deviceId)}" style="width: 100%; padding: 6px; background: #2a323c; color: #e6e9ed; border: 1px solid #343c46; border-radius: 6px; font-size: 11px; font-weight: 600; cursor: pointer; text-align: center;">
            Lihat detail dan grafik
          </button>
        </div>
      `;

      marker.bindPopup(popupHtml, {
        className: 'dark-leaflet-popup',
      });

      marker.on('popupopen', () => {
        const btn = document.getElementById(`btn-detail-${device.deviceId}`);
        if (btn) {
          btn.onclick = () => {
            onSelectDevice(device.deviceId);
          };
        }
      });

      markersGroup.addLayer(marker);
    });

    if (bounds.length > 0 && !selectedDeviceId) {
      map.fitBounds(bounds, { padding: [40, 40], maxZoom: 16 });
    }
  }, [devices, onSelectDevice, selectedDeviceId]);

  const handleFitAll = () => {
    if (!mapInstanceRef.current) return;
    const bounds: L.LatLngTuple[] = [];
    devices.forEach((d) => {
      if (hasGps(d.lastReading)) {
        bounds.push([d.lastReading.latitude, d.lastReading.longitude]);
      }
    });
    if (bounds.length > 0) {
      mapInstanceRef.current.fitBounds(bounds, { padding: [40, 40], maxZoom: 16 });
    }
  };

  return (
    <div className="relative w-full h-[600px] rounded-lg overflow-hidden border border-line ">
      <div className="absolute bottom-4 left-4 right-4 z-10 bg-inset text-xs text-muted p-3 rounded-lg">Peta hanya menampilkan GPS valid. {devices.filter(d => !hasGps(d.lastReading)).length} perangkat tanpa fix GPS pada paket terakhir. Proximity BLE tersedia pada kartu personel.</div>
      {/* Map Element */}
      <div ref={mapContainerRef} className="w-full h-full z-0 bg-inset" />

      {/* Floating Map Legend & Controls */}
      <div className="absolute top-4 right-4 z-10 flex flex-col items-end space-y-2 pointer-events-auto">
        <button
          onClick={handleFitAll}
          className="flex items-center space-x-1.5 px-3 py-1.5 bg-inset hover:bg-panel text-ink border border-line rounded-lg text-xs font-semibold   transition"
        >
          <Maximize2 className="w-3.5 h-3.5" />
          <span>Fokus Semua Node</span>
        </button>

        {/* Legend */}
        <div className="bg-inset border border-line p-3 rounded-lg   text-xs text-muted">
          <div className="font-semibold text-ink mb-2 flex items-center space-x-1.5">
            <Layers className="w-3.5 h-3.5 text-accent" />
            <span>Status Node</span>
          </div>
          <div className="space-y-1.5">
            <div className="flex items-center space-x-2">
              <span className="w-3 h-3 rounded-full bg-positive/15  -500/50" />
              <span>Normal (Aman)</span>
            </div>
            <div className="flex items-center space-x-2">
              <span className="w-3 h-3 rounded-full bg-warning/15" />
              <span>Peringatan (Warning)</span>
            </div>
            <div className="flex items-center space-x-2">
              <span className="w-3 h-3 rounded-full bg-danger/15  -500/50" />
              <span>Kritis (Bahaya)</span>
            </div>
            <div className="flex items-center space-x-2">
              <span className="w-3 h-3 rounded-full bg-control" />
              <span>Offline (&gt;60s)</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
