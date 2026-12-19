# Kestrel Horizon

[![Make the best flight game on make.fun](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/competitions/best-flight-game-20261219-1200)
[![Rank](https://make.fun/badge/best-flight-game-20261219-1200/NingMeiWang/kestrel-horizon-flight/rank.svg)](https://make.fun/competitions/best-flight-game-20261219-1200)
[![Reward](https://make.fun/badge/best-flight-game-20261219-1200/NingMeiWang/kestrel-horizon-flight/reward.svg)](https://make.fun/competitions/best-flight-game-20261219-1200)

An original offline **Three.js** PBR **Naval Air Combat** flight simulator set over a golden-sunset Pacific theater with carrier operations, live 20mm rotary cannon & homing missiles, anti-aircraft flak battles, Mach vapor cones, hinged dorsal speedbrakes, three selectable fighter jets, War Thunder–style Mouse-Aim, and a frameless phosphor-green DCS-style combat HUD. Built for the [Make the best flight game](https://make.fun/competitions/best-flight-game-20261219-1200) competition on make.fun.

## Features

- **Three.js PBR Naval Theater & Custom GLSL Shaders (100% Offline)**: vendored `three.module.min.js` with `ACESFilmicToneMapping`, dynamic `PMREMGenerator` sky reflections, Rayleigh/Mie sunset atmosphere with two-layer self-shadowed cumulus clouds (`skyAndVfxShaders.js`), derivative-filtered (`fwidth`) zero-moiré Gerstner + rotated FBM ocean & turbulent Kelvin V-wake shaders (`oceanShader.js`), and 1024px/2048px procedural Albedo + Sobel Normal + Roughness PBR textures (`textures.js`).
- **20-Station Spline-Lofted Airframes & 3D Riveted Cockpit**:
  - Continuous Catmull-Rom cross-section fuselage lofter, NACA supercritical airfoil wings, hollow caret/DSI intakes with turbofan disks, 14-petal serrated thrust-vectoring nozzles, and translucent bubble canopies with ACES ejection seat & pilot figure (`airframeLofter.js`, `aircraftBuilder.js`).
  - Full 3D fighter cockpit (`cockpitBuilder.js`) with 32-rivet canopy arch, grab handles, AoA indexer, chamfered hexagonal green HUD combiner glass, backlit UFC keypad, and dual live 20-OSB 3D MFD screens.
- **Asymmetric Supercarrier Strike Group vs. Hostile Armada (`fleetBuilder.js`)**:
  - Friendly **`CVN-09 VANGUARD`** (`9.5°` angled landing deck, 5 folded-wing parked deck jets, drifting bow catapult steam, 4 raised steel arresting wires, hydraulic JBDs, 3D lattice radar masts, port-side IFLOLS meatball lights, escort stealth Aegis destroyers) — launch off the deck and recover for a **`CARRIER WIRE 3 TRAP`**.
  - Hostile **`CV-77 IRONCLAD`** + stealth AA cruisers + twin-tail aggressor interceptors firing incandescent CIWS tracer salvos & volumetric FBM cauliflower flak bursts with blackbody detonation cores.
- **Live Naval Combat Weapons**:
  - **20mm Rotary Autocannon (`LMB` / `Space`)** with rapid glowing tracer bolts, nose muzzle flash, and cannon lead pipper.
  - **Lock-On Homing Missiles (`RMB`)** with nose-cone seeker acquisition (`SCAN` -> crimson `LOCK`), underwing launch, curling FBM-eroded white smoke ribbons, and multi-layer blackbody explosions.
- **Three Selectable Lofted PBR Combat Jets (`V` key)**:
  - **KF-21 Vanguard** — 5th-gen blended-body stealth twin-tail fighter with gold canopy & 5-ring sapphire-violet Mach shock-diamond twin afterburners.
  - **VX-14 Kestrel** — agile forward-canard compound-delta naval interceptor.
  - **A-12 Ironhawk** — twin-turbine heavy naval striker with 7-barrel nose Gatling cannon, spun-titanium high turbofan nacelles, and rugged carrier handling.
- **Visceral Acceleration & Deceleration Effects**: dynamic Mach FOV expansion, over-wing LERX transonic condensation mist & feathered Prandtl-Glauert shock skirt, screen-edge speed streaks, dynamic tail afterburner lighting, **recessed hydraulic dorsal speedbrake**, and forward braking inertia camera shift.
- **Silky 144Hz/240Hz Frame Interpolation & Dark-Keylined Frameless HUD**: 60Hz fixed 6-DOF aerodynamics with sub-frame SLERP interpolation, exponential camera smoothing, War Thunder–style Mouse-Aim (`M`), collimated cockpit HUD mode, and frameless phosphor-green `HDG`/`IAS`/`ALT` vector brackets (`instruments.js`).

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
