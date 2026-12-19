import {CAMERA_MODES as CM,SIM_STEP as DT} from './config.js';
import {clamp,quatSlerp,v3Lerp} from './math3d.js';
import * as AE from './aerodynamics.js';
import {createMissionState as mkM,MISSION_DEFS as MD,stepMission as sM} from './missions.js';
import {createCombatState as mkC,stepCombat as sC} from './combat.js';
import * as TS from './tacticalSystems.js';
import {createCameraState as mkCam,snapCameraToAircraft as snC,updateCamera as uC} from './camera.js';
import {FlightRenderer} from './renderer.js';
import {AvionicsHUD} from './instruments.js';
import {FlightAudio} from './audio.js';
import {FlightInput} from './input.js';
import {stageDeterministicShot} from './shots.js';

const $=(i)=>document.getElementById(i),qa=(s)=>document.querySelectorAll(s),gl=$('gl-canvas'),lb=$('launch-banner'),dc=$('debrief-card'),qc=$('quick-controls');
const R=new FlightRenderer(gl),H=new AvionicsHUD($('hud-canvas')),A=new FlightAudio(),ac=AE.createAircraftState('yf29'),cam=mkCam(),rP=[0,0,0],rQ=[0,0,0,1];
const shot=new URLSearchParams(location.search).get('shot'),isR=(x)=>x==='bingo-trap'||x==='carrier-recovery',LB=['弹射起飞·LAUNCH','峡湾突防·SEAD','舰队决战·STRIKE','战损着舰·FINAL','完整战役·SORTIE'];
let m=mkM('carrier-scramble'),cb=mkC(m.def),tac=TS.createTacticalState(m.def),t=0,acc=0,last=0,wait=true,asp=16/9;

const sz=()=>{const d=Math.min(devicePixelRatio||1,2),w=Math.max(320,Math.round(innerWidth*d)),h=Math.max(240,Math.round(innerHeight*d));return R.resize(w,h),H.resize(w,h),(asp=w/h);};
const ui=()=>{
  const id=m.def.id,mi=MD.findIndex((x)=>x.id===id);
  [['[data-mission]','mission',id],['[data-brief-mission]','briefMission',id],['[data-aircraft]','aircraft',ac.aircraftId]].forEach(([s,k,v])=>qa(s).forEach((b)=>b.classList.toggle('on',b.dataset[k]===v)));
  [['launch',LB[mi]||LB[0]],['flare',`Z·Flares ${tac.flares}`,tac.samWarning],['cam',cam.mode===CM.COCKPIT?'C·Chase':'C·Cockpit'],['gear',null,ac.gearDown],['flaps',`F·Flaps ${ac.flaps}`,ac.flaps>0],['yoke',inp.mouseYoke?'M·M-Aim ON':'M·M-Aim OFF',inp.mouseYoke],['mute',A.muted?'U·Muted':'U·Audio']].forEach(([i,tx,on])=>{const e=$('btn-'+i);if(e){tx!=null&&(e.textContent=tx);on!=null&&e.classList.toggle('on',!!on);}});
};
const cat=()=>ac.catapultReady&&AE.triggerCatapultLaunch(ac)&&(A.playCatapultLaunch(),m.bannerText='CATAPULT SHOT · ENGAGE!',m.bannerTimer=2.6,ui());
const go=()=>wait&&!shot&&(wait=false,lb.classList.add('hd'),cat());
const deb=()=>{
  const d=m.debrief,f=m.status==='failed',p=(n)=>String(n|0).padStart(2,'0');
  dc.classList.toggle('hd',!d);dc.classList.toggle('fl',!!d&&f);if(!d)return;
  [f?'COMBAT LOSS':`${m.def.name} · DEBRIEF`,d.grade,d.cause,d.touchdownFpm>0?`-${d.touchdownFpm} FPM`:f?'IMPACT':'AIRBORNE',`${m.killsAir}A · ${m.killsRadar}SAM · ${m.killsShip}SHP`,`${d.fuelLeft}%`,`${d.hullLeft}%`,`${p(d.timeSec/60)}:${p(d.timeSec%60)}`,d.score.toLocaleString('en-US')].forEach((v,i)=>$(['debrief-kicker','debrief-grade','debrief-cause','stat-fpm','stat-gates','stat-fuel','stat-hull','stat-time','stat-score'][i]).textContent=v);
};
const load=(id,ck=false,run=true)=>{m=mkM(id);cb=mkC(m.def);tac=TS.createTacticalState(m.def);AE.resetAircraftState(ac,m.def.spawn);cam.mode=ck?CM.COCKPIT:CM.CHASE;snC(cam,ac);$('launch-desc').textContent=m.def.subtitle;run&&(wait=false,lb.classList.add('hd'),cat());dc.classList.add('hd');ui();$('status').textContent=m.def.name;};
const swAc=(s)=>(m.bannerText=`AIRFRAME: ${s.name}`,m.bannerTimer=2.2,A.playSwitchClick(),ui());
const act={cam:()=>(cam.mode=cam.mode===CM.CHASE?CM.COCKPIT:CM.CHASE,snC(cam,ac),A.playSwitchClick(),ui()),gear:()=>(ac.gearDown=!ac.gearDown,ac.autoRetractPending=false,A.playSwitchClick(),ui()),flaps:()=>(ac.flaps=(ac.flaps+1)%3,ac.autoRetractPending=false,A.playSwitchClick(),ui()),mute:()=>(A.setMuted(!A.muted),ui())};
const rnd=(a,sr)=>{R.render(cam,ac,m,cb,t,a?rP:ac.pos,a?rQ:ac.quat,tac);H.render(cam,ac,m,cb,inp,t,sr,tac);};

