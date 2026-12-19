# Kestrel Horizon

[![Make the best flight game on make.fun](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/competitions/best-flight-game-20261219-1200)
[![Rank](https://make.fun/badge/best-flight-game-20261219-1200/NingMeiWang/kestrel-horizon-flight/rank.svg)](https://make.fun/competitions/best-flight-game-20261219-1200)
[![Reward](https://make.fun/badge/best-flight-game-20261219-1200/NingMeiWang/kestrel-horizon-flight/reward.svg)](https://make.fun/competitions/best-flight-game-20261219-1200)

An original offline **Three.js** PBR **Naval Air Combat** flight simulator set over a golden-sunset Pacific theater with carrier operations, live 20mm rotary cannon & homing missiles, anti-aircraft flak battles, Mach vapor cones, hinged dorsal speedbrakes, three selectable fighter jets, War Thunder–style Mouse-Aim, and a frameless phosphor-green DCS-style combat HUD. Built for the [Make the best flight game](https://make.fun/competitions/best-flight-game-20261219-1200) competition on make.fun.

## Features

- **Three.js PBR Naval Theater (100% Offline)**: vendored `three.module.min.js` with `ACESFilmicToneMapping`, `PMREMGenerator` sky reflections, custom GLSL sunset sky dome & animated wave ocean, and procedural offline canvas PBR textures (`aircraftSkin`, `friendlyDeck`, `enemyDeck`, smoke & optical flares).
- **Carrier Strike Group vs. Hostile Armada**:
  - Friendly **`CVN-09 VANGUARD`** (angled flight deck, catapult tracks, 4 arresting wires, live optical landing lights, rotating radar, escort destroyers) — fly off the deck and land back for a **`CARRIER WIRE 3 TRAP`**.
  - Hostile **`CV-77 IRONCLAD`** + AA escort cruisers + patrolling hostile delta interceptors firing glowing AA tracer streams & dark orange-core flak clouds into the dusk sky.
- **Live Naval Combat Weapons**:
  - **20mm Rotary Autocannon (`LMB` / `Space`)** with rapid glowing tracer bolts, nose muzzle flash, and cannon lead pipper.
  - **Lock-On Homing Missiles (`RMB`)** with nose-cone seeker acquisition (`SCAN` -> crimson `LOCK`), underwing launch, thick twisting white smoke ribbons, and multi-ring fiery explosions.
- **Three Selectable PBR Combat Jets (`V` key)**:
  - **KF-21 Vanguard** — stealth air-superiority twin-tail fighter with gold canopy & Mach-diamond twin afterburners.
  - **VX-14 Kestrel** — ultra-agile forward-canard delta interceptor.
  - **A-12 Ironhawk** — twin-turbine tactical striker with high-mounted nacelles, extra armor, and steady carrier handling.
- **Visceral Acceleration & Deceleration Effects**: dynamic Mach FOV expansion, translucent **Prandtl-Glauert vapor cone**, screen-edge speed streaks, dynamic tail afterburner lighting, **visibly hinged dorsal speedbrake**, and forward braking inertia camera shift.
- **Silky 144Hz/240Hz Frame Interpolation & Frameless Combat HUD**: 60Hz fixed 6-DOF aerodynamics with sub-frame SLERP interpolation, exponential camera smoothing, War Thunder–style Mouse-Aim (`M`), and frameless phosphor-green `HDG`/`IAS`/`ALT` tapes with rotating Naval Radar and live Aircraft Schematic MFDs.

## Controls (Zero Chrome Shortcut Conflicts)

| Action | Keys / Mouse |
| --- | --- |
| 20mm Rotary Autocannon | `Left Mouse Button` or `Space` |
| Lock-On Homing Missile | `Right Mouse Button` |
| Mouse-Aim Flight Director | Move Mouse (ON by default, toggle `M`) |
| Manual Pitch / Roll Override | `W`/`S` & `A`/`D`, or Arrow keys |
| Rudder (Yaw) | `Q` / `E` |
| Throttle / Mach Afterburner | `Shift`, `=`, or Mouse Wheel Up |
| Throttle Down / Decelerate | `X`, `Z`, `-`, or Mouse Wheel Down |
| Dorsal Airbrake | `B` |
| Switch Fighter Jet (`KF-21` / `VX-14` / `A-12`) | `V` |
| Chase / 3D Fighter Cockpit | `C` |
| Landing Gear / Flaps | `G` / `F` |
| Missions (`Scramble` / `Strike CV-77` / `Carrier Trap`) | `1` / `2` / `3` |
| Restart Sortie / Mute Audio | `R` / `U` |

## Run Locally

```bash
node serve.ts
# Open http://localhost:8080
```

## Build Dossier

```bash
MAKEFUN_OUTPUT_DIR=out node main.ts
```
