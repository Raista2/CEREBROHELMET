/*
  ESP32 integrated telemetry + BLE teammate proximity
  ----------------------------------------------------
  Tested concept: this version is adapted from your previously working sketch,
  but BLE operation on your particular PCB still requires hardware testing.

  Flash full sketch on rescuer A's ESP32 PCB; use companion BLE beacon sketch
  on the spare ESP32 (rescuer B). Change NODE_ID to a unique A..Z on each
  *full* rescuer board.

  GPS coordinates (when valid) have priority; otherwise nearest teammates
  are shown as RSSI-based NEAR / MEDIUM / FAR groups, NOT meter distances.
  Never use BLE RSSI alone for safety-critical rescue navigation.

  IMPORTANT: The AO-02 baseline is calibrated at EACH BOOT. Power up only
  while the sensor is exposed to known fresh air, not oxygen-deficient air.
  Power the LoRa SX1278 at 3.3V and attach a matching 433MHz antenna.
*/

#include <Arduino.h>
#include <Wire.h>
#include <SPI.h>

#include <Adafruit_ADS1X15.h>

#include <MAX30105.h>
#include <spo2_algorithm.h>

#include <TinyGPSPlus.h>
#include <LoRa.h>
#include <NimBLEDevice.h>  // Install "NimBLE-Arduino" by h2zero, version 2.x
#include <string>
#include <cstring>

#include <math.h>

// ======================================================
// PIN DEFINITIONS
// ======================================================

// I2C
#define SDA_PIN 21
#define SCL_PIN 22

// GPS
#define GPS_RX_PIN 16
#define GPS_TX_PIN 17

// LoRa RA-02 / SX1278
#define LORA_SCK   18
#define LORA_MISO  19
#define LORA_MOSI  23
#define LORA_CS     5
#define LORA_RST   14
#define LORA_DIO0   2

// ======================================================
// CONFIGURATION
// ======================================================

#define ADS_ADDRESS 0x48
#define MAX_ADDRESS 0x57

// RA-02 SX1278 = 433 MHz
#define LORA_FREQ 433E6

// Normal atmospheric oxygen
#define NORMAL_AIR_O2 20.9f

// Adjust later if your raw IR values show this is inappropriate
#define FINGER_IR_THRESHOLD 10000

// Each rescuer uses a DIFFERENT letter: A, B, C, ...
// On this PCB we use A. The companion bare ESP32 beacon uses B.
#define NODE_ID 'A'

// Experimental RSSI boundaries; NOT distances in meters.
#define RSSI_NEAR_DBM       -60
#define RSSI_MEDIUM_DBM     -75
#define BLE_LOST_AFTER_MS   10000UL
#define MAX_BLE_PEERS       4


// ======================================================
// OBJECTS
// ======================================================

Adafruit_ADS1115 ads;
MAX30105 maxSensor;

TinyGPSPlus gps;
HardwareSerial gpsSerial(2);

// ======================================================
// HARDWARE STATUS
// ======================================================

bool adsOK = false;
bool maxOK = false;
bool loraOK = false;
bool bleOK  = false;

// Updated from the NimBLE callback, which can run on another FreeRTOS task.
struct BLEPeer {
  char id;                // 'B', 'C', etc. 0 means empty slot
  float filteredRSSI;     // smoothed dBm; higher (less negative) = stronger
  uint32_t lastSeenMs;
};

BLEPeer blePeers[MAX_BLE_PEERS] = {};
portMUX_TYPE blePeerMux = portMUX_INITIALIZER_UNLOCKED;
NimBLEScan* bleScanner = nullptr;

const char* proximityName(float rssi) {
  if (rssi >= RSSI_NEAR_DBM) return "NEAR";
  if (rssi >= RSSI_MEDIUM_DBM) return "MEDIUM";
  return "FAR";
}

bool peerIsFresh(const BLEPeer &p, uint32_t now) {
  return p.id != 0 && (uint32_t)(now - p.lastSeenMs) <= BLE_LOST_AFTER_MS;
}

void copyBLEPeers(BLEPeer out[MAX_BLE_PEERS]) {
  portENTER_CRITICAL(&blePeerMux);
  memcpy(out, blePeers, sizeof(blePeers));
  portEXIT_CRITICAL(&blePeerMux);
}