const inp=new FlightInput(gl,{onUserInteract:()=>(A.unlock(),go()),onToggleCamera:act.cam,onToggleGear:act.gear,onCycleFlaps:act.flaps,onToggleBrake:()=>(ac.airbrake=!ac.airbrake,A.playSwitchClick()),onCycleAircraft:()=>swAc(AE.cycleAircraftType(ac)),onToggleMouseAim:()=>(A.playSwitchClick(),ui()),onToggleMute:act.mute,onRestart:()=>load(m.def.id,cam.mode===CM.COCKPIT,true),onSelectMission:(id)=>load(id,isR(id),true)});
document.addEventListener('click',(e)=>{
  const b=e.target.closest('button');if(!b)return;const {mission:ms,briefMission:bm,aircraft:ai}=b.dataset;A.unlock();
  if(ms)return load(ms,isR(ms),true);if(bm)return(load(bm,isR(bm),false),A.playSwitchClick());if(ai)return swAc(AE.setAircraftType(ac,ai));
  ({flare:()=>TS.deployCountermeasureFlares(tac,ac)&&(A.playFlarePop(),ui()),cam:act.cam,gear:act.gear,flaps:act.flaps,yoke:()=>(inp.mouseYoke=!inp.mouseYoke,ui()),mute:act.mute,launch:go,'launch-cockpit':()=>load('bingo-trap',true,true),retry:()=>load(m.def.id,cam.mode===CM.COCKPIT,true),next:()=>{const n=MD[(MD.findIndex((x)=>x.id===m.def.id)+1)%MD.length];load(n.id,isR(n.id),true);}})[b.id.slice(4)]?.();
});
addEventListener('resize',()=>{const a=sz();shot&&(uC(cam,ac,DT,a,t,ac.pos,ac.quat,cb),rnd(0,0));});

if(shot){
  const st=stageDeterministicShot(shot,ac,cam,sz());wait=false;lb.classList.add('hd');qc.classList.add('hd');
  m=st.mission;cb=st.combat;tac=st.tactical||TS.createTacticalState(m.def);t=st.timeSec;deb();rnd(0,0);window.__KESTREL_READY__=true;
}else{
  sz();load('carrier-scramble',false,false);lb.classList.remove('hd');
  window.__KESTREL_DEBUG__=()=>({missionId:m.def.id,aircraftId:ac.aircraftId,awaitingLaunch:wait,onGround:ac.onGround,catapultReady:ac.catapultReady,catapultBoostTimer:ac.catapultBoostTimer,pos:[...ac.pos],iasKt:ac.iasKt,gearDown:ac.gearDown,flaps:ac.flaps,crashed:ac.crashed,hitSparks:cb.hitSparks.length,shockwaves:cb.shockwaves.length,flares:tac.flares,activeFlares:tac.activeFlares.length,bingoFuelPct:tac.bingoFuelPct,activeFaults:[...tac.activeFaults]});
  const loop=(now)=>{
    const dt=last?Math.min(.05,(now-last)/1e3):DT;last=now;inp.updateSmoothing(dt);acc+=dt;
    while(acc>=DT){
      acc-=DT;t+=DT;
      if(wait){
        if(!ac.onGround){const f0=ac.fuel;AE.stepAircraftPhysics(ac,{pitch:-ac.pitchDeg*.04,roll:-ac.rollDeg*.04,yaw:0,throttleDelta:0},DT,[0,0,0],0);ac.fuel=f0;}
        else{ac.prevPos.splice(0,3,...ac.pos);ac.prevQuat.splice(0,4,...ac.quat);}
        sC(cb,ac,m,DT,t,{});
      }else{
        const ct=inp.sampleControls(inp.mouseYoke&&inp.mouseActive?AE.computeMouseAimControls(ac,cam,inp.smoothMouseX,inp.smoothMouseY):null),pL=ac.landed,pC=ac.crashed,pG=ac.gearDown,pF=ac.flaps;
        AE.stepAircraftPhysics(ac,ct,DT,m.def.wind,m.def.turbulence);
        const ce=sC(cb,ac,m,DT,t,ct,(d,l)=>TS.inflictSubsystemDamage(tac,ac,d,l)),te=TS.stepTacticalSystems(tac,ac,cb,m,ct,DT);
        ce.cannonFired&&A.playCannonShot(ce.cannonHeavy);ce.missileFired&&A.playMissileLaunch();ce.lockAcquired&&A.playLockTone();
        (ce.kill||ce.hit)&&(A.playHitConfirm(!!ce.kill,ce.missileHit),A.playExplosion(!!ce.kill));
        te.flareDeployed&&A.playFlarePop();te.samLaunched&&A.playSamWarning();te.pitStopComplete&&A.playCatapultLaunch();
        (pG!==ac.gearDown||pF!==ac.flaps||te.flareDeployed||te.samLaunched||te.pitStopComplete)&&ui();
        sM(m,ac,cb,DT)?.event==='ring'&&A.playRingChime();!pL&&ac.landed&&A.playTouchdown(ac.wireNumber||3);!pC&&ac.crashed&&A.playCrash();
        m.debrief&&dc.classList.contains('hd')&&(deb(),ac.stoppedOnRunway&&(cam.mode=CM.ORBIT,cam.orbitYaw=.88,cam.orbitPitch=.14));
      }
      cam.mode===CM.ORBIT&&(cam.orbitYaw+=DT*.22);
    }
    const al=clamp(acc/DT,0,1);v3Lerp(ac.prevPos,ac.pos,al,rP);quatSlerp(ac.prevQuat,ac.quat,al,rQ);
    uC(cam,ac,dt,asp,t,rP,rQ,cb);rnd(1,!wait&&!m.debrief);A.update(ac);requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
