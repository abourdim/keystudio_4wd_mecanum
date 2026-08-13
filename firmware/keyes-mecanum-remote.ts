// MakeCode JavaScript firmware for the Keyestudio 4WD Mecanum robot + micro:bit V2.
// In MakeCode: create a project, add the Bluetooth extension and the MecanumRobot V2
// extension (github:keyestudio2019/mecanum_robot_v2), switch to JavaScript, paste this
// file, then set No Pairing Required in Project Settings.
//
// This board uses the *V2* extension -- namespace mecanumRobotV2. The older
// mecanumRobot (V1) extension compiles fine against it and then does nothing at all,
// because its driver lives at a different I2C address. Silent, not an error.
bluetooth.startUartService()
bluetooth.setTransmitPower(7)

// Mechanical trim for the head servo: 90 alone does not point straight ahead.
const SERVO_OFFSET = 20
let lastCommand = input.runningTime()
let connected = false

// "| 0" turns the NaN from a malformed command into a harmless 0 rather than
// letting it reach the motors.
function clamp(v: number, lo: number, hi: number): number {
    return Math.constrain(v | 0, lo, hi)
}
function wheel(which: LR, dir: number, s: number) {
    if (dir == 0) {
        mecanumRobotV2.Motor(which, MD.Forward, 0)
    } else if (dir > 0) {
        mecanumRobotV2.Motor(which, MD.Forward, s)
    } else {
        mecanumRobotV2.Motor(which, MD.Back, s)
    }
}
// Wheel order: upper-left, lower-left, upper-right, lower-right.
function wheels(ul: number, ll: number, ur: number, lr: number, s: number) {
    wheel(LR.Upper_left, ul, s)
    wheel(LR.Lower_left, ll, s)
    wheel(LR.Upper_right, ur, s)
    wheel(LR.Lower_right, lr, s)
}
function stop() {
    mecanumRobotV2.state()
}
// Ultrasonic read proven on this robot (66, 35, 51 cm, and 67 cm after a
// reconnection). It differs from mecanumRobotV2.ultra() in using a 15us
// trigger instead of 10us and setting PullNone on the ECHO pin as well as the
// trigger; 10us is the datasheet minimum and clone modules are often marginal
// there. The extension's version is kept as a fallback below -- it has simply
// never been observed working here, which is not the same as being broken.
function ultraRaw(): number {
    pins.setPull(DigitalPin.P15, PinPullMode.PullNone)
    pins.setPull(DigitalPin.P16, PinPullMode.PullNone)
    pins.digitalWritePin(DigitalPin.P15, 0); control.waitMicros(2)
    pins.digitalWritePin(DigitalPin.P15, 1); control.waitMicros(15)
    pins.digitalWritePin(DigitalPin.P15, 0)
    let t = pins.pulseIn(DigitalPin.P16, PulseValue.High, 35000)
    return Math.round(t * 0.017)
}
function servo(angle: number) {
    mecanumRobotV2.setServo(clamp(angle + SERVO_OFFSET, 0, 180))
}
// Copied from the known-working Keyestudio program rather than derived -- strafing
// and the diagonals depend on each mecanum wheel's roller orientation.
function drive(d: string, speed: number) {
    let s = clamp(speed, 0, 100)
    if (d == "f") wheels(1, 1, 1, 1, s)
    else if (d == "b") wheels(-1, -1, -1, -1, s)
    else if (d == "l") wheels(-1, 1, 1, -1, s)
    else if (d == "r") wheels(1, -1, -1, 1, s)
    else if (d == "fl") wheels(0, 1, 1, 0, s)
    else if (d == "fr") wheels(1, 0, 0, 1, s)
    else if (d == "bl") wheels(-1, 0, 0, -1, s)
    else if (d == "br") wheels(0, -1, -1, 0, s)
    else stop()
}

// The three line sensors are on P3, P4 and P10 -- all LED-matrix row/column
// drivers. With the display enabled those pins are multiplexed and a digital
// read returns garbage, so LineTracking() would report noise. This firmware
// never draws on the matrix, so switching it off costs nothing.
led.enable(false)

stop()
servo(90)

bluetooth.onBluetoothConnected(function () {
    connected = true
    lastCommand = input.runningTime()
    bluetooth.uartWriteLine("VER K4-v4")
})
bluetooth.onBluetoothDisconnected(function () {
    connected = false
    stop()
})
bluetooth.onUartDataReceived(serial.delimiters(Delimiters.NewLine), function () {
    let cmd = bluetooth.uartReadUntil(serial.delimiters(Delimiters.NewLine)).trim()
    let p = cmd.split(" ")
    lastCommand = input.runningTime()
    if (p[0] == "DRV") {
        drive(p[1], parseInt(p[2]))
    } else if (p[0] == "STOP") {
        stop()
    } else if (p[0] == "SERVO") {
        servo(parseInt(p[1]))
    } else if (p[0] == "LED") {
        let side = LedCount.Left
        if (p[1] == "R") side = LedCount.Right
        if (p[2] == "1") mecanumRobotV2.setLed(side, LedState.ON)
        else mecanumRobotV2.setLed(side, LedState.OFF)
    } else if (p[0] == "HELLO") {
        bluetooth.uartWriteLine("VER K4-v4")
    }
    // Echoed for every command so the browser can prove the receive path works
    // instead of inferring it from whether the robot happened to move.
    bluetooth.uartWriteLine("ACK " + p[0])
})

// Watchdog stays on its own fast loop so a stale link still stops the wheels
// quickly, independent of how long the telemetry loop is blocked.
basic.forever(function () {
    if (connected && input.runningTime() - lastCommand > 1500) stop()
    basic.pause(200)
})
// Telemetry is deliberately slow: the ultrasonic read blocks, and running it too
// often starves the BLE stack until it drops the GATT link.
basic.forever(function () {
    if (connected) {
        bluetooth.uartWriteLine("LINE " + mecanumRobotV2.LineTracking(LT.Left) + " " + mecanumRobotV2.LineTracking(LT.Center) + " " + mecanumRobotV2.LineTracking(LT.Right))
        let cm = ultraRaw()
        if (cm <= 0) cm = mecanumRobotV2.ultra()
        if (cm > 0) bluetooth.uartWriteLine("DIST " + cm)
        basic.pause(1000)
    } else {
        basic.pause(250)
    }
})
