import React from 'react';
import { Activity } from 'lucide-react';
import type { MqDeviation } from '../types/telemetry.ts';

export function MqDeviationNotice({ deviation, deviceName, onSelect }: {
  deviation: MqDeviation;
  deviceName?: string;
  onSelect?: () => void;
}) {
  const change = (deviation.volts - deviation.baselineVolts).toFixed(3);
  return <div className="oxygen-trend-notice" role="status">
    <Activity size={19} aria-hidden="true" />
    <div className="min-w-0">
      <p className="oxygen-trend-title">MQ di atas baseline{deviceName ? ` · ${deviceName}` : ''}</p>
      <p><strong>{deviation.volts.toFixed(3)} V</strong> (+{change} V dari baseline {deviation.baselineVolts.toFixed(3)} V).
        {' '}Pada atau di atas {deviation.thresholdVolts.toFixed(2)} V selama minimal {deviation.durationSec} detik.</p>
      <p className="oxygen-trend-context">Perubahan tegangan sensor MQ.</p>
    </div>
    {onSelect && <button className="text-button" onClick={onSelect}>Lihat detail</button>}
  </div>;
}
