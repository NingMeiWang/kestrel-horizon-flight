# Kestrel Horizon

[![Make the best flight game on make.fun](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/competitions/best-flight-game-20261219-1200)
[![Rank](https://make.fun/badge/best-flight-game-20261219-1200/NingMeiWang/kestrel-horizon-flight/rank.svg)](https://make.fun/competitions/best-flight-game-20261219-1200)
[![Reward](https://make.fun/badge/best-flight-game-20261219-1200/NingMeiWang/kestrel-horizon-flight/reward.svg)](https://make.fun/competitions/best-flight-game-20261219-1200)

An original offline **Three.js** PBR **Naval Air Combat** flight simulator set across a golden-dusk Pacific Volcanic Strait archipelago with carrier catapult ops, glowing 3D tactical intercept/SEAD target rings, hostile coastal SAM radar garrisons, Angel-Wing IR countermeasure flares, bingo-fuel & subsystem damage management, `CVN-09` deck pit-stop rearm/refuel, three selectable lofted jets, War Thunder–style Mouse-Aim, and an illuminated artificial-horizon avionics HUD. Built for the [Make the best flight game](https://make.fun/bounty/best-flight-game-20261219-1200) competition on make.fun.

## Features

- **Pacific Volcanic Strait Archipelago & PBR Naval Theater (100% Offline)**: vendored `three.module.min.js` with `ACESFilmicToneMapping`, dynamic `PMREMGenerator` sky reflections, Rayleigh/Mie atmosphere with self-shadowed clouds (`skyAndVfxShaders.js`), derivative-filtered (`fwidth`) Gerstner + FBM ocean with coastal surf foam & Kelvin ship wakes (`oceanShader.js`), five sculpted volcanic islands (`Kestrel Ridge`, `Basalt Citadel`, `Caldera Spire`, `West Headland`, `Beacon Stack`) with lighthouse, sea stacks, and three coastal SAM radar garrisons (`terrainBuilder.js`).
- **Three Original Spline-Lofted Combat Jets (`V` key)** (`airframeLofter.js`, `aircraftBuilder.js`):
  - **`YF-29 VANGUARD`** — 5th-gen blended-body stealth fleet interceptor with twin canted tails, gold canopy, and Mach shock-diamond afterburners.
  - **`VX-14 KESTREL`** — forward-swept wing + canard naval dogfighter with `9.2G` agility.
  - **`FA-19 IRONHAWK`** — gull-wing canted-tail heavy naval strike jet with 30mm heavy cannon, AGM ordnance, and rugged carrier gear.
- **5 Naval Combat Missions (`1`–`5`)** (`missions.js`):
  1. `1 · 起飞拦截` (`carrier-scramble`) — Steam catapult off `CVN-09`, fly through the intercept ring, and down 4 enemy fighters.
  2. `2 · 峡湾突防` (`strait-sead`) — Low-altitude volcanic canyon penetration to knock out 3 coastal SAM radar garrisons while decoying SAM launches.
  3. `3 · 舰队决战` (`fleet-strike`) — Penetrate AA flak crossfire to sink hostile flagship `CV-77 KRAKEN`.
  4. `4 · 战损迫降` (`bingo-trap`) — Damaged airframe at `21%` bingo fuel on short final for a **`CARRIER WIRE 3 TRAP`** (with taut arresting cable V-deflection!).
  5. `5 · 完整战役` (`full-campaign`) — Full sortie combining SAM SEAD, air-to-air intercept, `CV-77` strike, mid-sortie `CVN-09` deck pit-stop rearm/refuel, and final Wire 3 recovery.
- **Tactical Systems & Illuminated "Flown" Avionics** (`tacticalSystems.js`, `instruments.js`, `cockpitBuilder.js`):
  - **Incoming Hostile SAMs & Angel-Wing Countermeasure Flares (`Z` / `Tab` / `MMB`)** with golden additive flare blooms & smoke arcs that decoy locked SAMs.
  - **Bingo Fuel, Subsystem Damage (`ENG`/`TNK`/`HYD`/`FCS`) & `CVN-09` Deck Pit-Stop** rearm/refuel/repair.
  - **Illuminated Avionics Suite**: Live Artificial Horizon ADI attitude ball, dual `THR/EGT` & `FUEL/BINGO` arc gauges, Strait Coastline + RWR radar scope, and a full 3D riveted cockpit with dual live MFDs, collimated HUD combiner, and AoA indexer.

## Controls

| Action | Keys / Mouse |
| --- | --- |
| Autocannon / Homing Missile (Fox-2) | `LMB` or `Space` / `RMB` |
| Angel-Wing IR Countermeasure Flares | `Z`, `Tab`, or `Middle Mouse Button` |
| Mouse-Aim Director / Manual Stick | Move Mouse (toggle `M`) / `WASD` or Arrows |
| Rudder (Yaw) / Dorsal Airbrake | `Q` / `E` / `B` |
| Throttle & Afterburner / Decelerate | `Shift`, `=`, Wheel Up / `X`, `-`, Wheel Down |
| Switch Jet (`YF-29` / `VX-14` / `FA-19`) | `V` |
| Chase / 3D Fighter Cockpit | `C` |
| Landing Gear / Flaps | `G` / `F` |
| Missions `1`–`5` / Restart / Mute | `1`–`5` / `R` / `U` |

## Run Locally & Build Dossier

```bash
node serve.ts          # Open http://localhost:8080
MAKEFUN_OUTPUT_DIR=out node main.ts
```
