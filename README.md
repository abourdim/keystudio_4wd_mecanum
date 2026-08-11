# Keyes 4WD Mecanum RXY

A dependency-free Web Bluetooth remote for the Keyestudio KS4031/KS4032 4WD Mecanum robot and BBC micro:bit V2.

## Run

Serve this directory over HTTPS or `localhost`, then open `index.html` in a Web Bluetooth-capable browser. Flash `firmware/keyes-mecanum-remote.ts` through MakeCode first.

## Protocol

The browser and firmware communicate over the Nordic UART Bluetooth service. Commands are newline-delimited: `DRV direction speed`, `STOP`, `SERVO angle`, `LED L|R 0|1`, and `HELLO`. Telemetry uses `DIST cm`, `LINE left right`, and `VER version`.

Always test with the wheels lifted off the table. The browser and firmware both issue stop commands when control is released or communication becomes stale.
