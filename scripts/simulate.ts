import 'dotenv/config';

const cycles = Number(process.argv[2] ?? 5);
const interval = Number(process.argv[3] ?? 2);
if (!Number.isInteger(cycles) || cycles < 1 || !Number.isFinite(interval) || interval < 0) throw new Error('Usage: npm run simulate -- <cycles> <interval_seconds>');
if (!process.env.INGEST_API_KEY) throw new Error('Set INGEST_API_KEY in .env');
const url = process.env.API_URL ?? 'http://localhost:3000/api/ingest';
for (let i = 0; i < cycles; i++) {
  const payload = {
    // Clearly named test device; physical firmware src:A maps to RESCUE-A.
    device_id: 'RESCUE-TEST-A', id: i + 1, hr: 78, spo2: 98, finger: 1,
    o2: 20.9, o2mv: 10.5, mq: 0.42, gps: 0, loc: 'BLE', lat: 0, lng: 0,
    alt: 0, sat: 0, peers: { B: 'NEAR' }, rssi: -75, snr: 8.5,
  };
  const res = await fetch(url, { method: 'POST', headers: {
    'Content-Type': 'application/json', 'x-api-key': process.env.INGEST_API_KEY,
  }, body: JSON.stringify(payload) });
  console.log(`Cycle ${i + 1}: HTTP ${res.status}`, await res.text());
  if (!res.ok) process.exit(1);
  if (i < cycles - 1) await new Promise(resolve => setTimeout(resolve, interval * 1000));
}
