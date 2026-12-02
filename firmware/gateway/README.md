# Receiver for your current two-laptop setup

- Your friend's laptop powers/programs the complete sensor + LoRa ESP32: use ../sensor/sensor.ino.
- Your laptop powers/programs the receiver-only ESP32: use gateway.ino.
- Your laptop hosts the hotspot and runs the Rescue Monitor server.
- The receiver ESP32 uses **its own WiFi** to send telemetry to your laptop.
  Your friend does not need a serial bridge or Node installed for this route.

```text
Friend's sensor ESP --433 MHz LoRa--> Your receiver ESP
                                       |
                                    WiFi HTTP
                                       |
                          Your laptop :3000 -> Dashboard
```

## Upload

Open `gateway.ino` in this folder in Arduino IDE. Flash it onto **your receiver-only ESP32**. Your friend uploads
`../sensor/sensor.ino` onto the complete sensor board.

Install:
- ESP32 board support
- **LoRa by Sandeep Mistry**
- **ArduinoJson 7.x**

Set the four configuration strings at the top:

```cpp
const char* WIFI_SSID = "YOUR_2_4_GHZ_WIFI";
const char* WIFI_PASSWORD = "YOUR_WIFI_PASSWORD";
const char* SERVER_URL = "http://YOUR_LAPTOP_IPV4:3000/api/ingest";
const char* INGEST_API_KEY = "THE_SAME_VALUE_AS_YOUR_SERVER_ENV";
```

Use `ipconfig` on the laptop actually running the server. The example IP in
the sketch must be replaced with that laptop's reachable LAN IPv4 address.
Do not use localhost, the receiver's IP, or your friend's IP unless he is
actually hosting the server.

The receiver needs a reachable 2.4 GHz WiFi network. Your server laptop can
use WiFi or Ethernet on the same LAN. A hotspot works only if its clients
can reach one another. Allow inbound TCP 3000 for Node on the private network.

## Radio and wiring

Both boards: **433 MHz, SF7, 125 kHz bandwidth, coding rate 4/5,
sync 0x12, CRC disabled**. These match the supplied complete code A.
If you changed the transmitter frequency, change both ends to a band
supported by the physical radios and antennas; changing the define alone
does not change which band the hardware supports.

| LoRa receiver | ESP32 |
| --- | --- |
| SCK | GPIO18 |
| MISO | GPIO19 |
| MOSI | GPIO23 |
| NSS / CS | GPIO17 |
| RESET | GPIO14 |
| DIO0 | GPIO2 |
| VCC | 3.3V |
| GND | GND |

## Sender payload

No change to working sensor acquisition is needed. Continue sending JSON:

```json
{"src":"A","id":1,"hr":78,"spo2":98,"finger":1,"o2":20.9,"o2mv":10.5,"mq":0.42,"lat":0,"lng":0,"alt":0,"sat":0,"gps":0}
```

`loc` and `peers` are optional when BLE is removed. Keep the `gps` flag:
`gps:0` tells the backend to ignore placeholder coordinates.
Keep unavailable measurements as `-1`; never replace them with healthy defaults.

The receiver preserves `src`, `device_id` or `deviceId` when provided.
If all are absent, it adds `device_id: "RESCUE-A"` from
`FALLBACK_DEVICE_ID`. This fallback is for **one transmitter only**.
For multiple sensor boards, each transmitter must send its own unique
identity. Packet `id` is a sequence, not a device identity.

## Run and verify

On your server laptop:

```powershell
npm run dev
```

Open http://localhost:3000. Before flashing, a phone/laptop on the receiver's
network should also be able to open `http://YOUR_LAPTOP_IPV4:3000`.

Open the receiver's Serial Monitor at **115200 baud**. Expect:

```text
[WiFi] Connected. Receiver IP: ...
[RX] ... bytes | RSSI ... dBm | SNR ... dB | queued 1
[HTTP] 201
{"success":true,"ingestedCount":1,...}
```

The dashboard should show **RESCUE-A** and update on each telemetry packet.

- No RX: check sender TX log, RF settings, antenna, supply and SPI wiring.
- HTTP 401/403: receiver key must match `INGEST_API_KEY` in your server's .env.
- HTTP 400: read the printed server response for invalid payload fields.
- Connection refused / timeout: check server running, server IP, WiFi
  isolation, VPN and Windows firewall.
- N/A measurements: sensor unavailable, algorithm not valid, or no finger.
- No GPS marker: the sender has no valid GPS fix.

## Receiver diagnostics

The receiver prints a heartbeat every 10 seconds:

```text
[STATUS] alive | WiFi=connected | RX=0 | JSON_OK=0 | BAD=0 | queued=0
```

Counters reset when the ESP restarts. `RX=0` means no packet event has been
returned by the LoRa library since this boot; WiFi connectivity alone does
not prove LoRa reception.

Each received packet prints its announced length, bytes actually read,
RSSI and SNR before JSON parsing. Invalid packets also print `[RX TEXT]`
and `[RX HEX]`. Non-printable bytes are escaped, so embedded nulls do not
hide the rest of a packet. Copy this entire block when diagnosing reception.

Readable non-JSON text can indicate a different sender/format. Broken JSON
or random-looking bytes can indicate corruption in the RF or SPI path, or
unrelated traffic; an error by itself does not identify the cause. Match the
received content/packet ID against the friend's transmitter log.

The receiver SPI clock is set to 1 MHz to reduce sensitivity to jumper
wiring. Air settings remain 433 MHz / SF7 / BW125 / CR4/5 / sync 0x12 / CRC off.

## Buffer behavior

Up to 20 packets are buffered in RAM. Oldest packets are dropped on overflow;
a receiver reboot loses the queue. Failed network requests and server errors
are retried. Permanent 4xx responses are printed and discarded.
Buffer age is sent to the server so old packets remain historical.

HTTP calls are blocking and this polling receiver may miss LoRa packets
during a request; it is a simple bench-test gateway, not a guaranteed-delivery
transport. A retried HTTP request can also produce duplicate readings if the
server accepted the first request but its response was lost.
