// Kestrel Horizon V4 — Three.js Naval Air Combat main loop with 60Hz fixed physics,
// 144Hz/240Hz sub-frame pose interpolation, real CVN-09 steam catapult takeoff,
// live LMB/RMB weapons with visceral hit/kill feedback, and 4-layer procedural WebAudio.

import { CAMERA_MODES, SIM_STEP } from './config.js';
import { clamp, quatSlerp, v3Lerp } from './math3d.js';
import {
  computeMouseAimControls,
  createAircraftState,
  cycleAircraftType,
  resetAircraftState,
  setAircraftType,
  stepAircraftPhysics,
  triggerCatapultLaunch,
} from './aerodynamics.js';
import { createMissionState, MISSION_DEFS, stepMission } from './missions.js';
import { createCombatState, stepCombat } from './combat.js';
import { createCameraState, snapCameraToAircraft, updateCamera } from './camera.js';
import { FlightRenderer } from './renderer.js';
import { AvionicsHUD } from './instruments.js';
import { FlightAudio } from './audio.js';
import { FlightInput } from './input.js';
import { stageDeterministicShot } from './shots.js';

const glCanvas = document.getElementById('gl-canvas');
const hudCanvas = document.getElementById('hud-canvas');
const statusEl = document.getElementById('status');
const quickControls = document.getElementById('quick-controls');
const launchBanner = document.getElementById('launch-banner');
const launchDesc = document.getElementById('launch-desc');
const btnLaunch = document.getElementById('btn-launch');
const debriefCard = document.getElementById('debrief-card');
const debriefKicker = document.getElementById('debrief-kicker');
const debriefGrade = document.getElementById('debrief-grade');
const debriefCause = document.getElementById('debrief-cause');
const statFpm = document.getElementById('stat-fpm');
const statKills = document.getElementById('stat-gates');
const statFuel = document.getElementById('stat-fuel');
const statHull = document.getElementById('stat-hull');
const statTime = document.getElementById('stat-time');
const statScore = document.getElementById('stat-score');

const renderer = new FlightRenderer(glCanvas);
const hud = new AvionicsHUD(hudCanvas);
const audio = new FlightAudio();
const aircraft = createAircraftState('kf21');
const camera = createCameraState();

let mission = createMissionState('carrier-scramble');
let combat = createCombatState(mission.def);
let simTime = 0;
let accumulator = 0;
let lastFrameMs = 0;
let awaitingLaunch = true;
let shotMode = null;
let cachedAspect = 16 / 9;

const renderPos = [0, 0, 0];
const renderQuat = [0, 0, 0, 1];

function announce(text) {
  if (statusEl) statusEl.textContent = text;
}

function syncCanvasSizes() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.max(320, Math.round(window.innerWidth * dpr));
  const h = Math.max(240, Math.round(window.innerHeight * dpr));
  renderer.resize(w, h);
  hud.resize(w, h);
  cachedAspect = w / h;
  return cachedAspect;
}

function syncQuickButtons() {
  for (const btn of quickControls.querySelectorAll('[data-mission]')) {
    btn.classList.toggle('active', btn.dataset.mission === mission.def.id);
  }
  for (const btn of document.querySelectorAll('[data-brief-mission]')) {
    btn.classList.toggle('active', btn.dataset.briefMission === mission.def.id);
  }
  for (const btn of document.querySelectorAll('[data-aircraft]')) {
    btn.classList.toggle('active', btn.dataset.aircraft === aircraft.aircraftId);
  }
  if (btnLaunch) {
    btnLaunch.textContent =
      mission.def.id === 'carrier-scramble'
        ? '弹射起飞 · LAUNCH SORTIE'
        : mission.def.id === 'fleet-strike'
          ? '开始轰炸 · LAUNCH STRIKE'
          : '开始着舰 · START FINAL';
  }
  const camBtn = document.getElementById('btn-cam');
  if (camBtn) camBtn.textContent = camera.mode === CAMERA_MODES.COCKPIT ? 'C · Chase' : 'C · Cockpit';
  const gearBtn = document.getElementById('btn-gear');
  if (gearBtn) gearBtn.classList.toggle('active', aircraft.gearDown);
  const flapBtn = document.getElementById('btn-flaps');
  if (flapBtn) {
    flapBtn.classList.toggle('active', aircraft.flaps > 0);
    flapBtn.textContent = `F · Flaps ${aircraft.flaps}`;
  }
  const yokeBtn = document.getElementById('btn-yoke');
  if (yokeBtn) {
    yokeBtn.classList.toggle('active', input.mouseYoke);
    yokeBtn.textContent = input.mouseYoke ? 'M · M-Aim ON' : 'M · M-Aim OFF';
  }
  const muteBtn = document.getElementById('btn-mute');
  if (muteBtn) muteBtn.textContent = audio.muted ? 'U · Muted' : 'U · Audio';
}