class RescuerScanCallbacks : public NimBLEScanCallbacks {
  void onResult(const NimBLEAdvertisedDevice* dev) override {
    // Only process our own beacons, e.g. RESCUE-A / RESCUE-B.
    std::string name = dev->getName();
    if (name.size() != 8 || name.compare(0, 7, "RESCUE-") != 0) return;

    char id = name[7];
    if (id < 'A' || id > 'Z' || id == NODE_ID) return;

    int rssi = dev->getRSSI();
    uint32_t now = millis();

    portENTER_CRITICAL(&blePeerMux);
    int slot = -1;
    int vacant = -1;
    for (int i = 0; i < MAX_BLE_PEERS; i++) {
      if (blePeers[i].id == id) slot = i;
      if (blePeers[i].id == 0 && vacant < 0) vacant = i;
    }
    if (slot < 0) slot = vacant;
    if (slot >= 0) {
      if (blePeers[slot].id == 0) {
        blePeers[slot].id = id;
        blePeers[slot].filteredRSSI = (float)rssi;
      } else {
        // EWMA smoothing. Do not interpret this as an exact distance.
        blePeers[slot].filteredRSSI =
          0.7f * blePeers[slot].filteredRSSI + 0.3f * (float)rssi;
      }
      blePeers[slot].lastSeenMs = now;
    }
    portEXIT_CRITICAL(&blePeerMux);
  }
} rescuerScanCallbacks;

void startBLE() {
  char bleName[12];
  snprintf(bleName, sizeof(bleName), "RESCUE-%c", NODE_ID);

  NimBLEDevice::init(bleName);
  NimBLEAdvertising* advertiser = NimBLEDevice::getAdvertising();
  advertiser->setName(bleName);   // Name appears in broadcast packet
  bool advertising = advertiser->start();

  bleScanner = NimBLEDevice::getScan();
  bleScanner->setScanCallbacks(&rescuerScanCallbacks, true); // Keep RSSI updating
  bleScanner->setActiveScan(false); // Passive is sufficient; name is advertised
  bleScanner->setInterval(100);
  bleScanner->setWindow(50);
  bleScanner->setMaxResults(0);  // Callback only; avoid a growing result list
  bool scanning = bleScanner->start(0); // Continuous, nonblocking
  bleOK = advertising && scanning;

  Serial.printf("[BLE] %s advertise=%d scan=%d\n",
                bleName, advertising ? 1 : 0, scanning ? 1 : 0);
}

// JSON fragment: {"B":"NEAR","C":"FAR","D":"LOST"}
// Returns true if at least one currently *fresh* teammate is visible.
bool formatBLEPeers(char* out, size_t capacity, uint32_t now) {
  BLEPeer snapshot[MAX_BLE_PEERS];
  copyBLEPeers(snapshot);

  size_t used = 0;
  out[0] = 0;
  int n = snprintf(out, capacity, "{");
  if (n < 0 || (size_t)n >= capacity) return false;
  used += (size_t)n;
  bool anyFresh = false;
  bool first = true;

  for (int i = 0; i < MAX_BLE_PEERS; i++) {
    if (!snapshot[i].id) continue;
    bool fresh = peerIsFresh(snapshot[i], now);
    if (fresh) anyFresh = true;
    const char* zone = fresh ? proximityName(snapshot[i].filteredRSSI) : "LOST";
    n = snprintf(out + used, capacity - used,
                 "%s\"%c\":\"%s\"", first ? "" : ",", snapshot[i].id, zone);
    if (n < 0 || (size_t)n >= capacity - used) break;
    used += (size_t)n;
    first = false;
  }
  snprintf(out + used, capacity - used, "}");
  return anyFresh;
}

void printBLE() {
  BLEPeer snapshot[MAX_BLE_PEERS];
  copyBLEPeers(snapshot);
  uint32_t now = millis();
  Serial.printf("[BLE] self=%c", NODE_ID);
  bool any = false;
  for (int i = 0; i < MAX_BLE_PEERS; i++) {
    if (!snapshot[i].id) continue;
    any = true;
    bool fresh = peerIsFresh(snapshot[i], now);
    Serial.printf(" | %c=%s", snapshot[i].id,
                  fresh ? proximityName(snapshot[i].filteredRSSI) : "LOST");
    if (fresh) Serial.printf(" (%.0f dBm)", snapshot[i].filteredRSSI);
  }
  if (!any) Serial.print(" | no teammates seen");
  Serial.println();
}

