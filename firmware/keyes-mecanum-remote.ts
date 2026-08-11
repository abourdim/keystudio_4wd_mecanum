// MakeCode JavaScript firmware for KS4031 / KS4032 + micro:bit V2.
// In MakeCode: create a project, add the Bluetooth extension, switch to
// JavaScript, paste this file, then set No Pairing Required in Project Settings.
bluetooth.startUartService()
bluetooth.setTransmitPower(7)

const ADDR = 0x47
let lastCommand = input.runningTime()
let connected = false

function pwm(channel: number, on: number, off: number) {
    pins.i2cWriteBuffer(ADDR, pins.createBufferFromArray([0x06 + 4 * channel, on & 255]))
    pins.i2cWriteBuffer(ADDR, pins.createBufferFromArray([0x07 + 4 * channel, on >> 8]))
    pins.i2cWriteBuffer(ADDR, pins.createBufferFromArray([0x08 + 4 * channel, off & 255]))
    pins.i2cWriteBuffer(ADDR, pins.createBufferFromArray([0x09 + 4 * channel, off >> 8]))
}
function motor(dir: number, speed: number, a: number, b: number, enable: number) {
    let power = Math.map(Math.constrain(speed, 0, 255), 0, 255, 0, 4095)
    pwm(a, dir > 0 ? 4096 : 0, 0); pwm(b, dir < 0 ? 4096 : 0, 0); pwm(enable, 0, power)
}
function wheels(fl: number, fr: number, rl: number, rr: number, speed: number) {
    motor(fl, speed, 4, 3, 5); motor(fr, speed, 2, 1, 0)
    motor(rl, speed, 10, 9, 11); motor(rr, speed, 8, 7, 6)
}
function stop() { wheels(0, 0, 0, 0, 0) }
function drive(d: string, s: number) {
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
function servo(angle: number) { pins.servoWritePin(AnalogPin.P14, Math.constrain(angle, 0, 180)) }
function distance(): number {
    pins.digitalWritePin(DigitalPin.P15, 0); control.waitMicros(2)
    pins.digitalWritePin(DigitalPin.P15, 1); control.waitMicros(15); pins.digitalWritePin(DigitalPin.P15, 0)
    let t = pins.pulseIn(DigitalPin.P16, PulseValue.High, 35000)
    return Math.round(t * 0.017)
}

// PCA9685 startup, matching the supplied Keyestudio library.
pins.i2cWriteBuffer(ADDR, pins.createBufferFromArray([0x00, 0x00]))
pins.i2cWriteBuffer(ADDR, pins.createBufferFromArray([0xFA, 0, 0, 0, 0]))
pins.i2cWriteBuffer(ADDR, pins.createBufferFromArray([0x01, 0x04]))
pins.i2cWriteBuffer(ADDR, pins.createBufferFromArray([0x00, 0x01]))
basic.pause(5); stop(); servo(90)

bluetooth.onBluetoothConnected(function () { connected = true; lastCommand = input.runningTime(); bluetooth.uartWriteLine("VER K4-v1") })
bluetooth.onBluetoothDisconnected(function () { connected = false; stop() })
bluetooth.onUartDataReceived(serial.delimiters(Delimiters.NewLine), function () {
    let cmd = bluetooth.uartReadUntil(serial.delimiters(Delimiters.NewLine)).trim()
    let p = cmd.split(" "); lastCommand = input.runningTime()
    if (p[0] == "DRV") drive(p[1], parseInt(p[2]))
    else if (p[0] == "STOP") stop()
    else if (p[0] == "SERVO") servo(parseInt(p[1]))
    else if (p[0] == "LED") pwm(p[1] == "L" ? 12 : 13, 0, p[2] == "1" ? 4095 : 0)
    else if (p[0] == "HELLO") bluetooth.uartWriteLine("VER K4-v1")
})
basic.forever(function () {
    if (connected && input.runningTime() - lastCommand > 1500) stop()
    if (connected) {
        bluetooth.uartWriteLine("LINE " + pins.digitalReadPin(DigitalPin.P1) + " " + pins.digitalReadPin(DigitalPin.P2))
        bluetooth.uartWriteLine("DIST " + distance())
    }
    basic.pause(500)
})
