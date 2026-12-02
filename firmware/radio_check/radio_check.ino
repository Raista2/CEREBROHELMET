/*
 * RECEIVER HARDWARE CHECK - ESP32 + SX1276/77/78/79.
 *
 * This reads only the radio chip ID (register 0x42). It does not transmit,
 * receive LoRa packets, connect WiFi, read sensors or contact the server.
 * The installed arduino-LoRa library expects chip ID 0x12.
 *
 * Same receiver wiring as gateway.ino:
 * SCK=18, MISO=19, MOSI=23, CS/NSS=17, RESET=14.
 * Radio VCC=3.3V; radio and ESP must share GND.
 *
 * Compare five reads at 250 kHz with five reads at the gateway's 1 MHz.
 * Power off before changing wiring. Re-upload gateway.ino after this test.
 */
#include <Arduino.h>
#include <SPI.h>

constexpr int PIN_SCK = 18;
constexpr int PIN_MISO = 19;
constexpr int PIN_MOSI = 23;
constexpr int PIN_CS = 17;
constexpr int PIN_RESET = 14;
constexpr uint8_t EXPECTED_ID = 0x12;

uint32_t lastCheckMs = 0;
uint32_t checkCount = 0;

uint8_t readChipId(uint32_t frequencyHz) {
  SPI.beginTransaction(SPISettings(frequencyHz, MSBFIRST, SPI_MODE0));
  digitalWrite(PIN_CS, LOW);
  SPI.transfer(0x42); // SX127x version register; bit 7=0 means read.
  const uint8_t value = SPI.transfer(0x00);
  digitalWrite(PIN_CS, HIGH);
  SPI.endTransaction();
  return value;
}

void checkAtSpeed(uint32_t frequencyHz) {
  unsigned good = 0;
  Serial.printf("SPI %lu Hz:", static_cast<unsigned long>(frequencyHz));
  for (unsigned i = 0; i < 5; ++i) {
    const uint8_t value = readChipId(frequencyHz);
    Serial.printf(" 0x%02X", static_cast<unsigned>(value));
    if (value == EXPECTED_ID) ++good;
    delay(5);
  }
  Serial.printf(" | %u/5 correct\n", good);
}

void setup() {
  Serial.begin(115200);
  delay(1000);
  Serial.println("\n[SPI CHECK] Expected radio chip ID: 0x12");
  Serial.println("[SPI CHECK] No WiFi or radio transmission in this sketch.");
  pinMode(PIN_CS, OUTPUT);
  digitalWrite(PIN_CS, HIGH);
  pinMode(PIN_RESET, OUTPUT);
  digitalWrite(PIN_RESET, LOW);
  delay(10);
  digitalWrite(PIN_RESET, HIGH);
  delay(20);
  SPI.begin(PIN_SCK, PIN_MISO, PIN_MOSI, PIN_CS);
}

void loop() {
  if (millis() - lastCheckMs < 1000) return;
  lastCheckMs = millis();
  Serial.printf("\n[CHECK #%lu]\n", static_cast<unsigned long>(++checkCount));
  checkAtSpeed(250000);
  checkAtSpeed(1000000);
}