function fireCatapultIfReady() {
  if (aircraft.catapultReady && triggerCatapultLaunch(aircraft)) {
    audio.playCatapultLaunch();
    mission.bannerText = 'CATAPULT SHOT · PULL UP & ENGAGE BANDITS!';
    mission.bannerTimer = 2.8;
    syncQuickButtons();
  }
}

function dismissBriefingAndLaunch() {
  if (!awaitingLaunch || shotMode) return;
  awaitingLaunch = false;
  launchBanner.classList.add('hidden');
  fireCatapultIfReady();
}

function renderDebriefCard() {
  if (!mission.debrief) {
    debriefCard.classList.add('hidden');
    debriefCard.classList.remove('failed');
    return;
  }
  const d = mission.debrief;
  const failed = mission.status === 'failed';
  debriefCard.classList.remove('hidden');
  debriefCard.classList.toggle('failed', failed);
  debriefKicker.textContent = failed ? 'COMBAT LOSS REPORT' : `${mission.def.name} · DEBRIEF`;
  debriefGrade.textContent = d.grade;
  debriefCause.textContent = d.cause;
  statFpm.textContent = d.touchdownFpm > 0 ? `-${d.touchdownFpm} FPM` : failed ? 'IMPACT' : 'AIRBORNE';
  statKills.textContent = d.killsText;
  statFuel.textContent = `${d.fuelLeft}%`;
  statHull.textContent = `${d.hullLeft}%`;
  const m = Math.floor(d.timeSec / 60);
  const s = Math.floor(d.timeSec % 60);
  statTime.textContent = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  statScore.textContent = d.score.toLocaleString('en-US');
}

function loadMission(missionId, startInCockpit = false, dismissLaunch = true) {
  mission = createMissionState(missionId);
  combat = createCombatState(mission.def);
  resetAircraftState(aircraft, mission.def.spawn);
  camera.mode = startInCockpit ? CAMERA_MODES.COCKPIT : CAMERA_MODES.CHASE;
  snapCameraToAircraft(camera, aircraft);
  if (launchDesc) launchDesc.textContent = mission.def.subtitle;
  if (dismissLaunch) {
    awaitingLaunch = false;
    launchBanner.classList.add('hidden');
    fireCatapultIfReady();
  }
  debriefCard.classList.add('hidden');
  syncQuickButtons();
  announce(`Mission loaded: ${mission.def.name}`);
}

const input = new FlightInput(glCanvas, {
  onUserInteract() {
    audio.unlock();
    if (awaitingLaunch && !shotMode) {
      dismissBriefingAndLaunch();
    }
  },
  onToggleCamera() {
    camera.mode = camera.mode === CAMERA_MODES.CHASE ? CAMERA_MODES.COCKPIT : CAMERA_MODES.CHASE;
    snapCameraToAircraft(camera, aircraft);
    audio.playSwitchClick();
    syncQuickButtons();
  },
  onToggleGear() {
    aircraft.gearDown = !aircraft.gearDown;
    aircraft.autoRetractPending = false;
    audio.playSwitchClick();
    syncQuickButtons();
  },
  onCycleFlaps() {
    aircraft.flaps = (aircraft.flaps + 1) % 3;
    aircraft.autoRetractPending = false;
    audio.playSwitchClick();
    syncQuickButtons();
  },
  onToggleBrake() {
    aircraft.airbrake = !aircraft.airbrake;
    audio.playSwitchClick();
  },
  onCycleAircraft() {
    const spec = cycleAircraftType(aircraft);
    mission.bannerText = `AIRFRAME ACTIVE: ${spec.name} · ${spec.role}`;
    mission.bannerTimer = 2.4;
    audio.playSwitchClick();
    syncQuickButtons();
    announce(`Switched aircraft to ${spec.name}`);
  },
  onToggleMouseAim() {
    audio.playSwitchClick();
    syncQuickButtons();
  },
  onToggleMute() {
    audio.setMuted(!audio.muted);
    syncQuickButtons();
  },
  onRestart() {
    loadMission(mission.def.id, camera.mode === CAMERA_MODES.COCKPIT, true);
  },
  onSelectMission(id) {
    loadMission(id, id === 'carrier-recovery', true);
  },
});

