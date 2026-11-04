import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const SAMPLE_NODES = [
  {
    deviceId: 'ESP32_A1B2C3D4E5F1',
    name: 'Rescuer 01 - Alfa (Lead Operative)',
    baseLat: -6.175392,
    baseLng: 106.827153,
    status: 'normal',
  },
  {
    deviceId: 'ESP32_A1B2C3D4E5F2',
    name: 'Rescuer 02 - Bravo (Hazmat / Breacher)',
    baseLat: -6.182410,
    baseLng: 106.834190,
    status: 'spo2_drop',
  },
  {
    deviceId: 'ESP32_A1B2C3D4E5F3',
    name: 'Rescuer 03 - Charlie (Underground / Speleo)',
    baseLat: -6.170200,
    baseLng: 106.820100,
    status: 'co2_spike',
  },
  {
    deviceId: 'ESP32_A1B2C3D4E5F4',
    name: 'Rescuer 04 - Delta (Field Medic & Tech)',
    baseLat: -6.168500,
    baseLng: 106.832200,
    status: 'normal',
  },
  {
    deviceId: 'ESP32_A1B2C3D4E5F5',
    name: 'Rescuer 05 - Echo (Perimeter Scout)',
    baseLat: -6.185200,
    baseLng: 106.821900,
    status: 'offline_candidate',
  },
];

async function seed() {
  console.log('🌱 Memulai proses seeding database telemetri...');

  // Bersihkan data lama jika perlu
  await prisma.alert.deleteMany();
  await prisma.reading.deleteMany();
  await prisma.device.deleteMany();

  const now = Date.now();

  for (const node of SAMPLE_NODES) {
    const isOfflineNode = node.status === 'offline_candidate';
    const lastSeenOffset = isOfflineNode ? 120 * 1000 : 5 * 1000; // 2 menit lalu vs 5 detik lalu
    const lastSeenDate = new Date(now - lastSeenOffset);

    const device = await prisma.device.create({
      data: {
        deviceId: node.deviceId,
        name: node.name,
        lastSeenAt: lastSeenDate,
        lastRssi: -75 - Math.floor(Math.random() * 20),
        lastSnr: Number((7 + Math.random() * 5).toFixed(1)),
      },
    });

    console.log(`✅ Perangkat terdaftar: ${device.deviceId} - ${device.name}`);

    // Buat riwayat pembacaan selama 2 jam terakhir (24 titik per perangkat, interval 5 menit)
    const totalPoints = 24;
    for (let i = totalPoints; i >= 0; i--) {
      const recordTime = new Date(now - i * 5 * 60 * 1000 - (isOfflineNode ? 60000 : 0));
      const latWander = node.baseLat + (Math.sin(i / 3) * 0.001) + (Math.random() - 0.5) * 0.0005;
      const lngWander = node.baseLng + (Math.cos(i / 3) * 0.001) + (Math.random() - 0.5) * 0.0005;

      let spo2 = 97.0 + Math.sin(i) * 1.5;
      let heartRate = Math.round(74 + Math.cos(i) * 10);
      let o2Env = 20.9 + (Math.random() - 0.5) * 0.3;
      let co2 = 580 + Math.round(Math.sin(i) * 80);
      let temp = 29.0 + Math.sin(i / 2) * 2;
      let hum = 65.0 + Math.cos(i / 2) * 5;

      // Variasi skenario per node
      if (node.status === 'spo2_drop' && i <= 3) {
        spo2 = 88.5; // Kritis di 3 titik terakhir
        heartRate = 112;
      }
      if (node.status === 'co2_spike' && i <= 4) {
        co2 = 1450; // Peringatan CO2
        o2Env = 19.8;
      }

      await prisma.reading.create({
        data: {
          deviceId: node.deviceId,
          spo2: Number(spo2.toFixed(1)),
          heartRate,
          o2Env: Number(o2Env.toFixed(2)),
          co2,
          temperature: Number(temp.toFixed(1)),
          humidity: Number(hum.toFixed(1)),
          latitude: Number(latWander.toFixed(6)),
          longitude: Number(lngWander.toFixed(6)),
          rssi: -72 - Math.floor(Math.random() * 15),
          snr: Number((8 + Math.random() * 4).toFixed(1)),
          recordedAt: recordTime,
        },
      });
    }

    // Tambahkan alert sampel untuk pengujian
    if (node.status === 'spo2_drop') {
      await prisma.alert.create({
        data: {
          deviceId: node.deviceId,
          type: 'SPO2_CRITICAL',
          severity: 'critical',
          message: 'Tingkat SpO2 kritis (88.5%) di bawah batas aman 90.0%. Bahaya hipoksia segera!',
          value: 88.5,
          acknowledged: false,
          createdAt: new Date(now - 10 * 60 * 1000),
        },
      });
    }

    if (node.status === 'co2_spike') {
      await prisma.alert.create({
        data: {
          deviceId: node.deviceId,
          type: 'CO2_WARNING',
          severity: 'warning',
          message: 'Konsentrasi CO2 tinggi (1450 ppm) melampaui ambang normal 1000 ppm. Periksa ventilasi.',
          value: 1450,
          acknowledged: true,
          createdAt: new Date(now - 25 * 60 * 1000),
        },
      });
    }

    if (isOfflineNode) {
      await prisma.alert.create({
        data: {
          deviceId: node.deviceId,
          type: 'NODE_OFFLINE',
          severity: 'warning',
          message: `Node ${node.name} tidak mengirim telemetri selama lebih dari 120 detik. Periksa daya atau sinyal LoRa.`,
          value: 120,
          acknowledged: false,
          createdAt: new Date(now - 1 * 60 * 1000),
        },
      });
    }
  }

  const countDev = await prisma.device.count();
  const countRead = await prisma.reading.count();
  const countAlert = await prisma.alert.count();

  console.log(`\n🎉 Seeding selesai dengan sukses!`);
  console.log(`📊 Total Perangkat: ${countDev}`);
  console.log(`📊 Total Pembacaan: ${countRead}`);
  console.log(`📊 Total Peringatan: ${countAlert}`);

  await prisma.$disconnect();
}

seed().catch(async (e) => {
  console.error('Seeding error:', e);
  await prisma.$disconnect();
  process.exit(1);
});
