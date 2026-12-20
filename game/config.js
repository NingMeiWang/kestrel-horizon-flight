export function getAircraftSpec(id) {
  return AIRCRAFT_CATALOG.find((a)=>a.id===({kf21:'yf29',a12:'fa19'}[id]??id))??AIRCRAFT_CATALOG[0];
}
export const AIRCRAFT_CATALOG=[
  ['yf29','YF-29 VANGUARD','STEALTH FLEET INTERCEPTOR','VANGUARD-1',4300,23,43e3,1.58,.021,.046,.38,.032,.028,.115,17.5,1.62,1.78,2.55,.78,4.2,4.7,3.3,8.5,.19,2.55,1,1.88,620,210,390,6.45,.04,1.85],
  ['vx14','VX-14 KESTREL','FORWARD-SWEPT DOGFIGHTER','KESTREL-2',3850,21.8,41e3,1.62,.02,.044,.36,.03,.026,.12,19.5,1.66,2.08,2.92,.85,4.4,5,3.4,9.2,.22,2.7,.94,1.82,580,195,365,6.15,-.02,2.35],
  ['fa19','FA-19 IRONHAWK','HEAVY NAVAL STRIKE JET','IRONHAWK-3',5150,28.6,46500,1.38,.025,.042,.5,.038,.03,.13,18.5,1.82,1.52,2.02,.74,4.5,4.8,3.5,7.5,.14,2.05,1.38,1.94,720,230,440,7.35,.08,.75],
].map((r)=>({...obj('id name role callsign mass wingArea maxDryThrust afterburnerBoost baseDrag inducedDragFactor flapLiftBonus flapDragBonus gearDragBonus brakeDragBonus stallAoADeg maxLiftCoeff pitchAuthority rollAuthority yawAuthority dampingPitch dampingRoll dampingYaw maxSafeG fuelBurnDryPerSec fuelBurnABMultiplier hullScale gearHeight maxTouchdownFpm greaserFpm firmFpm',r),airDensity0:1.225,wingtipOffsetL:[-r[30],r[31],r[32]],wingtipOffsetR:r.slice(30)}));
export const FRIENDLY_CARRIER=obj('id name code runwayLabel x z elevation headingDeg length width',['cvn-09','CVN-09 VANGUARD','CVN-09','09',0,0,21,90,340,72]);
export const ENEMY_CARRIER=obj('id name code x z elevation headingDeg length width maxHp',['cv-77','CV-77 KRAKEN','CV-77',3150,-240,20,265,325,68,320]);
export const FRIENDLY_ESCORTS=[['ddg-14','DDG-14 VALKYRIE',240,-310],['ddg-22','DDG-22 TRIDENT',-120,330]].map(([id,name,x,z])=>({id,name,x,z,headingDeg:90,length:155,width:22}));
export const ENEMY_ESCORTS=[['cg-41','CG-41 BASTION',2740,-560,268],['cg-44','CG-44 SCORPION',2780,160,262]].map(([id,name,x,z,headingDeg])=>({id,name,x,z,headingDeg,length:165,width:24,maxHp:140}));
export const SIM_STEP=1/60,METERS_TO_FEET=3.28084,MPS_TO_KNOTS=1.94384,MPS_TO_FPM=196.8504,METERS_TO_NM=539957e-9,WORLD={halfSize:9500,seaLevel:0,gravity:9.81,maxAltitude:3600};
export const ARCHIPELAGO_ISLANDS=list('id name x z rx rz peakY rot seed',[['north-ridge','KESTREL RIDGE',1850,-1320,760,480,365,.25,1.7],['south-citadel','BASALT CITADEL',2250,1180,820,520,390,-.32,3.4],['east-caldera','CALDERA SPIRE',4650,-180,1050,780,520,1.1,5.1],['west-headland','WEST HEADLAND',-1450,-1150,680,440,295,.4,7.3],['harbor-stack','BEACON STACK',1380,-920,520,360,255,-.2,9.2]]);
export const RADAR_GARRISONS=list('id name x z maxHp',[['sam-alpha','RADAR SITE ALPHA',1680,-980,90],['sam-bravo','SAM BATTERY BRAVO',3820,-260,100],['sam-charlie','COASTAL RADAR CHARLIE',2040,820,90]]);
export const WEAPONS=obj('cannonAmmoMax cannonFireInterval cannonSpeed cannonDamage cannonRange missileAmmoMax missileCooldown missileSpeed missileTurnRate missileDamage missileLockRange missileLockConeDeg missileLockTime',[600,.068,760,14,1950,8,.65,390,4.8,95,3400,24,.45]);
export const ATMOSPHERE_PRESETS=Object.fromEntries(['sunset','battle'].map((k,i)=>[k,list('name sunDir sunColor skyZenith skyMid skyHorizon fogColor fogDensity waterDeep waterShallow cloudTop cloudBottom sunGlow',[['Pacific Golden Dusk',[.92,.15,-.36],[1,.72,.4],[.032,.078,.195],[.1,.21,.39],[.95,.52,.22],[.56,.38,.3],105e-6,[.008,.036,.082],[.024,.115,.175],[1.05,.74,.46],[.16,.16,.24],.92],['Crimson Flak Dusk',[.88,.13,-.46],[1,.54,.26],[.024,.048,.125],[.085,.135,.26],[.88,.36,.17],[.34,.22,.24],13e-5,[.008,.024,.058],[.022,.092,.148],[.96,.52,.34],[.11,.11,.18],.88]])[i]]));
export const CAMERA_MODES={CHASE:'chase',COCKPIT:'cockpit',ORBIT:'orbit'};

