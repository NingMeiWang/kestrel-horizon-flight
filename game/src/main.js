// Kestrel Horizon — main game orchestration, simulation loop, and UI wiring.

import { CAMERA_MODES, SIM_STEP } from './config.js';
import { createAircraftState, resetAircraftState, stepAircraftPhysics } from './aerodynamics.js';
import { createMissionState, MISSION_DEFS, stepMission } from './missions.js';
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
const debriefCard = document.getElementById('debrief-card');
const debriefKicker = document.getElementById('debrief-kicker');
const debriefGrade = document.getElementById('debrief-grade');
const debriefCause = document.getElementById('debrief-cause');
const statFpm = document.getElementById('stat-fpm');
const statGates = document.getElementById('stat-gates');
const statFuel = document.getElementById('stat-fuel');
const statHull = document.getElementById('stat-hull');
const statTime = document.getElementById('stat-time');
const statScore = document.getElementById('stat-score');

const renderer = new FlightRenderer(glCanvas);
const hud = new AvionicsHUD(hudCanvas);
const audio = new FlightAudio();
const aircraft = createAircraftState();
const camera = createCameraState();

let mission = createMissionState('alpine-rings');
let simTime = 0;
let accumulator = 0;
let lastFrameMs = 0;
let awaitingLaunch = true;
let shotMode = null;

function announce(text) {
  if (statusEl) statusEl.textContent = text;
}

function getViewportSize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.max(320, Math.round(window.innerWidth * dpr));
  const h = Math.max(240, Math.round(window.innerHeight * dpr));
  return { w, h, aspect: w / h };
}

function syncCanvasSizes() {
  const { w, h, aspect } = getViewportSize();
  renderer.resize(w, h);
  hud.resize(w, h);
  return aspect;
}