// ======================================================
// ADS1115 DATA
// ======================================================

float o2Voltage = NAN;
float o2AirBaseline = NAN;
float o2Percent = NAN;

float mqVoltage = NAN;
int16_t mqRaw = 0;

// ======================================================
// MAX30102 DATA
// ======================================================

float heartRate = NAN;
float spo2 = NAN;

bool fingerDetected = false;

uint32_t lastIR = 0;
uint32_t lastRed = 0;

// Maxim algorithm expects 100 samples
const uint16_t PPG_BUFFER_SIZE = 100;

uint32_t irRing[PPG_BUFFER_SIZE];
uint32_t redRing[PPG_BUFFER_SIZE];

uint32_t irLinear[PPG_BUFFER_SIZE];
uint32_t redLinear[PPG_BUFFER_SIZE];

uint16_t ppgCount = 0;
uint16_t ppgHead = 0;
uint16_t samplesSinceCalculation = 0;

// ======================================================
// GPS DATA
// ======================================================

double latitude = 0;
double longitude = 0;

float altitude = 0;
uint8_t satellites = 0;

bool gpsValid = false;

// ======================================================
// TIMERS
// ======================================================

uint32_t lastADSRead = 0;
uint32_t lastDebugPrint = 0;
uint32_t lastLoRaSend = 0;

uint32_t packetID = 0;


// ======================================================
// I2C SCANNER
// ======================================================

void scanI2C()
{
  Serial.println();
  Serial.println("=== I2C SCAN ===");

  int found = 0;

  for (uint8_t address = 1; address < 127; address++)
  {
    Wire.beginTransmission(address);

    if (Wire.endTransmission() == 0)
    {
      Serial.print("Found: 0x");

      if (address < 16)
        Serial.print("0");

      Serial.println(address, HEX);

      found++;
    }
  }

  if (found == 0)
    Serial.println("NO I2C DEVICES FOUND!");

  Serial.println("================");
}


// ======================================================
// O2 READING
// ======================================================

float readO2Voltage()
{
  /*
     First use a safe wide range.

     If voltage is small (<200mV), assume AO-02 is
     connected directly and switch to maximum sensitivity.
  */

  ads.setGain(GAIN_ONE);       // +/-4.096 V
  int16_t raw = ads.readADC_SingleEnded(0);

  float volts = ads.computeVolts(raw);

  // AO-02 directly normally gives only ~10mV
  if (fabs(volts) < 0.200f)
  {
    ads.setGain(GAIN_SIXTEEN); // +/-0.256 V

    raw = ads.readADC_SingleEnded(0);
    volts = ads.computeVolts(raw);
  }

  return volts;
}


// ======================================================
// O2 FREE-AIR CALIBRATION
// ======================================================

void calibrateO2()
{
  Serial.println();
  Serial.println("==========================================");
  Serial.println("O2 FREE-AIR CALIBRATION");
  Serial.println("Keep AO-02 exposed to normal room air.");
  Serial.println("Calibrating for 5 seconds...");
  Serial.println("==========================================");

  float sum = 0;
  int validSamples = 0;

  for (int i = 0; i < 50; i++)
  {
    float v = readO2Voltage();

    if (v > 0.0001f && v < 3.3f)
    {
      sum += v;
      validSamples++;
    }

    Serial.print(".");
    delay(100);
  }

  Serial.println();

  if (validSamples > 0)
  {
    o2AirBaseline = sum / validSamples;

    Serial.print("Free-air baseline = ");
    Serial.print(o2AirBaseline * 1000.0f, 3);
    Serial.println(" mV");

    Serial.println("This baseline is assigned to 20.9% O2.");
  }
  else
  {
    Serial.println("ERROR: Could not obtain O2 baseline!");
    o2AirBaseline = NAN;
  }

  Serial.println();
}


// ======================================================
// ADS1115
// ======================================================

