/*
 * LoRa receiver -> WiFi -> Rescue Monitor server.
 *
 * SENSOR ESP (friend): complete sensor board, transmits JSON over LoRa.
 * RECEIVER ESP (you): this sketch, joins your laptop hotspot and forwards over WiFi.
 * SERVER (you): your laptop running npm run dev.
 *
 * Libraries: LoRa by Sandeep Mistry, ArduinoJson 7.x.
 * SPI, WiFi and HTTPClient are included with ESP32 board support.
 */
#include <Arduino.h>
#include <SPI.h>
#include <LoRa.h>
#include <WiFi.h>
#include <HTTPClient.h>
#include <ArduinoJson.h>

// ---------------- EDIT THESE SETTINGS ----------------
const char* WIFI_SSID = "kingdirot";
const char* WIFI_PASSWORD = "kingrubot";
const char* SERVER_URL = "http://192.168.137.1:3000/api/ingest";
const char* INGEST_API_KEY = "lora_secret_key_esp32_2025";

// Used ONLY when the sender has no src/device_id/deviceId.
// This fallback is for one sensor board. Multiple boards must send unique IDs.
const char* FALLBACK_DEVICE_ID = "RESCUE-A";

// Must match the transmitter AND the physical radio/antenna band.
constexpr long LORA_FREQUENCY_HZ = 433000000L;
constexpr int LORA_SF = 7;
constexpr long LORA_BANDWIDTH_HZ = 125000L;
constexpr int LORA_CODING_RATE = 5;
constexpr uint8_t LORA_SYNC_WORD = 0x12;
// Conservative SPI clock for jumper wiring; does not change the RF settings.
constexpr long LORA_SPI_HZ = 1000000L;
// ------------------------------------------------------

constexpr int PIN_SCK = 18;
constexpr int PIN_MISO = 19;
constexpr int PIN_MOSI = 23;
constexpr int PIN_CS = 17; // Working receiver wiring: NSS/CS is GPIO17.
constexpr int PIN_RESET = 14;
constexpr int PIN_DIO0 = 2;

constexpr size_t QUEUE_CAPACITY = 20;
constexpr uint32_t WIFI_RETRY_MS = 10000;
constexpr uint32_t HTTP_RETRY_MS = 2000;

struct PendingPacket {
  String json;
  uint32_t receivedMs = 0;
};
PendingPacket packetQueue[QUEUE_CAPACITY];
size_t queueHead = 0;
size_t queueCount = 0;
uint32_t lastWifiRetryMs = 0;
uint32_t lastHttpAttemptMs = 0;
bool wasWifiConnected = false;
uint32_t receivedPackets = 0;
uint32_t validJsonPackets = 0;
uint32_t invalidPackets = 0;
uint32_t lastStatusMs = 0;

void printPacketBytes(const String& raw) {
  // Escaping preserves embedded nulls/non-printable bytes in the serial log.
  Serial.print("[RX TEXT] ");
  for (size_t i = 0; i < raw.length(); ++i) {
    const uint8_t value = static_cast<uint8_t>(raw[i]);
    if (value >= 32 && value <= 126) Serial.write(value);
    else Serial.printf("\\x%02X", static_cast<unsigned>(value));
  }
  Serial.println();
  Serial.print("[RX HEX] ");
  for (size_t i = 0; i < raw.length(); ++i)
    Serial.printf("%02X ", static_cast<unsigned>(static_cast<uint8_t>(raw[i])));
  Serial.println();
}

void printReceiverStatus() {
  if (millis() - lastStatusMs < 10000) return;
  lastStatusMs = millis();
  Serial.printf("[STATUS] alive | WiFi=%s | RX=%lu | JSON_OK=%lu | BAD=%lu | queued=%u\n",
                WiFi.status() == WL_CONNECTED ? "connected" : "disconnected",
                static_cast<unsigned long>(receivedPackets),
                static_cast<unsigned long>(validJsonPackets),
                static_cast<unsigned long>(invalidPackets),
                static_cast<unsigned>(queueCount));
}

void removeOldestPacket() {
  packetQueue[queueHead].json = "";
  queueHead = (queueHead + 1) % QUEUE_CAPACITY;
  --queueCount;
}

void enqueuePacket(const String& json) {
  if (queueCount == QUEUE_CAPACITY) {
    removeOldestPacket();
    Serial.println("[QUEUE] Full: oldest packet dropped");
  }
  const size_t slot = (queueHead + queueCount) % QUEUE_CAPACITY;
  packetQueue[slot].json = json;
  packetQueue[slot].receivedMs = millis();
  ++queueCount;
}

