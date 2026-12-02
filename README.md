# ESP32 rescuer status dashboard

Live rescuer telemetry from `firmware/sensor/sensor.ino` (without BLE), or the optional BLE variant `ESP Code/ESP32_Integrated_BLE_Proximity.ino`.
React dashboard + Express API + Prisma + a local SQLite file.

```text
Full rescuer PCB (A/B/C...) --433 MHz LoRa JSON--> separate ESP32 + LoRa gateway
                                                        |
                                                    WiFi HTTP
                                                        |
                                      Express :3000 --> Prisma / SQLite
                                                        |
                                             React dashboard (SSE)
Bare ESP32 beacon B --BLE--> rescuer A (peer proximity only)
```

## Start locally (PowerShell)

Use Node.js 22.12+ (tested here with 22.20). From this project directory:

```powershell
npm install
# Only when .env does not exist:
if (!(Test-Path .env)) { Copy-Item .env.example .env }
```

Set these in `.env`:

```dotenv
DATABASE_URL="file:./dev.db"
INGEST_API_KEY="REPLACE_WITH_YOUR_RANDOM_SECRET"
PORT=3000
ENABLE_DEMO=false
```

Generate a random key with this command; paste its output into `.env` and the gateway sketch:

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

SQLite needs **no database installation, username, password, Docker or cloud account**.
`file:./dev.db` resolves to `prisma/dev.db`, relative to the Prisma schema.
An existing `.env` in this workspace already had both database URL and ingestion key.
Preserve it unless you intentionally change these settings. Gemini/API AI keys are not needed.

Then:

```powershell
npm run db:generate
npm run db:push
npm run dev
```

Open **http://localhost:3000**. Frontend and API run in this one process.
If updating an existing database, back up `prisma/dev.db` before `db:push`.
The schema update preserves the old records; it does not erase or reseed them.
Old seeded nodes remain visible as historical/offline devices.
The old `firmware/node/node.ino` and `scripts/seed.ts` are legacy examples,
not the firmware/setup path for this dashboard.

For a production frontend build served by the same Express process:

```powershell
npm run build
$env:NODE_ENV="production"
npm start
```

`npm run preview` serves only the Vite frontend and does not provide this API.
Return to development with `Remove-Item Env:NODE_ENV`.

## Test without hardware

With the server running, use a second PowerShell terminal in this directory:

```powershell
Invoke-RestMethod http://localhost:3000/api/status
npm run simulate -- 5 2
Invoke-RestMethod http://localhost:3000/api/devices
```

The simulator reads the key from `.env`, posts firmware-shaped packets and creates
`RESCUE-TEST-A`. It runs 5 cycles with a 2-second interval, without inventing GPS,
CO2, temperature or humidity. The test node should appear online with BLE peer B.
After the simulator stops, it becomes offline after 60 seconds.

To test a real firmware packet manually, keep this JSON shape. Replace the key below
with the same value as `INGEST_API_KEY`:

```powershell
$headers = @{ "x-api-key" = "YOUR_INGEST_API_KEY" }
$packet = @{
  src = "A"; id = 1; hr = 78; spo2 = 98; finger = 1
  o2 = 20.9; o2mv = 10.5; mq = 0.42
  lat = 0; lng = 0; alt = 0; sat = 0; gps = 0; loc = "BLE"
  peers = @{ B = "NEAR" }; rssi = -75; snr = 8.5
}
Invoke-RestMethod -Method Post -Uri http://localhost:3000/api/ingest -Headers $headers -ContentType "application/json" -Body ($packet | ConvertTo-Json -Depth 4)
```

Expected: HTTP 201, `success: true`, and device `RESCUE-A`.
This manual command writes a test reading to the same ID the A board will use.
To test missing readings, use `hr=-1; spo2=-1; finger=0; o2=-1; mq=-1`:
the UI should show N/A and no physiological alert for missing measurements.
To test alerts without exposing a person or sensor to unsafe conditions, post
`finger=1; spo2=87; o2=20.9`. Expect a critical SpO2 alert.
Repeating it within 5 minutes does not create another alert of the same type.

Automated checks (create their own temporary database, never use your telemetry DB):

```powershell
npm test
npm run lint
npm run build
```

## Connect the ESP hardware

