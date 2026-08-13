# Keyes 4WD Mecanum RXY

A dependency-free Web Bluetooth remote for the Keyestudio 4WD Mecanum robot and BBC micro:bit V2.

## Run

Open `index.html` in a Web Bluetooth-capable browser — Chrome treats `file://` as a secure origin, so no local server is required.

Flash `firmware/keyes-mecanum-remote.ts` through MakeCode first, with the **Bluetooth** extension and the **MecanumRobot V2** extension (`github:keyestudio2019/mecanum_robot_v2`) added, and **No Pairing Required** enabled in Project Settings.

## Which extension

This board needs the **V2** extension, namespace `mecanumRobotV2`. There is an older `mecanumRobot` (V1) extension for the KS4031/KS4032 with an almost identical API — it compiles cleanly against this robot and then does nothing at all, because its motor driver sits at a different I2C address and never acknowledges. There is no error, no exception and no log line; commands are simply discarded.

Signs you are on the wrong one: Bluetooth connects, commands are acknowledged, the ultrasonic and line sensors report real values, and nothing moves.

The V2 API also differs in ways that matter:

| | V1 | V2 |
|---|---|---|
| Stop | `state(MotorState.stop)` | `state()`, no argument |
| Line sensors | `LT.Left`, `LT.Right` | `LT.Left`, `LT.Center`, `LT.Right` |

## Pins, and why the LED matrix is off

Read from the `mecanum_robot_v2` extension source, not inferred:

| Function | Pin |
|---|---|
| Line sensors left / center / right | **P3 / P4 / P10** |
| Ultrasonic trigger / echo | P15 / P16 |
| Servo | P14 |
| Motors, headlights | I2C `0x30` |

P3, P4 and P10 are LED-matrix row/column drivers. With the display enabled those pins are multiplexed and a digital read returns garbage, so the firmware calls `led.enable(false)` at startup. It never draws on the matrix, so this costs nothing.

The ultrasonic is read by a local `ultraRaw()` — a 15 µs trigger with `PullNone` on the echo pin — rather than `mecanumRobotV2.ultra()`, whose 10 µs trigger is the datasheet minimum and was never observed working on this sensor. The extension's version remains as a fallback.

## Protocol

The browser and firmware communicate over the Nordic UART Bluetooth service. Note that the micro:bit inverts the usual Nordic naming: `6e400002` is the board's TX (notify) and `6e400003` its RX (write). Getting these the wrong way round produces `NotSupportedError: GATT Error: Not supported.` during connect.

Commands are newline-delimited: `DRV direction speed`, `STOP`, `SERVO angle`, `LED L|R 0|1`, and `HELLO`. Speed is on the extension's `0`–`100` scale, not a raw 0–255 PWM duty.

Telemetry uses `DIST cm`, `LINE left center right`, `VER version`, and an `ACK command` echo for every command the firmware parses. The `ACK` line is what distinguishes "the command never arrived" from "the command arrived and did nothing".

## Calibration

`SERVO_OFFSET` in the firmware trims the head servo — 90° alone does not point straight ahead on this chassis. The default of `20` matches the reference program; adjust it for your own robot.

The browser's speed slider defaults to `25`, which is what Keyestudio's working program uses.

Always test with the wheels lifted off the table. The browser and firmware both issue stop commands when control is released or communication becomes stale.