void receiveLoRa() {
  const int packetSize = LoRa.parsePacket();
  if (!packetSize) return;
  ++receivedPackets;

  String raw;
  raw.reserve(packetSize);
  // Bound the FIFO read to the announced packet length.
  for (int i = 0; i < packetSize && LoRa.available(); ++i) {
    const int value = LoRa.read();
    if (value < 0) break;
    raw += static_cast<char>(value);
  }

  const int rssi = LoRa.packetRssi();
  const float snr = LoRa.packetSnr();
  LoRa.receive();
  Serial.printf("[RX RADIO #%lu] announced=%d read=%u RSSI=%d dBm SNR=%.1f dB\n",
                static_cast<unsigned long>(receivedPackets), packetSize,
                static_cast<unsigned>(raw.length()), rssi, snr);
  if (raw.length() != static_cast<size_t>(packetSize)) {
    ++invalidPackets;
    Serial.println("[RX] Incomplete FIFO read; packet discarded");
    printPacketBytes(raw);
    return;
  }

  JsonDocument doc;
  const DeserializationError error = deserializeJson(doc, raw);
  if (error || !doc.is<JsonObject>()) {
    ++invalidPackets;
    Serial.printf("[RX] Invalid JSON: %s\n", error ? error.c_str() : "expected an object");
    printPacketBytes(raw);
    return;
  }
  ++validJsonPackets;

  // Preserve the original measurements, including -1 for unavailable readings.
  // Never convert MQ voltage into CO2 ppm or invent a GPS fix.
  if (doc["src"].isNull() && doc["device_id"].isNull() && doc["deviceId"].isNull()) {
    doc["device_id"] = FALLBACK_DEVICE_ID;
  }
  doc["rssi"] = rssi;
  doc["snr"] = snr;

  String json;
  serializeJson(doc, json);
  enqueuePacket(json);
  Serial.printf("[RX] %d bytes | RSSI %d dBm | SNR %.1f dB | queued %u\n",
                packetSize, rssi, snr, static_cast<unsigned>(queueCount));
  Serial.println(json);
}

void maintainWiFi() {
  const bool connected = WiFi.status() == WL_CONNECTED;
  if (connected && !wasWifiConnected) {
    Serial.print("[WiFi] Connected. Receiver IP: ");
    Serial.println(WiFi.localIP());
  } else if (!connected && wasWifiConnected) {
    Serial.println("[WiFi] Disconnected. Buffering packets.");
  }
  wasWifiConnected = connected;

  if (!connected && millis() - lastWifiRetryMs >= WIFI_RETRY_MS) {
    lastWifiRetryMs = millis();
    WiFi.reconnect();
    Serial.println("[WiFi] Reconnecting...");
  }
}

void forwardOnePacket() {
  if (!queueCount || WiFi.status() != WL_CONNECTED) return;
  if (millis() - lastHttpAttemptMs < HTTP_RETRY_MS) return;

  const PendingPacket& packet = packetQueue[queueHead];
  JsonDocument doc;
  if (deserializeJson(doc, packet.json)) {
    Serial.println("[QUEUE] Invalid buffered JSON discarded");
    removeOldestPacket();
    return;
  }

  // millis() is uptime, NOT Unix time. The server subtracts this buffer age
  // from its own clock so delayed packets do not appear freshly received.
  doc["gateway_age_ms"] = static_cast<uint32_t>(millis() - packet.receivedMs);
  String body;
  serializeJson(doc, body);

  WiFiClient client;
  HTTPClient http;
  if (!http.begin(client, SERVER_URL)) {
    Serial.println("[HTTP] Could not open SERVER_URL");
    lastHttpAttemptMs = millis();
    return;
  }
  http.setConnectTimeout(1000);
  http.setTimeout(1500);
  http.addHeader("Content-Type", "application/json");
  http.addHeader("x-api-key", INGEST_API_KEY);

  const int status = http.POST(body);
  if (status > 0) {
    Serial.printf("[HTTP] %d\n", status);
    Serial.println(http.getString());
  } else {
    Serial.printf("[HTTP] %s. Check server IP, WiFi and firewall.\n",
                  HTTPClient::errorToString(status).c_str());
  }
  http.end();
  lastHttpAttemptMs = millis();

  const bool success = status >= 200 && status < 300;
  const bool rejected = status >= 400 && status < 500 && status != 408 && status != 429;
  if (success || rejected) {
    if (status == 401 || status == 403)
      Serial.println("[CONFIG] Check INGEST_API_KEY against the server .env");
    else if (rejected)
      Serial.println("[HTTP] Packet rejected and discarded; see response above");
    removeOldestPacket();
  }
  // Network errors, timeouts, 429 and server errors remain queued for retry.
  // HTTP is blocking; heavy traffic can still cause missed radio packets.
  LoRa.receive();
}

void setup() {
  Serial.begin(115200);
  delay(500);
  Serial.println("\nRescue Monitor - LoRa receiver / WiFi gateway");

  SPI.begin(PIN_SCK, PIN_MISO, PIN_MOSI, PIN_CS);
  LoRa.setPins(PIN_CS, PIN_RESET, PIN_DIO0);
  LoRa.setSPIFrequency(LORA_SPI_HZ);
  if (!LoRa.begin(LORA_FREQUENCY_HZ)) {
    Serial.println("[FATAL] LoRa init failed. Check SPI wiring and 3.3V supply.");
    while (true) delay(1000);
  }
  LoRa.setSpreadingFactor(LORA_SF);
  LoRa.setSignalBandwidth(LORA_BANDWIDTH_HZ);
  LoRa.setCodingRate4(LORA_CODING_RATE);
  LoRa.setSyncWord(LORA_SYNC_WORD);
  LoRa.disableCrc(); // Matches the supplied code A, which does not enable CRC.
  LoRa.receive();
  Serial.printf("[LoRa] Listening at %.1f MHz | SF%d | sync 0x%02X | CRC off\n",
                LORA_FREQUENCY_HZ / 1000000.0, LORA_SF, LORA_SYNC_WORD);
  Serial.println("[DIAG] SPI 1 MHz; receiver status prints every 10 seconds");

  WiFi.mode(WIFI_STA);
  WiFi.setAutoReconnect(true);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  Serial.println("[WiFi] Connecting...");
}

void loop() {
  receiveLoRa();
  maintainWiFi();
  forwardOnePacket();
  printReceiverStatus();
  delay(1);
}