void readADS()
{
  // -------------------------------
  // AO-02
  // -------------------------------

  o2Voltage = readO2Voltage();

  if (!isnan(o2AirBaseline) &&
      o2AirBaseline > 0.0001f)
  {
    o2Percent =
      (o2Voltage / o2AirBaseline)
      * NORMAL_AIR_O2;

    if (o2Percent < 0)
      o2Percent = 0;

    if (o2Percent > 100)
      o2Percent = 100;
  }
  else
  {
    o2Percent = NAN;
  }

  // -------------------------------
  // MQ sensor
  // -------------------------------

  ads.setGain(GAIN_ONE);

  mqRaw = ads.readADC_SingleEnded(1);
  mqVoltage = ads.computeVolts(mqRaw);
}


// ======================================================
// MAX30102
// ======================================================

void resetPPG()
{
  ppgCount = 0;
  ppgHead = 0;
  samplesSinceCalculation = 0;

  heartRate = NAN;
  spo2 = NAN;
}


void processMAX30102()
{
  if (!maxOK)
    return;

  // Pull new samples from MAX30102 FIFO
  maxSensor.check();

  while (maxSensor.available())
  {
    uint32_t red = maxSensor.getFIFORed();
    uint32_t ir  = maxSensor.getFIFOIR();

    maxSensor.nextSample();

    lastRed = red;
    lastIR = ir;

    // Finger detection
    fingerDetected =
      (ir > FINGER_IR_THRESHOLD);

    if (!fingerDetected)
    {
      resetPPG();
      continue;
    }

    // Add sample to circular buffer
    irRing[ppgHead] = ir;
    redRing[ppgHead] = red;

    ppgHead++;

    if (ppgHead >= PPG_BUFFER_SIZE)
      ppgHead = 0;

    if (ppgCount < PPG_BUFFER_SIZE)
      ppgCount++;

    samplesSinceCalculation++;

    // Need full 100-sample window
    if (ppgCount == PPG_BUFFER_SIZE &&
        samplesSinceCalculation >= 25)
    {
      // Convert circular buffer to chronological buffer
      for (int i = 0; i < PPG_BUFFER_SIZE; i++)
      {
        uint16_t index =
          (ppgHead + i) % PPG_BUFFER_SIZE;

        irLinear[i] = irRing[index];
        redLinear[i] = redRing[index];
      }

      int32_t calculatedSpO2 = 0;
      int32_t calculatedHR = 0;

      int8_t spo2Valid = 0;
      int8_t hrValid = 0;

      maxim_heart_rate_and_oxygen_saturation(
        irLinear,
        PPG_BUFFER_SIZE,
        redLinear,
        &calculatedSpO2,
        &spo2Valid,
        &calculatedHR,
        &hrValid
      );

      if (hrValid &&
          calculatedHR >= 30 &&
          calculatedHR <= 220)
      {
        heartRate = calculatedHR;
      }
      else
      {
        heartRate = NAN;
      }

      if (spo2Valid &&
          calculatedSpO2 >= 70 &&
          calculatedSpO2 <= 100)
      {
        spo2 = calculatedSpO2;
      }
      else
      {
        spo2 = NAN;
      }

      samplesSinceCalculation = 0;
    }
  }
}


// ======================================================
// GPS
// ======================================================

void processGPS()
{
  while (gpsSerial.available())
  {
    gps.encode(gpsSerial.read());
  }

  if (gps.location.isValid() &&
      gps.location.age() < 5000)
  {
    latitude = gps.location.lat();
    longitude = gps.location.lng();

    altitude =
      gps.altitude.isValid()
      ? gps.altitude.meters()
      : 0;

    satellites =
      gps.satellites.isValid()
      ? gps.satellites.value()
      : 0;

    gpsValid = true;
  }
  else
  {
    gpsValid = false;
  }
}


// ======================================================
// SERIAL DEBUG
// ======================================================

