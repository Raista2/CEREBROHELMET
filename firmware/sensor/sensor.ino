/*
 * SENSOR TRANSMITTER - complete sensor + LoRa ESP32, without a BLE dependency.
 *
 * Upload this sketch to your friend's complete sensor board.
 * Your receiver-only board uses firmware/gateway/gateway.ino.
 * Based on the supplied working sensor sketch; sensor acquisition is preserved.
 *
 * ID: A -> RESCUE-A on the dashboard. Use unique A..Z IDs for more boards.
 * Serial commands 1-4 send a proximity demo, 0 resumes live sensor packets.
 * Radio: 433 MHz, SF7, BW 125 kHz, CR 4/5, sync 0x12, CRC off.
 * WiFi, server URL, API key and database settings belong to the receiver/server.
 *
 * Boot with the AO-02 in known fresh air: calibration assigns the boot
 * baseline to 20.9% oxygen. Sensor accuracy still needs hardware validation.
 */
#include <Arduino.h>
#include <Wire.h>
#include <SPI.h>

#include <Adafruit_ADS1X15.h>

#include <MAX30105.h>
#include <spo2_algorithm.h>

#include <TinyGPSPlus.h>
#include <LoRa.h>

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

// Unique identity for each complete sensor board.
#define NODE_ID 'A'

// Normal atmospheric oxygen
#define NORMAL_AIR_O2 20.9f

// Adjust later if your raw IR values show this is inappropriate
#define FINGER_IR_THRESHOLD 10000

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

  Serial.print("[LoRa] ");
  Serial.println(loraOK ? "READY" : "OFFLINE");

  Serial.println("===================================");
}


// ======================================================
// LORA TRANSMISSION
// ======================================================

const char* proximityDemoZone = nullptr;

void printProximityControls()
{
  Serial.println("[PROX] 1=NEAR  2=MEDIUM  3=FAR  4=LOST  0=live sensors  ?=help");
}

void readProximityCommand()
{
  while (Serial.available()) {
    const int command = Serial.read();
    if (command >= '1' && command <= '4') {
      const char* const zones[] = {"NEAR", "MEDIUM", "FAR", "LOST"};
      proximityDemoZone = zones[command - '1'];
      Serial.printf("[PROX] Demo: %s. Applies to the next packet.\n", proximityDemoZone);
    } else if (command == '0') {
      proximityDemoZone = nullptr;
      Serial.println("[PROX] Live sensor packets resumed.");
    } else if (command == '?') {
      printProximityControls();
    }
  }
}

int formatProximityDemo(char* packet, size_t capacity)
{
  const char peerId = NODE_ID == 'B' ? 'C' : 'B';
  return snprintf(packet, capacity,
    "{\"device_id\":\"DEMO-PROX-%c\",\"id\":%lu,\"gps\":0,\"peers\":{\"%c\":\"%s\"}}",
    NODE_ID, static_cast<unsigned long>(packetID), peerId, proximityDemoZone);
}

void sendLoRa()
{
  if (!loraOK) return;

  packetID++;

  // The server treats -1 as an unavailable measurement.
  const float txHR = isfinite(heartRate) ? heartRate : -1.0f;
  const float txSpO2 = isfinite(spo2) ? spo2 : -1.0f;
  const float txO2 = isfinite(o2Percent) ? o2Percent : -1.0f;
  const float txO2mV = isfinite(o2Voltage) ? o2Voltage * 1000.0f : -1.0f;
  const float txMQ = isfinite(mqVoltage) ? mqVoltage : -1.0f;

  // Never publish stale coordinates as a current GPS fix.
  const double txLat = gpsValid ? latitude : 0.0;
  const double txLng = gpsValid ? longitude : 0.0;
  const float txAlt = gpsValid ? altitude : 0.0f;

  // At most 255 payload bytes plus the terminating null.
  char packet[256];
  const int length = proximityDemoZone ? formatProximityDemo(packet, sizeof(packet)) : snprintf(
    packet, sizeof(packet),
    "{\"src\":\"%c\",\"id\":%lu,\"hr\":%.1f,\"spo2\":%.1f,"
    "\"finger\":%d,\"o2\":%.2f,\"o2mv\":%.3f,\"mq\":%.3f,"
    "\"lat\":%.6f,\"lng\":%.6f,\"alt\":%.1f,\"sat\":%u,\"gps\":%d}",
    NODE_ID, static_cast<unsigned long>(packetID), txHR, txSpO2,
    fingerDetected ? 1 : 0, txO2, txO2mV, txMQ,
    txLat, txLng, txAlt, static_cast<unsigned>(satellites), gpsValid ? 1 : 0
  );

  if (length < 0 || length >= static_cast<int>(sizeof(packet))) {
    Serial.println("[LoRa] Packet too large; not sent");
    return;
  }
  if (!LoRa.beginPacket()) {
    Serial.println("[LoRa] Radio busy; packet skipped");
    return;
  }
  LoRa.print(packet);
  const int result = LoRa.endPacket();

  Serial.printf("\n[LoRa TX #%lu] bytes=%d result=%d\n",
                static_cast<unsigned long>(packetID), length, result);
  Serial.println(packet);
  // result=1 confirms local transmission, not reception by the gateway.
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
  Serial.println(" ESP32 Integrated Sensor Test");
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
    LoRa.disableCrc();

    loraOK = true;

    Serial.println("[OK] LoRa started at 433 MHz");
  }
  else
  {
    Serial.println("[FAIL] LoRa initialization failed");
  }

  // --------------------------------------------------
  // O2 calibration
  // --------------------------------------------------

  if (adsOK)
    calibrateO2();

  Serial.println();
  Serial.println("SYSTEM RUNNING");
  printProximityControls();
}


// ======================================================
// MAIN LOOP
// ======================================================

void loop()
{
  readProximityCommand();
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

  // LoRa packet every 5 seconds
  if (now - lastLoRaSend >= 5000)
  {
    lastLoRaSend = now;
    sendLoRa();
  }

  delay(1);
}