function syncQuickButtons() {
  for (const btn of quickControls.querySelectorAll('[data-mission]')) {
    btn.classList.toggle('active', btn.dataset.mission === mission.def.id);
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
  if (yokeBtn) yokeBtn.classList.toggle('active', input.mouseYoke);
  const muteBtn = document.getElementById('btn-mute');
  if (muteBtn) muteBtn.textContent = audio.muted ? 'U · Muted' : 'U · Audio';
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
  debriefKicker.textContent = failed ? 'FLIGHT INCIDENT REPORT' : `${mission.def.name} · DEBRIEF`;
  debriefGrade.textContent = d.grade;
  debriefCause.textContent = d.cause;
  statFpm.textContent = d.touchdownFpm > 0 ? `-${d.touchdownFpm} FPM` : failed ? 'IMPACT' : 'AIRBORNE';
  statGates.textContent = d.ringsText;
  statFuel.textContent = `${d.fuelLeft}%`;
  statHull.textContent = `${d.hullLeft}%`;
  const m = Math.floor(d.timeSec / 60);
  const s = Math.floor(d.timeSec % 60);
  statTime.textContent = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  statScore.textContent = d.score.toLocaleString('en-US');
}

function loadMission(missionId, startInCockpit = false, dismissLaunch = true) {
  mission = createMissionState(missionId);
  resetAircraftState(aircraft, mission.def.spawn);
  camera.mode = startInCockpit ? CAMERA_MODES.COCKPIT : CAMERA_MODES.CHASE;
  snapCameraToAircraft(camera, aircraft);
  if (dismissLaunch) {
    awaitingLaunch = false;
    launchBanner.classList.add('hidden');
  } else {
    launchDesc.textContent = mission.def.subtitle;
  }
  debriefCard.classList.add('hidden');
  syncQuickButtons();
  announce(`Mission loaded: ${mission.def.name}`);
}

const input = new FlightInput(glCanvas, {
  onUserInteract() {
    audio.unlock();
    if (awaitingLaunch && !shotMode) {
      awaitingLaunch = false;
      launchBanner.classList.add('hidden');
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
    audio.playSwitchClick();
    syncQuickButtons();
  },
  onCycleFlaps() {
    aircraft.flaps = (aircraft.flaps + 1) % 3;
    audio.playSwitchClick();
    syncQuickButtons();
  },
  onToggleBrake() {
    aircraft.airbrake = !aircraft.airbrake;
    audio.playSwitchClick();
  },
  onToggleMute() {
    audio.setMuted(!audio.muted);
    syncQuickButtons();
  },
  onRestart() {
    loadMission(mission.def.id, camera.mode === CAMERA_MODES.COCKPIT, true);
  },
  onSelectMission(id) {
    loadMission(id, id === 'island-approach', true);
  },
});

// Wire toolbar and overlay buttons
for (const btn of quickControls.querySelectorAll('[data-mission]')) {
  btn.addEventListener('click', () => {
    audio.unlock();
    const id = btn.dataset.mission;
    loadMission(id, id === 'island-approach', true);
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
document.getElementById('btn-launch').addEventListener('click', () => {
  audio.unlock();
  awaitingLaunch = false;
  launchBanner.classList.add('hidden');
});
document.getElementById('btn-launch-cockpit').addEventListener('click', () => {
  audio.unlock();
  loadMission('island-approach', true, true);
});
document.getElementById('btn-retry').addEventListener('click', () => {
  audio.unlock();
  loadMission(mission.def.id, camera.mode === CAMERA_MODES.COCKPIT, true);
});
document.getElementById('btn-next').addEventListener('click', () => {
  audio.unlock();
  const idx = MISSION_DEFS.findIndex((m) => m.id === mission.def.id);
  const next = MISSION_DEFS[(idx + 1) % MISSION_DEFS.length];
  loadMission(next.id, next.id === 'island-approach', true);
});

window.addEventListener('resize', () => {
  const aspect = syncCanvasSizes();
  if (shotMode) {
    updateCamera(camera, aircraft, SIM_STEP, aspect, simTime);
    renderer.render(camera, aircraft, mission, simTime);
    hud.render(camera, aircraft, mission, input, simTime);
  }
});

// Check for deterministic screenshot mode (?shot=chase|cockpit|canyon|debrief)
const params = new URLSearchParams(window.location.search);
shotMode = params.get('shot');

if (shotMode) {
  const aspect = syncCanvasSizes();
  awaitingLaunch = false;
  launchBanner.classList.add('hidden');
  quickControls.classList.add('hidden-bar');
  const staged = stageDeterministicShot(shotMode, aircraft, camera, aspect);
  mission = staged.mission;
  simTime = staged.timeSec;
  renderDebriefCard();
  renderer.render(camera, aircraft, mission, simTime);
  hud.render(camera, aircraft, mission, input, simTime);
  window.__KESTREL_READY__ = true;
} else {
  // Interactive live mode: launch immediately over the golden-hour fjord with gentle autopilot flyby
  // until the pilot touches any control or clicks FLY MISSION!
  loadMission('alpine-rings', false, false);
  launchBanner.classList.remove('hidden');
  syncCanvasSizes();

  function frame(nowMs) {
    const dtRaw = lastFrameMs ? Math.min(0.05, (nowMs - lastFrameMs) / 1000) : SIM_STEP;
    lastFrameMs = nowMs;
    accumulator += dtRaw;

    while (accumulator >= SIM_STEP) {
      accumulator -= SIM_STEP;
      simTime += SIM_STEP;

      if (awaitingLaunch) {
        // Gentle scenic cruise autopilot while briefing card is open
        const autoCtrl = {
          pitch: -aircraft.pitchDeg * 0.04,
          roll: -aircraft.rollDeg * 0.04,
          yaw: 0,
          throttleDelta: 0,
          wheelBrakes: false,
        };
        stepAircraftPhysics(aircraft, autoCtrl, SIM_STEP, [0, 0, 0], 0);
      } else {
        const controls = input.sampleControls();
        const prevLanded = aircraft.landed;
        const prevCrashed = aircraft.crashed;
        stepAircraftPhysics(aircraft, controls, SIM_STEP, mission.def.wind, mission.def.turbulence);
        const evt = stepMission(mission, aircraft, SIM_STEP);
        if (evt?.event === 'ring') audio.playRingChime();
        if (!prevLanded && aircraft.landed) audio.playTouchdown();
        if (!prevCrashed && aircraft.crashed) audio.playCrash();
        if (mission.debrief && debriefCard.classList.contains('hidden')) {
          renderDebriefCard();
          if (aircraft.stoppedOnRunway) {
            camera.mode = CAMERA_MODES.ORBIT;
            camera.orbitYaw = 0.72;
            camera.orbitPitch = 0.20;
          }
        }
      }
      if (camera.mode === CAMERA_MODES.ORBIT) {
        camera.orbitYaw += SIM_STEP * 0.25;
      }
    }

    const aspect = syncCanvasSizes();
    updateCamera(camera, aircraft, dtRaw, aspect, simTime);
    renderer.render(camera, aircraft, mission, simTime);
    hud.render(camera, aircraft, mission, input, simTime);
    audio.update(aircraft);
    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
}
