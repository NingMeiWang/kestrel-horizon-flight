# Kestrel Horizon

[![Make the best flight game on make.fun](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/competitions/best-flight-game-20261219-1200)
[![Rank](https://make.fun/badge/best-flight-game-20261219-1200/NingMeiWang/kestrel-horizon-flight/rank.svg)](https://make.fun/competitions/best-flight-game-20261219-1200)
[![Reward](https://make.fun/badge/best-flight-game-20261219-1200/NingMeiWang/kestrel-horizon-flight/reward.svg)](https://make.fun/competitions/best-flight-game-20261219-1200)

An original offline WebGL2 flight simulation game set across a sunlit alpine fjord archipelago, built for the [Make the best flight game](https://make.fun/competitions/best-flight-game-20261219-1200) competition on make.fun.

## Features

- **Zero external dependencies or network requests**: pure WebGL2, Canvas 2D illuminated avionics, and procedural Web Audio synthesizer in modular ES modules.
- **6-DOF Aerodynamics**: angle-of-attack lift and stall modeling, induced/parasitic drag, coordinated bank-to-turn dynamics, retractable landing gear, multi-stage flaps, airbrakes, fuel burn, G-load stress, and touchdown vertical-speed grading.
- **Three Selectable Missions**:
  1. **Alpine Ring Run** — high-speed fjord aerial gate course through mountain passes.
  2. **Island Runway Approach** — precision glideslope approach and landing on Kestrel Airfield RWY 09 with lit PAPI lights and crosswind.
  3. **Fjord Storm Recon & RTB** — low-altitude dusk canyon recon under fuel constraints with return to Fjord Strip.
- **Switchable Camera Views**: damped 3rd-person chase camera (`C`) and 3D glass-cockpit view with illuminated ADI, compass HSI, tactical radar, airspeed/altitude tapes, and flight-path vector.

## Controls

| Action | Keys / Mouse |
| --- | --- |
| Pitch / Roll | `W`/`S` & `A`/`D`, Arrow keys, or Mouse Yoke (`M` toggle) |
| Rudder (Yaw) | `Q` / `E` |
| Throttle / Afterburner | `Shift` / `Ctrl` (or `R` / `F` alt: `=` / `-`) |
| Landing Gear | `G` |
| Flaps | `F` |
| Airbrake | `B` |
| Switch Camera (Chase / Cockpit) | `C` |
| Switch Mission | `1`, `2`, `3` |
| Restart Mission | `R` |
| Mute / Unmute Audio | `U` |

## Run Locally

```bash
node serve.ts
# Open http://localhost:8080
```

## Build Dossier

```bash
MAKEFUN_OUTPUT_DIR=out node main.ts
```