void printDebug()
{
  Serial.println();
  Serial.println("========== SENSOR STATUS ==========");

  // MAX30102

  Serial.print("[MAX30102] RED=");
  Serial.print(lastRed);

  Serial.print(" IR=");
  Serial.print(lastIR);

  Serial.print(" Finger=");
  Serial.print(fingerDetected ? "YES" : "NO");

  Serial.print(" HR=");

  if (isnan(heartRate))
    Serial.print("INVALID");
  else
    Serial.print(heartRate, 1);

  Serial.print(" SpO2=");

  if (isnan(spo2))
    Serial.println("INVALID");
  else
  {
    Serial.print(spo2, 1);
    Serial.println("%");
  }


  // ADS1115

  Serial.print("[ADS1115] O2=");

  if (!isnan(o2Voltage))
  {
    Serial.print(o2Voltage * 1000.0f, 3);
    Serial.print(" mV");
  }
  else
  {
    Serial.print("INVALID");
  }

  Serial.print(" | O2%=");

  if (isnan(o2Percent))
    Serial.print("INVALID");
  else
  {
    Serial.print(o2Percent, 2);
    Serial.print("%");
  }

  Serial.print(" | MQ=");
  Serial.print(mqVoltage, 3);
  Serial.println(" V");


  // GPS

  Serial.print("[GPS] chars=");
  Serial.print(gps.charsProcessed());

  Serial.print(" sats=");
  Serial.print(gps.satellites.value());

  Serial.print(" fix=");
  Serial.print(gpsValid ? "YES" : "NO");

  if (gpsValid)
  {
    Serial.print(" lat=");
    Serial.print(latitude, 6);

    Serial.print(" lng=");
    Serial.print(longitude, 6);
  }

  Serial.println();

  printBLE();

  Serial.print("[LOC] ");
  BLEPeer bleSnapshot[MAX_BLE_PEERS];
  copyBLEPeers(bleSnapshot);
  bool peerNearby = false;
  for (int i = 0; i < MAX_BLE_PEERS; i++) {
    if (peerIsFresh(bleSnapshot[i], millis())) peerNearby = true;
  }
  Serial.println(gpsValid ? "GPS" : (peerNearby ? "BLE" : "NONE"));

  Serial.print("[LoRa] ");
  Serial.println(loraOK ? "READY" : "OFFLINE");

  Serial.println("===================================");
}


// ======================================================
// LORA TRANSMISSION
// ======================================================

void sendLoRa()
{
  if (!loraOK) return;

  packetID++;
  float txHR   = isnan(heartRate) ? -1.0f : heartRate;
  float txSpO2 = isnan(spo2) ? -1.0f : spo2;
  float txO2   = isnan(o2Percent) ? -1.0f : o2Percent;
  float txO2mV = isnan(o2Voltage) ? -1.0f : o2Voltage * 1000.0f;

  float txMQ = isnan(mqVoltage) ? -1.0f : mqVoltage;

  char peersJson[100];
  bool haveFreshPeers = formatBLEPeers(peersJson, sizeof(peersJson), millis());
  const char* locMode = gpsValid ? "GPS" : (haveFreshPeers ? "BLE" : "NONE");
  // Do not send stale coordinates as if they were a fresh GPS fix.
  double txLat = gpsValid ? latitude : 0.0;
  double txLng = gpsValid ? longitude : 0.0;
  float txAlt = gpsValid ? altitude : 0.0f;

  // Keep the entire packet <= 255 LoRa payload bytes.
  char packet[250];
  int n = snprintf(packet, sizeof(packet),
    "{\"src\":\"%c\",\"id\":%lu,\"hr\":%.1f,\"spo2\":%.1f,"
    "\"finger\":%d,\"o2\":%.2f,\"o2mv\":%.3f,\"mq\":%.3f,"
    "\"lat\":%.6f,\"lng\":%.6f,\"alt\":%.1f,\"sat\":%u,"
    "\"gps\":%d,\"loc\":\"%s\",\"peers\":%s}",
    NODE_ID, (unsigned long)packetID, txHR, txSpO2,
    fingerDetected ? 1 : 0, txO2, txO2mV, txMQ,
    txLat, txLng, txAlt, satellites, gpsValid ? 1 : 0,
    locMode, peersJson
  );
  if (n < 0 || n >= (int)sizeof(packet)) {
    Serial.println("[LoRa] packet too large, NOT sent");
    return;
  }

  if (!LoRa.beginPacket()) {
    Serial.println("[LoRa] busy - packet skipped");
    return;
  }
  LoRa.print(packet);
  int result = LoRa.endPacket(); // Success here does not confirm reception

  Serial.printf("[LoRa TX #%lu] bytes=%d result=%d\n",
                (unsigned long)packetID, n, result);
  Serial.println(packet);
}

