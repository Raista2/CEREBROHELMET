import React from 'react';
import { ALERT_CONFIG, MQ_NOTICE_CONFIG as mq, OXYGEN_TREND_CONFIG as trend } from '../config/alertConfig.ts';
export const SettingsView = () => <div className="settings-view space-y-5 text-sm">
  <div className="bg-panel border border-accent/20 rounded-lg p-6 space-y-3">
    <h2 className="text-xl font-semibold text-accent">Koneksi ESP32 Rescuer</h2>
    <p>Rescuer PCB → LoRa 433 MHz → ESP32 gateway → dashboard.</p>
    <p className="text-muted">Gateway: firmware/gateway/gateway.ino. Atur WiFi, alamat IP komputer server, dan API key yang sama dengan INGEST_API_KEY di .env.</p>
    <p className="font-mono text-accent break-all">POST {window.location.origin}/api/ingest</p>
    <p className="text-muted">Gunakan IP LAN komputer di gateway; localhost merujuk ke gateway itu sendiri. Header: Content-Type: application/json dan x-api-key.</p>
    <p className="text-muted">Radio: 433 MHz · SF7 · BW125 kHz · CR4/5 · sync 0x12 · CRC mati (sesuai sketch ESP).</p>
  </div>
  <div className="bg-panel border border-line rounded-lg p-6 space-y-3">
    <h3 className="font-semibold">Status dan sensor</h3>
    <p>Telemetri dikirim setiap 5 detik. Perangkat offline setelah 60 detik tanpa paket diterima server.</p>
    <p>N/A berarti pembacaan tidak tersedia, sensor belum siap, atau jari tidak terdeteksi. Data terakhir pada perangkat offline tetap merupakan riwayat.</p>
    <p>Peta hanya menampilkan GPS dengan fix valid. BLE NEAR / MEDIUM / FAR / LOST ditampilkan pada kartu personel.</p>
    <p className="text-muted">CO2, suhu, dan kelembapan tidak dikirim oleh sketch ini. MQ adalah tegangan mentah.</p>
    <p className="text-muted">MQ di atas baseline muncul saat tegangan bertahan pada atau di atas {mq.thresholdVolts.toFixed(2)} V selama minimal {mq.durationSec} detik. Baseline pengukuran adalah {mq.baselineVolts.toFixed(3)} V.</p>
    <p className="text-muted">Peringatan: SpO2 ≤94% / &lt;90%, O2 udara ≤{ALERT_CONFIG.o2EnvCritical}%. Pembacaan kosong tidak memicu alert fisiologis. Cooldown 5 menit.</p>
    <p className="text-muted">Peringatan dini O2: minimal {trend.minSamples} pembacaan selama {trend.minSpanSec} detik dengan tren turun konsisten, O2 di atas {ALERT_CONFIG.o2EnvCritical}% hingga {ALERT_CONFIG.o2EnvCritical + trend.nearThresholdMargin}%, dan diproyeksikan mencapai ambang dalam {trend.horizonSec} detik. Notice otomatis hilang saat tren pulih atau data tidak lagi segar. Ini estimasi tren, bukan jaminan keselamatan.</p>
  </div>
  <div className="bg-panel border border-line rounded-lg p-6 space-y-3">
    <h3 className="font-semibold">Uji tanpa hardware</h3>
    <p>Jalankan <code>npm run simulate -- 5 2</code> dari terminal untuk 5 siklus setiap 2 detik. Data uji memakai ID RESCUE-TEST-* agar terpisah dari personel fisik.</p>
    <p className="text-muted">Petunjuk lengkap: README.md dan ESP Code/README_ESP32_BLE_Test.txt.</p>
  </div>
</div>;
