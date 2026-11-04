# ESP32 integrated telemetry + BLE teammate proximity

## Files
- `ESP32_Integrated_BLE_Proximity.ino` — upload to the existing sensor/LoRa PCB (default **Rescuer A**).
- `ESP32_Rescuer_B_BLE_Beacon.ino` — upload to the spare **bare ESP32** (Rescuer B); no LoRa module needed on B for this first BLE test.

## Libraries (Arduino Library Manager)
Install the libraries already used by the working integrated sketch:
- Adafruit ADS1X15 (and dependencies)
- SparkFun MAX3010x Pulse and Proximity Sensor Library
- TinyGPSPlus
- LoRa by Sandeep Mistry

NEW library:
- NimBLE-Arduino by h2zero, **2.x**. The BLE code uses its 2.x callback API; 1.x is incompatible.

## Quick test
1. Connect the 433 MHz antenna to the main RA-02/SX1278 before LoRa TX; use 3.3 V for the LoRa module.
2. Keep AO-02 in normal room air when powering/booting the PCB. Its baseline is set to 20.9% O2 at every startup; don't reboot it in a low-oxygen chamber.
3. Upload `ESP32_Rescuer_B_BLE_Beacon.ino` to the spare ESP32 via USB, open 115200 baud Serial Monitor, and verify `BLE beacon RESCUE-B: ADVERTISING`.
4. Upload `ESP32_Integrated_BLE_Proximity.ino` to the main PCB and open 115200 baud Serial Monitor. Look for `[BLE] RESCUE-A advertise=1 scan=1`.
5. Move the ESP32s nearer and farther apart. Watch `[BLE] self=A | B=NEAR (-xx dBm)` or `MEDIUM/FAR`, then `LOST` after about 10 seconds without hearing B.
6. If GPS is valid, `loc` in the LoRa packet is `GPS`; otherwise it is `BLE` when a fresh teammate advertisement is present, or `NONE` if there are none. The `peers` field always reports detected peer statuses.

## Settings
At the top of the main sketch, change `NODE_ID 'A'` to `B`, `C`, etc. for each additional *full* rescuer PCB. Beacon-only nodes also require unique IDs.
RSSI thresholds are placeholders: NEAR >= -60 dBm, MEDIUM >= -75 dBm, FAR below -75 dBm, LOST after 10 seconds with no advertisement. Calibrate them in your actual building. These are NOT meter distances or compass directions.

## Important
This is a prototype. Neither BLE RSSI proximity nor auto-calibrated AO-02 concentration estimates are validated for rescue/life-safety decisions. GPS still needs an actual UART data stream and a fix, and BLE does not substitute absolute location. Check that a 5 V MQ analog output cannot exceed the ADS1115 3.3 V input supply rail.
