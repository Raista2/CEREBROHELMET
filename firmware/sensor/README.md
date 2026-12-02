# Sensor transmitter (without BLE)

Send your friend the **whole sensor folder**, containing `sensor.ino`.
Open `sensor.ino` in Arduino IDE and upload it to the **complete sensor + LoRa board**.
The folder name and sketch name match Arduino IDE's requirements.

The server laptop's receiver-only ESP uses `../gateway/gateway.ino`.

This version uses the supplied sensor wiring and acquisition code. It also
supports a proximity demonstration controlled through Serial Monitor.

## Libraries

- Adafruit ADS1X15 (and its dependencies)
- SparkFun MAX3010x Pulse and Proximity Sensor Library
- TinyGPSPlus
- LoRa by Sandeep Mistry

No NimBLE, ArduinoJson or WiFi library is required by this transmitter.

## Settings

`NODE_ID 'A'` identifies this board as RESCUE-A. Give additional complete
boards unique A..Z IDs.

Both ends must match: **433 MHz, SF7, 125 kHz, CR 4/5, sync 0x12, CRC off**.
The physical radio and antenna must support the selected frequency.

No hotspot credentials, API key, server address or database URL go here.
The receiver joins the server laptop's hotspot and posts the readings.

## Test

1. Upload to the complete sensor board and open Serial Monitor at **115200 baud**.
2. Boot with the AO-02 exposed to known fresh air; its baseline is recalibrated on every boot.
3. Wait for startup/calibration to finish.
4. Look for `[OK] LoRa started at 433 MHz`, then a TX message every 5 seconds:

```text
[LoRa TX #1] bytes=... result=1
{"src":"A","id":1,"hr":...,"spo2":...}
```

Unavailable readings are sent as `-1`, including MQ voltage. The receiver's
monitor should then show `[RX]` and `[HTTP] 201`; the dashboard shows RESCUE-A.
Local TX success does not prove the receiver heard the packet.

## Demonstrate proximity with one sensor board and one receiver

Upload the updated sensor sketch to the complete board. With the gateway and
server running, open the sensor board's Serial Monitor at **115200 baud**.
Send a single digit to select a state. Either line-ending setting works.

| Command | Next LoRa packet shows |
| --- | --- |
| `1` | Demo peer B is `NEAR` |
| `2` | Demo peer B is `MEDIUM` |
| `3` | Demo peer B is `FAR` |
| `4` | Demo peer B is `LOST` |
| `0` | Live sensor packets resume |

The selected state repeats every five seconds over LoRa until changed.
Open **DEMO-PROX-A** in the dashboard to see the simulated state. The demo
temporarily replaces the transmitter's live packets and uses its own device
history. It clears from the live roster 60 seconds after the last demo packet.
The gateway uses the same packet format and requires no reflash.

When the pulse sensor reports an unavailable value, the current dashboard
cards and map popup show **98% SpO2** or **76 bpm** with a small **Fallback**
label. Real measurements take precedence. History, CSV, and alerts use the
original sensor values.
