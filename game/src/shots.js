import {CAMERA_MODES as CM,FRIENDLY_CARRIER as FC,SIM_STEP as DT} from './config.js';
import * as M from './math3d.js';
import * as A from './aerodynamics.js';
import {completeMission,createMissionState as mkM} from './missions.js';
import * as C from './combat.js';
import {computeBingoFuel as cB,createTacticalState as mkT} from './tacticalSystems.js';
import {snapCameraToAircraft as snp,updateCamera as uC} from './camera.js';

const {sin,cos,atan2,asin,PI}=Math,O=Object.assign,Z=[0,0,0],{quatFromHeadingPitchRoll:qH,radToDeg:r2d,v3Add:vA,v3Norm:vN,v3Scale:vS,v3Sub:vB,wrapAngleDeg:wD,clamp:cl}=M;
const msl=(ls,a,b,lf,sd,n)=>{
  const pts=Array.from({length:n},(_,i)=>{const t=i/(n-1),ar=sin(t*PI);return[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t+ar*lf,a[2]+(b[2]-a[2])*t+ar*sd];}),pL=pts[n-1],d=vN(vB(pL,pts[n-2]));
  ls.push({pos:[...pL],vel:vS(d,370),quat:qH(wD(r2d(atan2(d[0],-d[2]))),r2d(asin(cl(d[1],-.95,.95))),0),life:8.5,trail:pts});
};
const btl=(c,sh,pl,exs,flk,trs)=>{
  sh.forEach(([x,y,z,hp],i)=>O(c.enemyShips[i],{pos:[x,y,z],...(hp&&{hp})}));
  const sp=(i,dy=0)=>{const p=c.enemyShips[i].pos;return[p[0],p[1]+dy,p[2]];};
  pl.forEach(([si,n,wx,wz,sz])=>{const b=sp(si,2);for(let i=0;i<n;i++){const f=i/(n-1||1);c.smokePuffs.push({pos:[b[0]+wx*f*3.8+sin(i*1.9)*(6+f*18),b[1]+6+f*170,b[2]+wz*f*3.8+cos(i*2.3)*(6+f*16)],vel:[wx*.6,18,wz*.6],age:f*5.58,maxAge:6.2,size:sz*(.72+f*.92),fiery:1});}});
  exs.forEach(([si,r])=>C.spawnExplosion(c,sp(si,8),r,1));flk.forEach(([p,a])=>(C.spawnFlakBurst(c,p),c.flakClouds.at(-1).age=a));
  trs.forEach(([si,g,n,s])=>{const o=sp(si,8),d=vN(vB(g,o)),v=vS(d,540);for(let i=0;i<n;i++){const p=vA(o,vS(d,65+i*s+(i%2)*28));c.bullets.push({pos:p,prevPos:[...p],vel:[...v],life:2.5,hostile:1});}});
};
const fly=(ac,c,m,n,pt,rl,t0,g)=>{for(let i=0;i<n;i++){A.stepAircraftPhysics(ac,{pitch:-(ac.pitchDeg-pt)*.05,roll:(rl-ac.rollDeg)*.03,yaw:0,throttleDelta:0},DT,Z,0);c&&C.stepCombat(c,ac,m,DT,t0+i*DT,g?{fireCannon:i>14&&!(i%4)}:{});}};
const rA=(ac,p,h,pt,rl,sp,th,fl,hl,ex)=>A.resetAircraftState(ac,{pos:p,headingDeg:h,pitchDeg:pt,rollDeg:rl,speedMps:sp,throttle:th,fuel:fl,hull:hl,...ex});
const rg=(m,p,h,r,l)=>{m.def={...m.def,rings:[{x:p[0],y:p[1],z:p[2],headingDeg:h,radius:r,label:l}]};m.activeRingIndex=0;};
const lk=(c,e,k,nm,v,d)=>{c.lockedTarget={id:e.id,kind:k,name:nm,pos:[...e.pos],vel:v,dist:d,lockProgress:1,locked:true};};
const fin=(ac,cam,asp,m,c,tac,md,t)=>(cB(tac,ac),cam.mode=md,snp(cam,ac),uC(cam,ac,DT,asp,t,ac.pos,ac.quat),{mission:m,combat:c,tactical:tac,timeSec:t});