// ======================================================
// SETUP
// ======================================================

void setup()
{
  Serial.begin(115200);
  delay(1500);

  Serial.println();
  Serial.println("===================================");
  Serial.println(" ESP32 Integrated Sensor + BLE Proximity Test");
  Serial.println("===================================");

  // --------------------------------------------------
  // I2C
  // --------------------------------------------------

  Wire.begin(SDA_PIN, SCL_PIN);

  // Start conservative.
  // Individual sensors were already working at this rate.
  Wire.setClock(100000);

  scanI2C();

  // --------------------------------------------------
  // ADS1115
  // --------------------------------------------------

  if (ads.begin(ADS_ADDRESS, &Wire))
  {
    adsOK = true;
    Serial.println("[OK] ADS1115 found at 0x48");
  }
  else
  {
    Serial.println("[FAIL] ADS1115 NOT FOUND");
  }

  // --------------------------------------------------
  // MAX30102
  // --------------------------------------------------

  if (maxSensor.begin(
        Wire,
        I2C_SPEED_STANDARD,
        MAX_ADDRESS))
  {
    maxOK = true;

    // SparkFun/Maxim style configuration
    byte ledBrightness = 60;
    byte sampleAverage = 4;
    byte ledMode = 2;       // RED + IR
    int sampleRate = 100;
    int pulseWidth = 411;
    int adcRange = 4096;

    maxSensor.setup(
      ledBrightness,
      sampleAverage,
      ledMode,
      sampleRate,
      pulseWidth,
      adcRange
    );

    maxSensor.setPulseAmplitudeGreen(0);

    Serial.println("[OK] MAX30102 found at 0x57");
  }
  else
  {
    Serial.println("[FAIL] MAX30102 NOT FOUND");
  }

  // --------------------------------------------------
  // GPS
  // --------------------------------------------------

  gpsSerial.begin(
    9600,
    SERIAL_8N1,
    GPS_RX_PIN,
    GPS_TX_PIN
  );

  Serial.println("[OK] GPS UART started at 9600");

  // --------------------------------------------------
  // LoRa
  // --------------------------------------------------

  SPI.begin(
    LORA_SCK,
    LORA_MISO,
    LORA_MOSI,
    LORA_CS
  );

  LoRa.setPins(
    LORA_CS,
    LORA_RST,
    LORA_DIO0
  );

  if (LoRa.begin(LORA_FREQ))
  {
    LoRa.setTxPower(17);
    LoRa.setSpreadingFactor(7);
    LoRa.setSignalBandwidth(125E3);
    LoRa.setCodingRate4(5);
    LoRa.setSyncWord(0x12);

    loraOK = true;

    Serial.println("[OK] LoRa started at 433 MHz");
  }
  else
  {
    Serial.println("[FAIL] LoRa initialization failed");
  }

  // --------------------------------------------------
  // BLE proximity (advertise own ID + scan for others)
  // --------------------------------------------------
  startBLE();

  // --------------------------------------------------
  // O2 calibration
  // --------------------------------------------------

  if (adsOK)
    calibrateO2();

  Serial.println();
  Serial.println("SYSTEM RUNNING");
}


// ======================================================
// MAIN LOOP
// ======================================================

void loop()
{
  // These need servicing continuously
  processGPS();
  processMAX30102();

  uint32_t now = millis();

  // ADS1115 once per second
  if (adsOK &&
      now - lastADSRead >= 1000)
  {
    lastADSRead = now;
    readADS();
  }

  // Diagnostic output once per second
  if (now - lastDebugPrint >= 1000)
  {
    lastDebugPrint = now;
    printDebug();
  }

  // Restart BLE scanning if the controller stopped it.
  static uint32_t lastBleCheck = 0;
  if (bleScanner && now - lastBleCheck >= 5000) {
    lastBleCheck = now;
    if (!bleScanner->isScanning()) {
      Serial.println("[BLE] restarting scanner");
      bleScanner->start(0);
    }
  }

  // LoRa packet every 5 seconds
  if (now - lastLoRaSend >= 5000)
  {
    lastLoRaSend = now;
    sendLoRa();
  }

  delay(1);
}