For the current arrangement (your sensor ESP, friend's receiver ESP, server on your laptop), see [the receiver setup guide](firmware/gateway/README.md). The receiver forwards over its own WiFi; no laptop serial bridge is needed.

You need a **separate receiver gateway ESP32 with a 433 MHz LoRa module**.
The sensor PCB only transmits LoRa; the bare B BLE beacon cannot receive LoRa
or forward data to the web server.

1. Keep the server running with `npm run dev`.
2. Run `ipconfig` and find the server PC's active WiFi/Ethernet **IPv4 address**,
   e.g. `192.168.1.100`.
3. In `firmware/gateway/gateway.ino`, set:
   - `WIFI_SSID`: your 2.4 GHz WiFi SSID.
   - `WIFI_PASSWORD`: its password.
   - `SERVER_URL`: `http://<PC_LAN_IP>:3000/api/ingest`.
   - `INGEST_API_KEY`: the exact same key as the server's `.env`.
4. Connect the gateway and PC to the same reachable LAN. Allow the Node server
   through Windows Firewall on your **private network**, including inbound TCP 3000.
   A phone on the same WiFi should be able to open `http://<PC_LAN_IP>:3000`.
   Check guest WiFi/client isolation or a VPN if it cannot.
5. In Arduino IDE, install ESP32 board support and the gateway libraries:
   **LoRa by Sandeep Mistry** and **ArduinoJson 7.x**. WiFi/HTTPClient/SPI
   come with ESP32 board support. Upload `firmware/gateway/gateway.ino` to the receiver.
6. Wire the gateway SX1278/RA-02: **SCK 18, MISO 19, MOSI 23, NSS/CS 17,
   RESET 14, DIO0 2, 3.3V and GND**. Match a 433 MHz antenna.
7. Upload `firmware/sensor/sensor.ino` to the complete sensor PCB for the current no-BLE test. The optional BLE version remains at `ESP Code/ESP32_Integrated_BLE_Proximity.ino`.
   Keep `NODE_ID 'A'` for the first full board. Use a different A..Z letter
   for each additional full rescuer board. Its header and
   `ESP Code/README_ESP32_BLE_Test.txt` list the sensor libraries.
8. Optionally upload `ESP Code/ESP32_Rescuer_B_BLE_Beacon.ino` to a bare spare
   ESP32. This only advertises B; it should appear as a peer on A's card,
   not as a separate full telemetry device.

Radio settings on both ends are **433 MHz, SF7, BW 125 kHz, CR 4/5,
sync word 0x12, CRC disabled**. The gateway was changed from the legacy
915 MHz / CSV / sync 0x34 setup to match the integrated sketch.
A matching antenna and 3.3V radio supply are required. Calibrate the AO-02
at boot in known fresh air, as described in the firmware notes.

### What to look for

Open each board's Serial Monitor at **115200 baud**:

- Sensor PCB: `[LoRa TX #...]` followed by JSON approximately every 5 seconds.
- Gateway: `[LoRa RX] src=A ...`, then `[HTTP] 201`.
- Dashboard: a `RESCUE-A` card with recent telemetry and a dynamically counted rescuer.
- Remove the finger: finger detection should become false, HR/SpO2 become N/A.
- Take the GPS outdoors for a fix: GPS flag becomes valid and the map gains a marker.
  With no fix, no fake 0,0 or Jakarta marker is created.
- Move beacon B or turn it off: A reports NEAR/MEDIUM/FAR, then LOST after about 10s.
  Allow the next 5-second telemetry transmission for the UI to update.
- Power off A: it becomes offline after 60s; background offline alerts run every 30s,
  so an offline alert can take up to approximately 90s after the last packet.

The UI's **SERVER CONNECTED** badge reports the browser's SSE connection.
Each device's online status separately reports telemetry freshness.
Last readings and peer reports on offline cards are historical.

### Troubleshooting

| Symptom | Check |
| --- | --- |
| No LoRa RX | Frequency, sync word, CRC setting, wiring, antenna and sender's TX log |
| Sender says packet too large | Its 250-byte buffer rejects oversized packets; inspect peer count and serial log |
| HTTP 401 | Gateway key differs from `INGEST_API_KEY`; reflash after editing |
| HTTP 400 | Read the gateway's printed response; check payload types/ranges |
| HTTP 503 | Server ingestion key not configured |
| HTTP negative code / timeout | Server running, PC IPv4/port, firewall, WiFi/VPN/client isolation |
| HTTP 500 | Database schema/client; rerun `db:generate` and `db:push`, inspect server log |
| N/A vitals | Finger not detected, algorithm not ready/valid, or sensor unavailable |
| No map marker | No fresh valid GPS fix; BLE is relative proximity, not a GPS position |

## Payload and storage behavior

`src: "A"` maps to `RESCUE-A`. Packet `id` is a sequence, not a timestamp.
It resets when a board reboots, so it is not treated as a globally unique ID.
A retry after a lost HTTP response can store a duplicate; transport is not exactly-once.

Firmware fields `hr/spo2/o2/o2mv/mq=-1` become database null and display N/A.
`finger=0` invalidates HR/SpO2 even if numeric values are still present.
MQ is stored as **volts**, not inferred CO2 ppm. CO2, temperature and humidity
remain optional only for legacy data imports; current cards/charts use the real sensors.

The gateway adds RSSI, SNR, and `gateway_age_ms`; it never sends `millis()`
as a Unix timestamp. With no explicit timestamp, readings and last-seen time
use the server clock minus buffer age. GPS coordinates are stored only when
a fix is valid; no synthetic coordinates are substituted.
Device+reading+alert writes use one transaction per reading.

Gateway buffering is a 20-packet FIFO in RAM; overflow drops the oldest packet,
reboots lose queued packets, and blocking HTTP requests can miss LoRa packets
under congestion. Test actual RF reliability with the intended node count.
GPS trails/charts use the last 100 readings; CSV export caps at 10,000 readings.

The dashboard is intended for a trusted local LAN: reading, rename and alert
acknowledgement routes have no user login. Ingestion requires the configured API key.
No key is embedded in the browser. Destructive `POST /api/simulate/reset` is
disabled by default and additionally requires the API key and `ENABLE_DEMO=true`.

## Predictive oxygen warning

The backend evaluates recent O2 readings on each ingestion and exposes an active
`oxygenPrediction` on device list/detail responses. When a consistent decline
is projected to reach **19.5%**, the dashboard shows **Peringatan dini O2**
with the observed decline rate and estimated time to threshold. The same
condition is saved as a warning alert of type `O2_DECLINING` and broadcast by SSE.

Defaults live in `src/config/alertConfig.ts`:

- Use a contiguous segment from the last 60 seconds, with at least 6 readings
  spanning 25 seconds. At the normal five-second transmit interval, this takes
  at least 25 seconds of data.
- The latest reading must be no more than 15 seconds old. Gaps over 15 seconds
  or missing/invalid O2 values break the usable segment. Repeated packet IDs
  and timestamps do not count as additional evidence.
- Latest O2 must be **above 19.5% and at most 20.5%**.
- Require a net decline of at least 0.1 percentage points, at least 75% of
  intervals falling, and a declining three-sample tail.
- Fit a line using reception timestamps corrected for gateway buffer age.
  Require R-squared >= 0.75, a decline of at least 0.05 percentage points/minute,
  and a projected crossing within **120 seconds** of the latest reading.

Example: 20.40, 20.35, 20.30, 20.25, 20.20, 20.15% at five-second intervals
projects a crossing in approximately 65 seconds after the last reading.

The notice clears automatically when the current history no longer qualifies
(recovery, plateau, missing readings, or stale/offline data). Its historical
alert remains in the alert list and can be acknowledged. Acknowledgement does
not hide a currently qualifying trend notice. Warning events use a five-minute
cooldown per device/type. A measured **O2 <= 19.5%** triggers a separate critical
alert; the early-warning cooldown cannot suppress that escalation.

This is a linear extrapolation of sensor measurements, not a validated safety
forecast. Calibration changes, sensor drift and noisy readings affect it; the
UI explicitly presents the prediction as an estimate conditional on the trend
continuing. No ESP packet/firmware or database schema changes are required.

`npm test` checks trend math, noise/recovery/gap handling, duplicates, freshness,
rendered notices and the full API/SQLite alert path in an isolated database.