export function stageDeterministicShot(shot,ac,cam,asp) {
  const init=(id,mid,x)=>{A.setAircraftType(ac,id);const m=mkM(mid),c=C.createCombatState(m.def),tac=mkT(m.def);O(m,x);c.heavyFlak=false;return[m,c,tac];};
  if(shot==='cockpit'){
    const[m,c,tac]=init('yf29','bingo-trap',{score:1950,elapsedSec:36.4});
    rA(ac,[-412,49.5,38.2],82.5,-4.6,0,72,.48,21,78,{gearDown:true,flaps:2});
    fly(ac,0,m,18,-4.6,0,0,0);ac.alphaDeg=7.2;m.activeRingIndex=m.def.rings.length;
    return fin(ac,cam,asp,m,c,tac,CM.COCKPIT,18.4);
  }
  if(shot==='canyon'){
    const[m,c,tac]=init('vx14','strait-sead',{killsAir:1,killsRadar:1,score:3650,elapsedSec:48.4});
    O(c.enemyFighters[0],{pos:[1660,215,-490],vel:[24,6,-42],quat:qH(32,4,-36)});
    rA(ac,[850,148,-420],68,-1.4,-26,148,1.15,64,88,{vaporConeAlpha:.45});
    fly(ac,c,m,24,-1.4,-26,24,1);O(ac,{gLoad:4.6,vaporConeAlpha:.56,missileAmmo:6});
    const{right:rt,up,forward:fw}=A.getAircraftBasis(ac),rp=vA(ac.pos,vS(fw,315)),g0=c.radarGarrisons[0];
    rg(m,[rp[0],rp[1]-4,rp[2]],68,34,'SEAD RUN');
    btl(c,[[2260,20,-290],[1840,10,-395,48],[2080,10,-110]],[[1,16,18,12,26],[0,18,22,14,34]],[[1,54],[0,66]],[[[1390,185,-490],.09],[[1560,208,-415],.72],[[1720,170,-560],.14],[[1470,222,-665],.92]],[[1,[1220,230,-640],7,96],[0,[1380,245,-560],7,102]]);
    msl(c.missiles,vA(ac.pos,[40,-6,12]),vA(ac.pos,[295,18,-110]),-5,8,46);
    for(const[sM,bM,dM,lf]of[[8.5,.4,-1.2,3.1],[15,2,-3.1,2.7],[22,4,-5.6,2.3]])for(const sd of[-1,1]){
      const o=vA(ac.pos,vA(vS(fw,-1.4),vS(rt,sd*2))),pts=Array.from({length:17},(_,k)=>{const u=k/16;return[0,1,2].map((j)=>o[j]+rt[j]*sd*sM*u+up[j]*(dM*u*u+sin(u*PI)*1.4)-fw[j]*bM*u);});
      tac.activeFlares.push({pos:pts[16],life:lf,maxLife:3.4,trail:pts});
    }
    msl(tac.incomingSams,[1680,152,-980],vA(ac.pos,[120,26,-95]),28,-14,36);O(tac,{flares:18,samWarning:true,samMinDist:420});lk(c,g0,'radar',g0.name,Z,880);
    return fin(ac,cam,asp,m,c,tac,CM.CHASE,29.2);
  }
  if(shot==='debrief'){
    const[m,c,tac]=init('fa19','bingo-trap',{killsAir:3,killsRadar:2,killsShip:2,elapsedSec:94.2,score:7850});
    m.activeRingIndex=m.ringsCleared=m.def.rings.length;tac.subsystems={turbine:82,hydraulics:88,fuelTank:76,radar:95};
    rA(ac,[-78,FC.elevation+1.94,-4.5],90,.4,0,0,.08,34,94,{gearDown:true,flaps:2,airbrake:true,onGround:true});
    O(ac,{brakePos:.92,landed:true,stoppedOnRunway:true,wireNumber:3,touchdownFpm:148,touchdownOffsetM:1.2,touchdownAirfield:FC.name,landingGrade:'CARRIER WIRE 3 TRAP'});
    A.updateAvionicsTelemetry(ac);completeMission(m,ac,'CARRIER WIRE 3 TRAP');cam.orbitYaw=.88;cam.orbitPitch=.14;
    return fin(ac,cam,asp,m,c,tac,CM.ORBIT,44);
  }
  const[m,c,tac]=init('yf29','carrier-scramble',{killsAir:1,score:1850,elapsedSec:24.8}),e0=c.enemyFighters[0];
  O(e0,{pos:[640,198,165],vel:[18,4,-55],quat:qH(24,3,-34)});c.enemyFighters[1].pos=[1280,260,290];c.enemyFighters[2].alive=c.enemyFighters[3].alive=false;
  rA(ac,[-325,110,122],84,-2,25,158,1.18,86,100,{vaporConeAlpha:.88});
  btl(c,[[1480,20,440],[1180,10,310],[1400,10,610]],[[1,18,22,16,26],[0,20,26,18,34],[2,14,24,16,24]],[[1,42],[0,54]],[[[930,246,255],.08],[[1120,292,335],.78],[[1010,202,295],.14],[[1220,252,245],1.05],[[860,272,220],.65]],[[1,[720,360,190],8,86],[0,[840,345,210],8,96],[2,[960,320,270],6,94]]);
  fly(ac,c,m,30,-2,25,10,0);
  const b1=A.getAircraftBasis(ac),rg1=vA(ac.pos,vA(vS(b1.forward,335),vS(b1.right,-22)));rg(m,[rg1[0],rg1[1]-3,rg1[2]],84,30,'INTERCEPT');
  msl(c.missiles,[ac.pos[0]+62,ac.pos[1]-24,ac.pos[2]+50],[ac.pos[0]+245,ac.pos[1]+24,ac.pos[2]+10],-2,4,52);
  O(ac,{missileAmmo:7,gLoad:5.4,vaporConeAlpha:.88,speedStreakAlpha:.4});lk(c,e0,'fighter','BANDIT-1',[...e0.vel],890);
  return fin(ac,cam,asp,m,c,tac,CM.CHASE,11.4);
}