for (const btn of quickControls.querySelectorAll('[data-mission]')) {
  btn.addEventListener('click', () => {
    audio.unlock();
    const id = btn.dataset.mission;
    loadMission(id, id === 'carrier-recovery', true);
  });
}
for (const btn of document.querySelectorAll('[data-brief-mission]')) {
  btn.addEventListener('click', () => {
    audio.unlock();
    const id = btn.dataset.briefMission;
    loadMission(id, id === 'carrier-recovery', false);
    audio.playSwitchClick();
  });
}
for (const btn of document.querySelectorAll('[data-aircraft]')) {
  btn.addEventListener('click', () => {
    audio.unlock();
    const spec = setAircraftType(aircraft, btn.dataset.aircraft);
    mission.bannerText = `AIRFRAME ACTIVE: ${spec.name} · ${spec.role}`;
    mission.bannerTimer = 2.4;
    audio.playSwitchClick();
    syncQuickButtons();
  });
}
document.getElementById('btn-cam').addEventListener('click', () => input.callbacks.onToggleCamera());
document.getElementById('btn-gear').addEventListener('click', () => input.callbacks.onToggleGear());
document.getElementById('btn-flaps').addEventListener('click', () => input.callbacks.onCycleFlaps());
document.getElementById('btn-yoke').addEventListener('click', () => {
  input.mouseYoke = !input.mouseYoke;
  syncQuickButtons();
});
document.getElementById('btn-mute').addEventListener('click', () => input.callbacks.onToggleMute());
if (btnLaunch) {
  btnLaunch.addEventListener('click', () => {
    audio.unlock();
    dismissBriefingAndLaunch();
  });
}
document.getElementById('btn-launch-cockpit').addEventListener('click', () => {
  audio.unlock();
  loadMission('carrier-recovery', true, true);
});
document.getElementById('btn-retry').addEventListener('click', () => {
  audio.unlock();
  loadMission(mission.def.id, camera.mode === CAMERA_MODES.COCKPIT, true);
});
document.getElementById('btn-next').addEventListener('click', () => {
  audio.unlock();
  const idx = MISSION_DEFS.findIndex((m) => m.id === mission.def.id);
  const next = MISSION_DEFS[(idx + 1) % MISSION_DEFS.length];
  loadMission(next.id, next.id === 'carrier-recovery', true);
});

window.addEventListener('resize', () => {
  const aspect = syncCanvasSizes();
  if (shotMode) {
    updateCamera(camera, aircraft, SIM_STEP, aspect, simTime, aircraft.pos, aircraft.quat, combat);
    renderer.render(camera, aircraft, mission, combat, simTime, aircraft.pos, aircraft.quat);
    hud.render(camera, aircraft, mission, combat, input, simTime, false);
  }
});

// Deterministic screenshot mode (?shot=chase|cockpit|canyon|debrief)
const params = new URLSearchParams(window.location.search);
shotMode = params.get('shot');

