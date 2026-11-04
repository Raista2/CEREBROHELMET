/*
  Bare ESP32 BLE beacon for bench testing.
  No LoRa or sensors required. Upload to the second ESP32.
  This advertises RESCUE-B for the integrated rescuer-A board to detect.
*/
#include <Arduino.h>
#include <NimBLEDevice.h>

#define NODE_ID 'B'

void setup() {
  Serial.begin(115200);
  delay(500);
  char name[12];
  snprintf(name, sizeof(name), "RESCUE-%c", NODE_ID);

  NimBLEDevice::init(name);
  NimBLEAdvertising* adv = NimBLEDevice::getAdvertising();
  adv->setName(name);
  bool ok = adv->start();

  Serial.printf("BLE beacon %s: %s\n", name, ok ? "ADVERTISING" : "FAILED");
}

void loop() {
  delay(1000);
}
