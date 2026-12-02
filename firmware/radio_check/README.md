# Receiver SPI / power diagnostic

Use this test when gateway logs show implausible packet events, empty FIFO reads,
or a reboot followed by LoRa init failure.

1. Power off the receiver before reseating any wires.
2. Verify the radio is supplied at 3.3V with GND connected to the ESP.
3. Keep the working gateway SPI wiring: SCK18, MISO19, MOSI23, CS17, RESET14.
4. Upload radio_check.ino to the receiver ESP and open Serial Monitor at 115200.
5. Leave it running for 30 seconds. Copy several CHECK blocks.

Expected on the SX1276/77/78/79 radios supported by the installed library:

```text
SPI 250000 Hz: 0x12 0x12 0x12 0x12 0x12 | 5/5 correct
SPI 1000000 Hz: 0x12 0x12 0x12 0x12 0x12 | 5/5 correct
```

Interpretation:

- Wrong/changing IDs: investigate radio supply, ground, CS/MISO/MOSI/SCK/reset
  wiring, solder joints, or radio compatibility/damage. It is not a JSON problem.
- Stable 250kHz but unreliable 1MHz: suspect SPI signal integrity/wiring or
  level shifting before RF settings.
- Stable 0x12 at both speeds: basic SPI communication works during this test.
  It does not prove the antenna/RF path works. If gateway failures return only
  with WiFi active, investigate supply stability under WiFi load as well.
- Reboots during this test: investigate ESP power/reset/USB wiring; record the
  complete reset reason rather than assuming every reset is a brownout.

This sketch never transmits, receives packets, contacts the server or enables WiFi.
After testing, restore firmware/gateway/gateway.ino for end-to-end operation.
