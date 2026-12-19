# Kestrel Horizon

[![Make the best flight game on make.fun](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/competitions/best-flight-game-20261219-1200)
[![Rank](https://make.fun/badge/best-flight-game-20261219-1200/NingMeiWang/kestrel-horizon-flight/rank.svg)](https://make.fun/competitions/best-flight-game-20261219-1200)
[![Reward](https://make.fun/badge/best-flight-game-20261219-1200/NingMeiWang/kestrel-horizon-flight/reward.svg)](https://make.fun/competitions/best-flight-game-20261219-1200)

An original offline WebGL2 combat flight simulation game set across a textured alpine fjord archipelago with three selectable fighter jets, an offshore landable aircraft carrier, a fjord canyon suspension bridge, War Thunder–style Mouse-Aim, and a phosphor-green military combat HUD. Built for the [Make the best flight game](https://make.fun/competitions/best-flight-game-20261219-1200) competition on make.fun.

## Features

- **Zero external dependencies or network requests**: pure WebGL2 with procedural PBR detail textures (terrain strata, riveted fighter skins, weathered runway & carrier decks), Canvas 2D military avionics, and procedural Web Audio synthesizer in modular ES files.
- **Three Selectable Combat Jets (`V` key or HUD selector)**:
  - **KF-21 Vanguard** — stealth air-superiority twin-tail fighter with Mach-diamond afterburners.
  - **VX-14 Kestrel** — ultra-agile forward-canard delta interceptor built for canyon runs.
  - **A-12 Ironhawk** — twin-turbine tactical striker with heavy armor, large fuel capacity, and ultra-stable carrier/runway handling.
- **Rich Alpine Fjord World & Landmarks**: coastal fighter airbases with lit PAPI glideslope lamps, hardened shelters, radar domes & lighthouse, landable offshore **Aircraft Carrier CVN-09 Solstice** with arresting wires, and a towering **Storm Fjord Suspension Bridge**.
- **Silky 6-DOF Flight Dynamics & War Thunder–Style Mouse-Aim**: 60Hz fixed aerodynamics with smooth sub-frame render interpolation for 144Hz/240Hz monitors, framerate-independent exponential chase camera, PD flight-instructor mouse aim with instant keyboard override, and 3D fighter cockpit view with holographic HUD combiner glass.
- **Phosphor-Green Combat HUD & Dual MFDs**: collimated pitch ladder, Flight Path Vector, rotating target lock-on brackets, AWACS radio comms ticker, rotating-sweep Tactical Radar MFD, and live top-down Aircraft Systems Schematic MFD.

## Controls (Zero Browser-Shortcut Conflicts)

| Action | Keys / Mouse |
| --- | --- |
| Mouse-Aim Flight Director | Move Mouse (ON by default, toggle with `M`) |
| Manual Pitch / Roll Override | `W`/`S` & `A`/`D`, or Arrow keys |
| Rudder (Yaw) | `Q` / `E` |
| Throttle Up / Afterburner | `Shift`, `=`, or Mouse Wheel Up |
| Throttle Down | `X`, `Z`, `-`, or Mouse Wheel Down |
| Switch Fighter Aircraft | `V` (`KF-21`, `VX-14`, `A-12`) |
| Switch Camera (Chase / 3D Cockpit) | `C` |
| Landing Gear / Flaps / Airbrake / Wheel Brake | `G` / `F` / `B` / `Space` |
| Switch Mission | `1`, `2`, `3` |
| Restart Mission / Mute Audio | `R` / `U` |

## Run Locally

```bash
node serve.ts
# Open http://localhost:8080
```

## Build Dossier

```bash
MAKEFUN_OUTPUT_DIR=out node main.ts
```
