import {CAMERA_MODES as CM,FRIENDLY_CARRIER as FC,SIM_STEP as DT,clamp,quatFromHeadingPitchRoll as qH,quatSlerp,radToDeg as r2d,v3Add as vA,v3Lerp,v3Norm as vN,v3Scale as vS,v3Sub as vB,wrapAngleDeg as wD} from './config.js';
import * as PH from './physics.js';
import * as TC from './tactics.js';
import * as CB from './combat.js';
import {FlightRenderer} from './models.js';
import {AvionicsHUD,FlightAudio,FlightInput} from './avionics.js';

export function startNavalFlightSim() {
  const $=(i)=>document.getElementById(i),qa=(s)=>document.querySelectorAll(s),gl=$('gl-canvas'),lb=$('launch-banner'),dc=$('debrief-card'),qc=$('quick-controls');
  const R=new FlightRenderer(gl),H=new AvionicsHUD($('hud-canvas')),A=new FlightAudio(),ac=PH.createAircraftState('yf29'),cam=PH.createCameraState(),rP=[0,0,0],rQ=[0,0,0,1];
  const shot=new URLSearchParams(location.search).get('shot'),isR=(x)=>x==='bingo-trap'||x==='carrier-recovery',LB=['弹射起飞·LAUNCH','峡湾突防·SEAD','舰队决战·STRIKE','战损着舰·FINAL','完整战役·SORTIE'];
  let m=TC.createMissionState('carrier-scramble'),cb=CB.createCombatState(m.def),tac=TC.createTacticalState(m.def),t=0,acc=0,last=0,wait=true,asp=16/9;
  const sz=()=>{const d=Math.min(devicePixelRatio||1,2),w=Math.max(320,Math.round(innerWidth*d)),h=Math.max(240,Math.round(innerHeight*d));return R.resize(w,h),H.resize(w,h),(asp=w/h);};
  const ui=()=>{
    const id=m.def.id,mi=TC.MISSION_DEFS.findIndex((x)=>x.id===id);
    [['[data-mission]','mission',id],['[data-brief-mission]','briefMission',id],['[data-aircraft]','aircraft',ac.aircraftId]].forEach(([s,k,v])=>qa(s).forEach((b)=>b.classList.toggle('on',b.dataset[k]===v)));
    [['launch',LB[mi]||LB[0]],['flare',`Z·Flares ${tac.flares}`,tac.samWarning],['cam',cam.mode===CM.COCKPIT?'C·Chase':'C·Cockpit'],['gear',null,ac.gearDown],['flaps',`F·Flaps ${ac.flaps}`,ac.flaps>0],['yoke',inp.mouseYoke?'M·M-Aim ON':'M·M-Aim OFF',inp.mouseYoke],['mute',A.muted?'U·Muted':'U·Audio']].forEach(([i,tx,on])=>{const e=$('btn-'+i);if(e){tx!=null&&(e.textContent=tx);on!=null&&e.classList.toggle('on',!!on);}});
  };
  const cat=()=>ac.catapultReady&&PH.triggerCatapultLaunch(ac)&&(A.playCatapultLaunch(),m.bannerText='CATAPULT SHOT · ENGAGE!',m.bannerTimer=2.6,ui());
  const go=()=>wait&&!shot&&(wait=false,lb.classList.add('hd'),cat());
  const deb=()=>{
    const d=m.debrief,f=m.status==='failed',p=(n)=>String(n|0).padStart(2,'0');
    dc.classList.toggle('hd',!d);dc.classList.toggle('fl',!!d&&f);if(!d)return;
    [f?'COMBAT LOSS':`${m.def.name} · DEBRIEF`,d.grade,d.cause,d.touchdownFpm>0?`-${d.touchdownFpm} FPM`:f?'IMPACT':'AIRBORNE',`${m.killsAir}A · ${m.killsRadar}SAM · ${m.killsShip}SHP`,`${d.fuelLeft}%`,`${d.hullLeft}%`,`${p(d.timeSec/60)}:${p(d.timeSec%60)}`,d.score.toLocaleString('en-US')].forEach((v,i)=>$(['debrief-kicker','debrief-grade','debrief-cause','stat-fpm','stat-gates','stat-fuel','stat-hull','stat-time','stat-score'][i]).textContent=v);
  };
  const load=(id,ck=false,run=true)=>{m=TC.createMissionState(id);cb=CB.createCombatState(m.def);tac=TC.createTacticalState(m.def);PH.resetAircraftState(ac,m.def.spawn);cam.mode=ck?CM.COCKPIT:CM.CHASE;PH.snapCameraToAircraft(cam,ac);$('launch-desc').textContent=m.def.subtitle;run&&(wait=false,lb.classList.add('hd'),cat());dc.classList.add('hd');ui();$('status').textContent=m.def.name;};
  const swAc=(s)=>(m.bannerText=`AIRFRAME: ${s.name}`,m.bannerTimer=2.2,A.playSwitchClick(),ui());
  const act={cam:()=>(cam.mode=cam.mode===CM.CHASE?CM.COCKPIT:CM.CHASE,PH.snapCameraToAircraft(cam,ac),A.playSwitchClick(),ui()),gear:()=>(ac.gearDown=!ac.gearDown,ac.autoRetractPending=false,A.playSwitchClick(),ui()),flaps:()=>(ac.flaps=(ac.flaps+1)%3,ac.autoRetractPending=false,A.playSwitchClick(),ui()),mute:()=>(A.setMuted(!A.muted),ui())};
  const rnd=(a,sr)=>{R.render(cam,ac,m,cb,t,a?rP:ac.pos,a?rQ:ac.quat,tac);H.render(cam,ac,m,cb,inp,t,sr,tac);};
  const inp=new FlightInput(gl,{onUserInteract:()=>(A.unlock(),go()),onToggleCamera:act.cam,onToggleGear:act.gear,onCycleFlaps:act.flaps,onToggleBrake:()=>(ac.airbrake=!ac.airbrake,A.playSwitchClick()),onCycleAircraft:()=>swAc(PH.cycleAircraftType(ac)),onToggleMouseAim:()=>(A.playSwitchClick(),ui()),onToggleMute:act.mute,onRestart:()=>load(m.def.id,cam.mode===CM.COCKPIT,true),onSelectMission:(id)=>load(id,isR(id),true)});
  document.addEventListener('click',(e)=>{
    const b=e.target.closest('button');if(!b)return;const{mission:ms,briefMission:bm,aircraft:ai}=b.dataset;A.unlock();
    if(ms)return load(ms,isR(ms),true);if(bm)return(load(bm,isR(bm),false),A.playSwitchClick());if(ai)return swAc(PH.setAircraftType(ac,ai));
    ({flare:()=>TC.deployCountermeasureFlares(tac,ac)&&(A.playFlarePop(),ui()),cam:act.cam,gear:act.gear,flaps:act.flaps,yoke:()=>(inp.mouseYoke=!inp.mouseYoke,ui()),mute:act.mute,launch:go,'launch-cockpit':()=>load('bingo-trap',true,true),retry:()=>load(m.def.id,cam.mode===CM.COCKPIT,true),next:()=>{const n=TC.MISSION_DEFS[(TC.MISSION_DEFS.findIndex((x)=>x.id===m.def.id)+1)%TC.MISSION_DEFS.length];load(n.id,isR(n.id),true);}})[b.id.slice(4)]?.();
  });
  addEventListener('resize',()=>{const a=sz();shot&&(PH.updateCamera(cam,ac,DT,a,t,ac.pos,ac.quat,cb),rnd(0,0));});
  if(shot){
    const st=stageDeterministicShot(shot,ac,cam,sz());wait=false;lb.classList.add('hd');qc.classList.add('hd');
    m=st.mission;cb=st.combat;tac=st.tactical||TC.createTacticalState(m.def);t=st.timeSec;deb();rnd(0,0);window.__KESTREL_READY__=true;
  }else{
    sz();load('carrier-scramble',false,false);lb.classList.remove('hd');
    window.__KESTREL_DEBUG__=()=>({missionId:m.def.id,aircraftId:ac.aircraftId,awaitingLaunch:wait,onGround:ac.onGround,catapultReady:ac.catapultReady,catapultBoostTimer:ac.catapultBoostTimer,pos:[...ac.pos],iasKt:ac.iasKt,gearDown:ac.gearDown,flaps:ac.flaps,crashed:ac.crashed,hitSparks:cb.hitSparks.length,shockwaves:cb.shockwaves.length,flares:tac.flares,activeFlares:tac.activeFlares.length,bingoFuelPct:tac.bingoFuelPct,activeFaults:[...tac.activeFaults]});
    const loop=(now)=>{
      const dt=last?Math.min(.05,(now-last)/1e3):DT;last=now;inp.updateSmoothing(dt);acc+=dt;
      while(acc>=DT){
        acc-=DT;t+=DT;
        if(wait){
          if(!ac.onGround){const f0=ac.fuel;PH.stepAircraftPhysics(ac,{pitch:-ac.pitchDeg*.04,roll:-ac.rollDeg*.04,yaw:0,throttleDelta:0},DT,[0,0,0],0);ac.fuel=f0;}
          else{ac.prevPos.splice(0,3,...ac.pos);ac.prevQuat.splice(0,4,...ac.quat);}
          CB.stepCombat(cb,ac,m,DT,t,{});
        }else{
          const ct=inp.sampleControls(inp.mouseYoke&&inp.mouseActive?PH.computeMouseAimControls(ac,cam,inp.smoothMouseX,inp.smoothMouseY):null),pL=ac.landed,pC=ac.crashed,pG=ac.gearDown,pF=ac.flaps;
          PH.stepAircraftPhysics(ac,ct,DT,m.def.wind,m.def.turbulence);
          const ce=CB.stepCombat(cb,ac,m,DT,t,ct,(d,l)=>TC.inflictSubsystemDamage(tac,ac,d,l)),te=TC.stepTacticalSystems(tac,ac,cb,m,ct,DT);
          ce.cannonFired&&A.playCannonShot(ce.cannonHeavy);ce.missileFired&&A.playMissileLaunch();ce.lockAcquired&&A.playLockTone();
          (ce.kill||ce.hit)&&(A.playHitConfirm(!!ce.kill,ce.missileHit),A.playExplosion(!!ce.kill));
          te.flareDeployed&&A.playFlarePop();te.samLaunched&&A.playSamWarning();te.pitStopComplete&&A.playCatapultLaunch();
          (pG!==ac.gearDown||pF!==ac.flaps||te.flareDeployed||te.samLaunched||te.pitStopComplete)&&ui();
          TC.stepMission(m,ac,cb,DT)?.event==='ring'&&A.playRingChime();!pL&&ac.landed&&A.playTouchdown(ac.wireNumber||3);!pC&&ac.crashed&&A.playCrash();
          m.debrief&&dc.classList.contains('hd')&&(deb(),ac.stoppedOnRunway&&(cam.mode=CM.ORBIT,cam.orbitYaw=.88,cam.orbitPitch=.14));
        }
        cam.mode===CM.ORBIT&&(cam.orbitYaw+=DT*.22);
      }
      const al=clamp(acc/DT,0,1);v3Lerp(ac.prevPos,ac.pos,al,rP);quatSlerp(ac.prevQuat,ac.quat,al,rQ);
      PH.updateCamera(cam,ac,dt,asp,t,rP,rQ,cb);rnd(1,!wait&&!m.debrief);A.update(ac);requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }
}

export function stageDeterministicShot(shot,ac,cam,asp) {
  const{sin,cos,atan2,asin,PI}=Math,O=Object.assign,Z=[0,0,0];
  const msl=(ls,a,b,lf,sd,n)=>{
    const pts=Array.from({length:n},(_,i)=>{const t=i/(n-1),ar=sin(t*PI);return[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t+ar*lf,a[2]+(b[2]-a[2])*t+ar*sd];}),pL=pts[n-1],d=vN(vB(pL,pts[n-2]));
    ls.push({pos:[...pL],vel:vS(d,370),quat:qH(wD(r2d(atan2(d[0],-d[2]))),r2d(asin(clamp(d[1],-.95,.95))),0),life:8.5,trail:pts});
  };
  const btl=(c,sh,pl,exs,flk,trs)=>{
    sh.forEach(([x,y,z,hp],i)=>O(c.enemyShips[i],{pos:[x,y,z],...(hp&&{hp})}));
    const sp=(i,dy=0)=>{const p=c.enemyShips[i].pos;return[p[0],p[1]+dy,p[2]];};
    pl.forEach(([si,n,wx,wz,sz])=>{const b=sp(si,2);for(let i=0;i<n;i++){const f=i/(n-1||1);c.smokePuffs.push({pos:[b[0]+wx*f*3.8+sin(i*1.9)*(6+f*18),b[1]+6+f*170,b[2]+wz*f*3.8+cos(i*2.3)*(6+f*16)],vel:[wx*.6,18,wz*.6],age:f*5.58,maxAge:6.2,size:sz*(.72+f*.92),fiery:1});}});
    exs.forEach(([si,r])=>CB.spawnExplosion(c,sp(si,8),r,1));flk.forEach(([p,a])=>(CB.spawnFlakBurst(c,p),c.flakClouds.at(-1).age=a));
    trs.forEach(([si,g,n,s])=>{const o=sp(si,8),d=vN(vB(g,o)),v=vS(d,540);for(let i=0;i<n;i++){const p=vA(o,vS(d,65+i*s+(i%2)*28));c.bullets.push({pos:p,prevPos:[...p],vel:[...v],life:2.5,hostile:1});}});
  };
  const fly=(c,m,n,pt,rl,t0,g)=>{for(let i=0;i<n;i++){PH.stepAircraftPhysics(ac,{pitch:-(ac.pitchDeg-pt)*.05,roll:(rl-ac.rollDeg)*.03,yaw:0,throttleDelta:0},DT,Z,0);c&&CB.stepCombat(c,ac,m,DT,t0+i*DT,g?{fireCannon:i>14&&!(i%4)}:{});}};
  const rA=(p,h,pt,rl,sp,th,fl,hl,ex)=>PH.resetAircraftState(ac,{pos:p,headingDeg:h,pitchDeg:pt,rollDeg:rl,speedMps:sp,throttle:th,fuel:fl,hull:hl,...ex});
  const rg=(m,p,h,r,l)=>{m.def={...m.def,rings:[{x:p[0],y:p[1],z:p[2],headingDeg:h,radius:r,label:l}]};m.activeRingIndex=0;};
  const lk=(c,e,k,nm,v,d)=>{c.lockedTarget={id:e.id,kind:k,name:nm,pos:[...e.pos],vel:v,dist:d,lockProgress:1,locked:true};};
  const fin=(m,c,tac,md,t)=>(TC.computeBingoFuel(tac,ac),cam.mode=md,PH.snapCameraToAircraft(cam,ac),PH.updateCamera(cam,ac,DT,asp,t,ac.pos,ac.quat),{mission:m,combat:c,tactical:tac,timeSec:t});
  const init=(id,mid,x)=>{PH.setAircraftType(ac,id);const m=TC.createMissionState(mid),c=CB.createCombatState(m.def),tac=TC.createTacticalState(m.def);O(m,x);c.heavyFlak=false;return[m,c,tac];};
  if(shot==='cockpit'){
    const[m,c,tac]=init('yf29','bingo-trap',{score:1950,elapsedSec:36.4});
    rA([-412,49.5,38.2],82.5,-4.6,0,72,.48,21,78,{gearDown:true,flaps:2});
    fly(0,m,18,-4.6,0,0,0);ac.alphaDeg=7.2;m.activeRingIndex=m.def.rings.length;
    return fin(m,c,tac,CM.COCKPIT,18.4);
  }
  if(shot==='canyon'){
    const[m,c,tac]=init('vx14','strait-sead',{killsAir:1,killsRadar:1,score:3650,elapsedSec:48.4});
    O(c.enemyFighters[0],{pos:[1660,215,-490],vel:[24,6,-42],quat:qH(32,4,-36)});
    rA([850,148,-420],68,-1.4,-26,148,1.15,64,88,{vaporConeAlpha:.45});
    fly(c,m,24,-1.4,-26,24,1);O(ac,{gLoad:4.6,vaporConeAlpha:.56,missileAmmo:6});
    const{right:rt,up,forward:fw}=PH.getAircraftBasis(ac),rp=vA(ac.pos,vS(fw,315)),g0=c.radarGarrisons[0];
    rg(m,[rp[0],rp[1]-4,rp[2]],68,34,'SEAD RUN');
    btl(c,[[2260,20,-290],[1840,10,-395,48],[2080,10,-110]],[[1,16,18,12,26],[0,18,22,14,34]],[[1,54],[0,66]],[[[1390,185,-490],.09],[[1560,208,-415],.72],[[1720,170,-560],.14],[[1470,222,-665],.92]],[[1,[1220,230,-640],7,96],[0,[1380,245,-560],7,102]]);
    msl(c.missiles,vA(ac.pos,[40,-6,12]),vA(ac.pos,[295,18,-110]),-5,8,46);
    for(const[sM,bM,dM,lf]of[[8.5,.4,-1.2,3.1],[15,2,-3.1,2.7],[22,4,-5.6,2.3]])for(const sd of[-1,1]){
      const o=vA(ac.pos,vA(vS(fw,-1.4),vS(rt,sd*2))),pts=Array.from({length:17},(_,k)=>{const u=k/16;return[0,1,2].map((j)=>o[j]+rt[j]*sd*sM*u+up[j]*(dM*u*u+sin(u*PI)*1.4)-fw[j]*bM*u);});
      tac.activeFlares.push({pos:pts[16],life:lf,maxLife:3.4,trail:pts});
    }
    msl(tac.incomingSams,[1680,152,-980],vA(ac.pos,[120,26,-95]),28,-14,36);O(tac,{flares:18,samWarning:true,samMinDist:420});lk(c,g0,'radar',g0.name,Z,880);
    return fin(m,c,tac,CM.CHASE,29.2);
  }
  if(shot==='debrief'){
    const[m,c,tac]=init('fa19','bingo-trap',{killsAir:3,killsRadar:2,killsShip:2,elapsedSec:94.2,score:7850});
    m.activeRingIndex=m.ringsCleared=m.def.rings.length;tac.subsystems={turbine:82,hydraulics:88,fuelTank:76,radar:95};
    rA([-78,FC.elevation+1.94,-4.5],90,.4,0,0,.08,34,94,{gearDown:true,flaps:2,airbrake:true,onGround:true});
    O(ac,{brakePos:.92,landed:true,stoppedOnRunway:true,wireNumber:3,touchdownFpm:148,touchdownOffsetM:1.2,touchdownAirfield:FC.name,landingGrade:'CARRIER WIRE 3 TRAP'});
    PH.updateAvionicsTelemetry(ac);TC.completeMission(m,ac,'CARRIER WIRE 3 TRAP');cam.orbitYaw=.88;cam.orbitPitch=.14;
    return fin(m,c,tac,CM.ORBIT,44);
  }
  const[m,c,tac]=init('yf29','carrier-scramble',{killsAir:1,score:1850,elapsedSec:24.8}),e0=c.enemyFighters[0];
  O(e0,{pos:[640,198,165],vel:[18,4,-55],quat:qH(24,3,-34)});c.enemyFighters[1].pos=[1280,260,290];c.enemyFighters[2].alive=c.enemyFighters[3].alive=false;
  rA([-325,110,122],84,-2,25,158,1.18,86,100,{vaporConeAlpha:.88});
  btl(c,[[1480,20,440],[1180,10,310],[1400,10,610]],[[1,18,22,16,26],[0,20,26,18,34],[2,14,24,16,24]],[[1,42],[0,54]],[[[930,246,255],.08],[[1120,292,335],.78],[[1010,202,295],.14],[[1220,252,245],1.05],[[860,272,220],.65]],[[1,[720,360,190],8,86],[0,[840,345,210],8,96],[2,[960,320,270],6,94]]);
  fly(c,m,30,-2,25,10,0);
  const b1=PH.getAircraftBasis(ac),rg1=vA(ac.pos,vA(vS(b1.forward,335),vS(b1.right,-22)));rg(m,[rg1[0],rg1[1]-3,rg1[2]],84,30,'INTERCEPT');
  msl(c.missiles,[ac.pos[0]+62,ac.pos[1]-24,ac.pos[2]+50],[ac.pos[0]+245,ac.pos[1]+24,ac.pos[2]+10],-2,4,52);
  O(ac,{missileAmmo:7,gLoad:5.4,vaporConeAlpha:.88,speedStreakAlpha:.4});lk(c,e0,'fighter','BANDIT-1',[...e0.vel],890);
  return fin(m,c,tac,CM.CHASE,11.4);
}

startNavalFlightSim();