export const clamp=(v,a,b)=>(v<a?a:v>b?b:v),lerp=(a,b,t)=>a+(b-a)*t,smoothstep=(a,b,x)=>sm(clamp((x-a)/(b-a),0,1)),
  degToRad=(d)=>d*R,radToDeg=(r)=>r/R,wrapAngleDeg=(d)=>((d%360)+360)%360,vec3=(x=0,y=0,z=0)=>[x,y,z],v3Len=(a)=>hypot(...a),
  v3Dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0),v3Add=(a,b,o)=>mp(a,(v,i)=>v+b[i],o),v3Sub=(a,b,o)=>mp(a,(v,i)=>v-b[i],o),
  v3Scale=(a,s,o)=>mp(a,(v)=>v*s,o),v3Lerp=(a,b,t,o)=>mp(a,(v,i)=>lerp(v,b[i],t),o),
  v3Cross=([x,y,z],[X,Y,Z],o)=>w(o,[y*Z-z*Y,z*X-x*Z,x*Y-y*X]),v3Norm=(a,o)=>nrm(a,o,[0,0,0]),
  quatIdentity=()=>[...Q0],quatNorm=(q,o)=>nrm(q,o,Q0),quatConjugate=([x,y,z,s],o)=>w(o,[-x,-y,-z,s]),
  quatMul=([x,y,z,s],[X,Y,Z,S],o)=>w(o,[s*X+x*S+y*Z-z*Y,s*Y-x*Z+y*S+z*X,s*Z+x*Y-y*X+z*S,s*S-x*X-y*Y-z*Z]),
  quatFromAxisAngle=(a,r,o)=>nrm([...v3Scale(a,sin(r/2)),cos(r/2)],o,Q0),
  quatFromHeadingPitchRoll=(h,p,r)=>[[-h,1],[p,0],[-r,2]].reduce((q,[d,i])=>quatMul(q,[...ax(i,sin(d*R/2)),cos(d*R/2)]),Q0),
  quatRotateVec=(q,v,o)=>w(o,quatMul(quatMul(q,[...v,0]),quatConjugate(q)).slice(0,3)),
  quatSlerp=(a,b,t,o)=>{let d=v3Dot(a,b),g=d<0?((d=-d),-1):1;const th=acos(clamp(d,-1,1)),s=sin(th),[k0,k1]=d>.9995?[1-t,t*g]:[sin(th*(1-t))/s,sin(th*t)/s*g];return nrm(a.map((v,i)=>k0*v+k1*b[i]),o,Q0);},
  mat4Identity=(o=M())=>(o.fill(0),o[0]=o[5]=o[10]=o[15]=1,o),mat4Translate=(p,o=M())=>(mat4Identity(o),o.set(p,12),o),
  mat4Mul=(a,b,o=M())=>(o.set(F.flatMap((c)=>F.map((i)=>F.reduce((s,k)=>s+a[i+k*4]*b[c*4+k],0)))),o),
  mat4Perspective=(f,a,n,r,o=M())=>{const k=1/tan(f/2),d=n-r;return o.fill(0),o[0]=k/a,o[5]=k,o[10]=(r+n)/d,o[11]=-1,o[14]=2*r*n/d,o;},
  mat4LookAt=(e,t,u,o=M())=>{const z=v3Norm(v3Sub(e,t)),x=v3Norm(v3Cross(u,z)),y=v3Cross(z,x);return o.set([...Z.flatMap((i)=>[x[i],y[i],z[i],0]),...[x,y,z].map((v)=>-v3Dot(v,e)),1]),o;},
  mat4FromRTS=(q,p,s=[1,1,1],o=M())=>(o.set([...s.flatMap((v,i)=>[...quatRotateVec(q,ax(i,v)),0]),...p,1]),o),
  projectPoint=(p,mt,wd,ht)=>{const [x,y,z,cw]=F.map((i)=>Z.reduce((s,j)=>s+mt[i+j*4]*p[j],mt[i+12])),X=x/cw,Y=y/cw;return cw>1e-3?{x:(.5+X/2)*wd,y:(.5-Y/2)*ht,z:z/cw,ndcX:X,ndcY:Y,inFront:abs(X)<=1.2&&abs(Y)<=1.2}:{x:0,y:0,z,inFront:false};},
  valueNoise2D=(x,z)=>{const ix=floor(x),iz=floor(z),u=sm(x-ix),L=(j)=>lerp(h2(ix,iz+j),h2(ix+1,iz+j),u);return lerp(L(0),L(1),sm(z-iz));},
  fbm2D=(x,z,n=4)=>oct(x,z,n,.5,.5,2.04,0),ridgedNoise2D=(x,z,n=4)=>oct(x,z,n,.55,.48,2.07,1);

const {sin,cos,tan,acos,abs,floor,hypot,PI}=Math,R=PI/180,Z=[0,1,2],F=[0,1,2,3],Q0=[0,0,0,1];
function obj(k,r){return Object.fromEntries(k.split(' ').map((x,i)=>[x,r[i]]));}
function list(k,a){return a.map((r)=>obj(k,r));}
function M(){return new Float32Array(16);}
function w(o=[],a){return Object.assign(o,a);}
function mp(a,f,o=[]){return w(o,a.map(f));}
function nrm(a,o,fb){const l=hypot(...a);return l>1e-8?mp(a,(v)=>v/l,o):w(o,fb);}
function sm(t){return t*t*(3-2*t);}
function ax(i,v=1){return Z.map((j)=>(i==j?v:0));}
function h2(x,z){const s=sin(x*127.1+z*311.7)*43758.5453;return s-floor(s);}
function oct(x,z,n,a,d,f,r){let s=0,q=1,k=0;for(;n--;k+=a,a*=d,q*=f){const v=valueNoise2D(x*q,z*q);s+=(r?(1-abs(v*2-1))**2:v)*a;}return s/k;}
