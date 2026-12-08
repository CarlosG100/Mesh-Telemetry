# PX4 firmware for the MicoAir743v2-AIO-45A

The drones run a custom PX4 v1.17.0 build. MicoAir's stock PX4 1.16.2 firmware has no driver for the QMC5883P compass on the HGLRC M100-5883P GPS, so the compass is never detected on stock firmware.

## Download

The prebuilt firmware file is attached to the GitHub Release **px4-micoair-v1.17.0-qmc5883p**
(Releases page: https://github.com/Drones-dev/ANDY-8-mesh-firmware/releases).

| File | Use | SHA-256 |
|---|---|---|
| `micoair_h743-v2_default.px4` | Load in QGroundControl (Firmware → Advanced → Custom firmware file) | `6a7aa0a6fe1793cb31a0679ca478687a5b3dae055a631c70e1f284b465776ab0` |

The bootloader (`MicoAir743v2_PX4-1.16.2_Bootloader+Firmware.bin`, flashed at `0x08000000`) comes from MicoAir: https://micoair.com/docs/loading-firmware-micoair743/

Build details: PX4 tag `v1.17.0`, commit `d6f12ad1c4f70ad3230afd7d86e971421e02fef4`, target `micoair_h743-v2_default`, board ID 1179.

## Flashing

1. Hold BOOT while plugging in USB (DFU mode). In STM32CubeProgrammer, erase the chip and flash the MicoAir bootloader `.bin` at `0x08000000`.
2. Replug. In QGroundControl: Vehicle Setup → Firmware → Advanced → Custom firmware file, and choose `micoair_h743-v2_default.px4`.
3. In the MAVLink Console, `dmesg` must show `qmc5883p` on I2C bus 1, address 0x2C, at every boot.

## Rebuilding

On Linux or WSL (https://docs.px4.io/main/en/dev_setup/building_px4.html):

```
git clone --recursive https://github.com/PX4/PX4-Autopilot.git
cd PX4-Autopilot
git checkout v1.17.0 && git submodule update --init --recursive
make micoair_h743-v2_default boardconfig   # Drivers > Magnetometer > QMC5883P
make micoair_h743-v2_default
```

Output: `build/micoair_h743-v2_default/micoair_h743-v2_default.px4` and `.bin`. The driver must also start at boot (`qmc5883p -X -q start` in the board's sensor start-up script); confirm with `dmesg` after flashing.
