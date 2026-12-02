import React from 'react';
import { TrendingDown } from 'lucide-react';
import type { OxygenPrediction } from '../types/telemetry.ts';

export function OxygenTrendNotice({ prediction, deviceName, onSelect }: {
  prediction: OxygenPrediction;
  deviceName?: string;
  onSelect?: () => void;
}) {
  const seconds = Math.max(5, Math.round(prediction.estimatedSecondsToThreshold / 5) * 5);
  return <div className="oxygen-trend-notice" role="status">
    <TrendingDown size={19} aria-hidden="true" />
    <div className="min-w-0">
      <p className="oxygen-trend-title">Peringatan dini O2{deviceName ? ` · ${deviceName}` : ''}</p>
      <p>O2 {prediction.currentO2.toFixed(2)}%, turun {Math.abs(prediction.slopePerMinute).toFixed(2)} poin persentase/menit.
        {' '}Diperkirakan mencapai {prediction.threshold}% dalam sekitar <strong>{seconds} detik</strong> dari pembacaan terakhir jika tren berlanjut.</p>
      <p className="oxygen-trend-context">Estimasi berdasarkan tren terbaru; bukan kepastian kondisi berikutnya.</p>
    </div>
    {onSelect && <button className="text-button" onClick={onSelect}>Lihat detail</button>}
  </div>;
}