if (shotMode) {
  const aspect = syncCanvasSizes();
  awaitingLaunch = false;
  launchBanner.classList.add('hidden');
  quickControls.classList.add('hidden-bar');
  const staged = stageDeterministicShot(shotMode, aircraft, camera, aspect);
  mission = staged.mission;
  combat = staged.combat;
  simTime = staged.timeSec;
  renderDebriefCard();
  renderer.render(camera, aircraft, mission, combat, simTime, aircraft.pos, aircraft.quat);
  hud.render(camera, aircraft, mission, combat, input, simTime, false);
  window.__KESTREL_READY__ = true;
} else {
  syncCanvasSizes();
  loadMission('carrier-scramble', false, false);
  launchBanner.classList.remove('hidden');

  // Expose minimal read-only state hook for automated live playtest verification
  window.__KESTREL_DEBUG__ = () => ({
    missionId: mission.def.id,
    aircraftId: aircraft.aircraftId,
    awaitingLaunch,
    onGround: aircraft.onGround,
    catapultReady: aircraft.catapultReady,
    catapultBoostTimer: aircraft.catapultBoostTimer,
    pos: [...aircraft.pos],
    iasKt: aircraft.iasKt,
    gearDown: aircraft.gearDown,
    flaps: aircraft.flaps,
    crashed: aircraft.crashed,
    hitSparks: combat.hitSparks.length,
    shockwaves: combat.shockwaves.length,
  });

  function frame(nowMs) {
    const dtRaw = lastFrameMs ? Math.min(0.05, (nowMs - lastFrameMs) / 1000) : SIM_STEP;
    lastFrameMs = nowMs;
    input.updateSmoothing(dtRaw);
    accumulator += dtRaw;

    while (accumulator >= SIM_STEP) {
      accumulator -= SIM_STEP;
      simTime += SIM_STEP;

      if (awaitingLaunch) {
        // Hold aircraft stationary on CVN-09 Catapult #1 (or level preview without fuel burn) while briefing is open!
        if (!aircraft.onGround) {
          const savedFuel = aircraft.fuel;
          const autoCtrl = {
            pitch: -aircraft.pitchDeg * 0.04,
            roll: -aircraft.rollDeg * 0.04,
            yaw: 0,
            throttleDelta: 0,
            throttleStep: 0,
            wheelBrakes: false,
          };
          stepAircraftPhysics(aircraft, autoCtrl, SIM_STEP, [0, 0, 0], 0);
          aircraft.fuel = savedFuel;
        } else {
          aircraft.prevPos[0] = aircraft.pos[0];
          aircraft.prevPos[1] = aircraft.pos[1];
          aircraft.prevPos[2] = aircraft.pos[2];
          aircraft.prevQuat[0] = aircraft.quat[0];
          aircraft.prevQuat[1] = aircraft.quat[1];
          aircraft.prevQuat[2] = aircraft.quat[2];
          aircraft.prevQuat[3] = aircraft.quat[3];
        }
        stepCombat(combat, aircraft, mission, SIM_STEP, simTime, { fireCannon: false, fireMissile: false });
      } else {
        const mouseAimCmd =
          input.mouseYoke && input.mouseActive
            ? computeMouseAimControls(aircraft, camera, input.smoothMouseX, input.smoothMouseY)
            : null;
        const controls = input.sampleControls(mouseAimCmd);
        const prevLanded = aircraft.landed;
        const prevCrashed = aircraft.crashed;
        const prevGear = aircraft.gearDown;
        const prevFlaps = aircraft.flaps;

        stepAircraftPhysics(aircraft, controls, SIM_STEP, mission.def.wind, mission.def.turbulence);
        if (prevGear !== aircraft.gearDown || prevFlaps !== aircraft.flaps) {
          syncQuickButtons();
        }

        const cEvt = stepCombat(combat, aircraft, mission, SIM_STEP, simTime, controls);
        if (cEvt.cannonFired) audio.playCannonShot(cEvt.cannonHeavy);
        if (cEvt.missileFired) audio.playMissileLaunch();
        if (cEvt.lockAcquired) audio.playLockTone();
        if (cEvt.kill) {
          audio.playHitConfirm(true, cEvt.missileHit);
          audio.playExplosion(true);
        } else if (cEvt.hit) {
          audio.playHitConfirm(false, cEvt.missileHit);
          audio.playExplosion(false);
        }

        const mEvt = stepMission(mission, aircraft, combat, SIM_STEP);
        if (mEvt?.event === 'ring') audio.playRingChime();
        if (!prevLanded && aircraft.landed) audio.playTouchdown(aircraft.wireNumber || 3);
        if (!prevCrashed && aircraft.crashed) audio.playCrash();
        if (mission.debrief && debriefCard.classList.contains('hidden')) {
          renderDebriefCard();
          if (aircraft.stoppedOnRunway) {
            camera.mode = CAMERA_MODES.ORBIT;
            camera.orbitYaw = 2.44;
            camera.orbitPitch = 0.14;
          }
        }
      }
      if (camera.mode === CAMERA_MODES.ORBIT) {
        camera.orbitYaw += SIM_STEP * 0.22;
      }
    }

    // Sub-frame interpolation for silky 144Hz/240Hz displays
    const alpha = clamp(accumulator / SIM_STEP, 0, 1);
    v3Lerp(aircraft.prevPos, aircraft.pos, alpha, renderPos);
    quatSlerp(aircraft.prevQuat, aircraft.quat, alpha, renderQuat);

    updateCamera(camera, aircraft, dtRaw, cachedAspect, simTime, renderPos, renderQuat, combat);
    renderer.render(camera, aircraft, mission, combat, simTime, renderPos, renderQuat);
    hud.render(camera, aircraft, mission, combat, input, simTime, !awaitingLaunch && !mission.debrief);
    audio.update(aircraft);
    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
}
