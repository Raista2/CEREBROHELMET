> Current sensor-board setup: use [gateway/gateway.ino](gateway/gateway.ino) and follow [gateway/README.md](gateway/README.md). The CSV node, CO2 and other sensor examples below are legacy firmware documentation.

# Dokumentasi Firmware ESP32 & Modul LoRa

Folder ini berisi sketch Arduino IDE / PlatformIO untuk arsitektur telemetri multi-node ESP32 dan LoRa.

---

## 1. Arsitektur Komunikasi

```
[Node ESP32 #1] (MAX30102, O2, CO2, Temp, Hum, GPS) ---\
[Node ESP32 #2] (MAX30102, O2, CO2, Temp, Hum, GPS) ----+==> [LoRa 915/433MHz] ==> [ESP32 Gateway] ==> [WiFi / HTTP POST] ==> [Backend /api/ingest]
[Node ESP32 #N] (MAX30102, O2, CO2, Temp, Hum, GPS) ---/
```

- **Format Paket LoRa (Node -> Gateway)**: CSV Kompak  
  `[DEVICE_ID],[SPO2],[HR],[O2_ENV],[CO2],[TEMP],[HUM],[LAT],[LNG],[SEQ]`  
  *Contoh*: `ESP32_A1B2C3D4E5F6,97.5,78,20.9,650,29.5,65.2,-6.208800,106.845600,104` (Ukuran ~65 byte, ramah airtime LoRa).
- **Format Payload Backend (Gateway -> /api/ingest)**: JSON
  ```json
  {
    "device_id": "ESP32_A1B2C3D4E5F6",
    "spo2": 97.5,
    "heart_rate": 78,
    "o2_env": 20.9,
    "co2": 650,
    "temperature": 29.5,
    "humidity": 65.2,
    "lat": -6.208800,
    "lng": 106.845600,
    "rssi": -78,
    "snr": 9.2,
    "timestamp": 1760000000
  }
  ```

---

## 2. Tabel Wiring Pin ESP32 Node & Gateway

### A. Modul LoRa SX1276 / RA-02 (SPI VSPI)
| Modul LoRa (SX1276) | Pin ESP32 Node | Pin ESP32 Gateway | Keterangan |
|---|---|---|---|
| **VCC** | 3.3V | 3.3V | Wajib tegangan stabil 3.3V (jangan 5V!) |
| **GND** | GND | GND | Ground bersama |
| **SCK** | GPIO 18 | GPIO 18 | SPI Clock |
| **MISO** | GPIO 19 | GPIO 19 | SPI Master In Slave Out |
| **MOSI** | GPIO 23 | GPIO 23 | SPI Master Out Slave In |
| **NSS / CS** | GPIO 5 | GPIO 5 | Chip Select |
| **RST** | GPIO 14 | GPIO 14 | Reset pin |
| **DIO0** | GPIO 2 | GPIO 2 | Interrupt packet ready |

### B. Sensor Oksimetri MAX30102 (I2C)
| MAX30102 Pin | Pin ESP32 Node | Keterangan |
|---|---|---|
| **VIN** | 3.3V atau 5V | Tergantung modul breakout (dilengkapi LDO 3.3V) |
| **GND** | GND | Ground |
| **SDA** | GPIO 21 | I2C Data (gunakan pull-up resistor 4.7k jika kabel panjang) |
| **SCL** | GPIO 22 | I2C Clock |
| **INT** | - (Opsional) | Polling mode digunakan secara default |

### C. Modul GPS NEO-6M (UART Hardware Serial 2)
| NEO-6M Pin | Pin ESP32 Node | Keterangan |
|---|---|---|
| **VCC** | 5V atau 3.3V | Catu daya modul GPS |
| **GND** | GND | Ground |
| **TX** | GPIO 16 (RX2) | Data NMEA dari GPS ke ESP32 |
| **RX** | GPIO 17 (TX2) | Konfigurasi dari ESP32 ke GPS (opsional) |

### D. Sensor CO2 NDIR MH-Z19B (UART Hardware Serial 1)
| MH-Z19B Pin | Pin ESP32 Node | Keterangan |
|---|---|---|
| **Vin** | 5V | Pemanas NDIR membutuhkan daya 5V |
| **GND** | GND | Ground |
| **TX** | GPIO 26 (RX1) | Output UART dari sensor |
| **RX** | GPIO 27 (TX1) | Perintah baca dari ESP32 |

### E. Sensor O2 Lingkungan (Analog Elektrokimia)
| Sensor O2 Pin | Pin ESP32 Node | Keterangan |
|---|---|---|
| **VCC** | 3.3V / 5V | Sesuai tipe modul |
| **GND** | GND | Ground |
| **AOUT** | GPIO 34 (ADC1_CH6) | Pin input ADC (hanya input, minim noise) |

---

## 3. Penyesuaian Sensor Khusus (O2 & CO2)

### A. Sensor O2 Lingkungan
Pada sketch `firmware/node/node.ino` fungsi `readAmbientO2()`:
- **Tipe Analog (ME2-O2 / Grove O2)**: Menggunakan pembagian tegangan dari ADC 0-3.3V. Formula kalibrasi default:
  ```cpp
  float voltage = (analogRead(34) / 4095.0) * 3.3;
  float o2Percent = (voltage / 2.0) * 20.9;
  ```
- **Tipe I2C (DFRobot Gravity I2C Oxygen Sensor)**: Ganti dengan library resmi `DFRobot_OxygenSensor.h`:
  ```cpp
  DFRobot_OxygenSensor Oxygen;
  Oxygen.begin(Oxygen_IICAddress);
  float o2Percent = Oxygen.ReadOxygenData(COLLECT_NUMBER);
  ```

### B. Sensor CO2
Pada sketch `firmware/node/node.ino` fungsi `readCO2()`:
- **Tipe UART (Winsen MH-Z19B)**: Protokol byte command standar `0xFF, 0x01, 0x86, 0x00...` sudah diterapkan.
- **Tipe I2C (Sensirion SCD30 / SCD40)**: Ganti dengan library `SparkFun_SCD30_Arduino_Library.h`:
  ```cpp
  SCD30 airSensor;
  airSensor.begin();
  int co2 = airSensor.getCO2();
  ```

---

## 4. Daftar Library Arduino yang Diperlukan

Pasang library berikut melalui **Arduino Library Manager**:
1. `LoRa` oleh Sandeep Mistry (v0.8.0+)
2. `SparkFun MAX3010x Pulse and Proximity Sensor Library` oleh SparkFun
3. `TinyGPSPlus` oleh Mikal Hart
4. `ArduinoJson` oleh Benoit Blanchon (v6.21.0+)
5. `WiFi` dan `HTTPClient` (sudah terpasang bawaan ESP32 Core)
