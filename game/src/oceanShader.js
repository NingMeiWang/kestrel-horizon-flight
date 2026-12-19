// Kestrel Horizon V5 — Gerstner/Nyquist Ocean, Island Surf & Kelvin Wakes.

import * as T from '../vendor/three.module.min.js';
import { atmoUniforms, GLSL_ATMOS_FOG, GLSL_HASH_NOISE_2D, GLSL_TONE, syncAtmo } from './glslCommon.js';

const U = (v) => ({ value: v }), v4s = (a) => a.map((x) => new T.Vector4(...x));
const ISLANDS = v4s([[1850,-1320,760,480],[2250,1180,820,520],[4650,-180,1050,780],[-1450,-1150,680,440],[1380,-920,520,360]]);
const GW = v4s([[.956,.292,190,.21],[.731,.682,128,.14],[.883,-.47,84,.1],[.326,.946,56,.068],[.485,-.875,38,.044],[-.242,.97,26,.028]]);
const OCT = v4s([[95,.048,.075,-.042],[34,.072,-.115,.084],[13.5,.115,.165,.125],[5.4,.135,-.24,-.17],[2.2,.125,.34,-.26],[.92,.105,-.46,.33]]);

const OCEAN_VS = `uniform float uTime;uniform vec4 uGW[6];varying vec3 vWP;varying vec2 vSl;
void main(){vec4 w=modelMatrix*vec4(position,1.);float at=1.-smoothstep(450.,2200.,length(w.xz-cameraPosition.xz));vec2 sl=vec2(0);
  if(at>.001)for(int i=0;i<6;i++){vec4 g=uGW[i];float k=6.283/g.z,ph=k*dot(g.xy,w.xz)-sqrt(9.81*k)*uTime,c=cos(ph),a=g.w*at;
    w.xz+=g.xy*((.17+g.w*.85)*a*c);w.y+=a*sin(ph);sl+=g.xy*(k*a*c);}
  vWP=w.xyz;vSl=sl;gl_Position=projectionMatrix*viewMatrix*w;}`;

const OCEAN_FS = `uniform float uTime,uSunGlow,uFogDensity;uniform vec4 uOct[6],uIslands[5];
uniform vec3 uSunDir,uSunColor,uSkyZenith,uSkyMid,uSkyHorizon,uWaterDeep,uWaterShallow;
varying vec3 vWP;varying vec2 vSl;${GLSL_ATMOS_FOG}${GLSL_HASH_NOISE_2D}
#define HZ(d) hzScat(d,L,sc,uSkyHorizon,uSkyMid,uSkyZenith,uSunGlow)
float D(float nh,float a){float k=a*a,d=nh*nh*(k-1.)+1.;return k/(3.14*d*d+1e-6);}
float F(float c){return .02+.98*pow(1.-c,5.);}
void main(){
  vec3 toC=cameraPosition-vWP,sc=uSunColor,ws=uWaterShallow,V=normalize(toC),L=normalize(uSunDir);
  float dist=length(toC),px=clamp(max(length(dFdx(vWP.xz)),length(dFdy(vWP.xz))),.01,5e3),cH=0.,tE=0.,fE=0.;
  mat2 R=mat2(.92,-.39,.39,.92);vec2 sl=vSl*smoothstep(95.,28.,px)*.45,wp=vec2(0);
  for(int i=0;i<6;i++){vec4 o=uOct[i];float w=smoothstep(.5*o.x,.22*o.x,px),e=o.y*o.y;tE+=e;fE+=(1.-w)*e;
    if(w>.0005){vec3 ng=vng((R*vWP.xz)/o.x+o.zw*uTime+wp);vec2 cg=ng.yz*(.75+.55*ng.x);sl+=vec2(dot(R[0],cg),dot(R[1],cg))*o.y*w;cH+=(ng.x-.5)*o.y*w;wp=ng.yz*.16;}else wp*=.5;R=mat2(.8,-.6,.6,.8)*R;}
  vec3 N=normalize(vec3(-sl.x,1.,-sl.y)),rD=normalize(reflect(-V,N)+vec3(0,.002,0)),H=normalize(L+V);
  float nv=max(dot(N,V),.025),nl=max(dot(N,L),0.),nh=max(dot(N,H),0.),rgh=mix(.055,.34,clamp(fE/max(tE,1e-4)*.75+dist/1e4,0.,1.));
  vec3 hz=HZ(-V),sR=mix(HZ(rD),uSkyZenith,smoothstep(.04,.68,max(rD.y,0.)))+sc*pow(max(dot(rD,L),0.),12.)*.2*uSunGlow;
  float mQ=9.;for(int k=0;k<5;k++)mQ=min(mQ,length((vWP.xz-uIslands[k].xy)/uIslands[k].zw));
  vec3 bd=mix(mix(uWaterDeep,ws,clamp(.25+cH*2.,0.,1.)*.6),ws*vec3(1.1,1.8,1.6),smoothstep(1.2,.88,mQ)*.65)+ws*vec3(.7,1.4,1.25)*clamp(cH*3.5,0.,1.)*max(1.-dist/2200.,0.)*.4;
  vec3 col=mix(bd,sR*.78,clamp(F(nv)*.88,0.,.9))+sc*(D(nh,max(rgh*rgh*2.8,.006))*.008/max(4.*nv,.1)+D(nh,rgh*1.1+.12)*(.16+.26*nl))*F(max(dot(V,H),0.))*(.85+.45*uSunGlow);
  if(mQ<1.16){float sN=fbm4(vWP.xz*.026+vec2(.16,-.12)*uTime);
    col=mix(col,sc*.4+.55,clamp(smoothstep(1.16,.95,mQ)*smoothstep(.8,.92,mQ)*(.5+.5*sin((mQ-sN*.08)*48.+uTime*2.2))*smoothstep(.24,.7,sN)*1.4,0.,1.)*max(1.-dist/9e3,0.)*.84);}
  gl_FragColor=vec4(mix(col,hz,max(aFog(dist*1.06,uFogDensity),smoothstep(7600.,15800.,dist))),1.);${GLSL_TONE}`;

export function buildOceanMesh() {
  const u = { ...atmoUniforms(T), uTime: U(0), uGW: U(GW), uOct: U(OCT), uIslands: U(ISLANDS) };
  const m = new T.Mesh(new T.PlaneGeometry(36e3, 36e3, 160, 160).rotateX(-Math.PI / 2), new T.ShaderMaterial({ uniforms: u, vertexShader: OCEAN_VS, fragmentShader: OCEAN_FS }));
  m.frustumCulled = false; m.userData.uniforms = u; return m;
}

export function updateOceanMesh(o, c, t, p) {
  const u = o?.material?.uniforms; if (!u) return;
  const sn = (v) => Math.round((v ?? 0) / 225) * 225;
  o.position.set(sn(c?.x ?? c?.[0]), 0, sn(c?.z ?? c?.[2]));
  u.uTime.value = t; syncAtmo(u, p);
}

const WAKE_VS = `varying vec2 vXZ;varying vec3 vWP;void main(){vXZ=position.xz;vec4 w=modelMatrix*vec4(position,1.);vWP=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`;
const WAKE_FS = `uniform float uTime;uniform vec4 uDim;uniform vec3 uSunColor,uWaterShallow;varying vec2 vXZ;varying vec3 vWP;${GLSL_HASH_NOISE_2D}
void main(){float x=vXZ.x,az=abs(vXZ.y),hL=uDim.x*.5,hW=uDim.y*.5,tl=uDim.z,hB=uDim.w,fB=hL-x,aT=clamp((-hL-x)/tl,0.,1.),n=fbm4(vec2(fB*.09-uTime*1.6,vXZ.y*.14));
  float aZ=hW*smoothstep(0.,uDim.x*.35,fB)+max(fB-hL,0.)*(hB*.74-hW)/tl;
  float bF=exp(-pow((az-aZ)/max(hW*(.28+.3*aT),1.),2.))*(.65+.35*sin(fB*.24-az*.42-uTime*3.2))*smoothstep(-4.,14.,fB)*exp(-max(fB,0.)/(tl*.75));
  float sR=exp(-pow(az/max(hW*(.55+.85*aT),1.),2.))*smoothstep(-hL+8.,-hL-6.,x)*exp(-aT*2.4)*(1.-aT);
  float fm=clamp((bF+sR*1.4*smoothstep(.2+.3*aT,.6+.3*aT,n+sR*.35))*(1.-smoothstep(-hL*.9,-hL*.7,x)*smoothstep(hL*.9,hL*.7,x)*smoothstep(hW*.9,hW*.6,az)*.9),0.,1.)*smoothstep(hB,hB*.68,az);
  float a=clamp(max(fm*.86,(sR*.8+bF*.45)*.32),0.,.88)*(1.-smoothstep(2600.,7200.,length(cameraPosition-vWP)));if(a<.004)discard;
  gl_FragColor=vec4(mix(uWaterShallow*1.4+.12,uSunColor*.45+.58,smoothstep(.12,.72,fm*(.75+.4*n))),a);${GLSL_TONE}`;

export function buildShipWakeMesh(l, w, isC = true) {
  const bX = l * .54, tl = isC ? 580 : 290, sX = -l * .5 - tl, tw = w * (isC ? 2.5 : 3.2);
  const u = { ...atmoUniforms(T), uTime: U(0), uDim: U(new T.Vector4(l, w, tl, tw * .5)) };
  const m = new T.Mesh(new T.PlaneGeometry(bX - sX, tw, 32, 16).rotateX(-Math.PI / 2).translate((bX + sX) * .5, 0, 0), new T.ShaderMaterial({ uniforms: u, vertexShader: WAKE_VS, fragmentShader: WAKE_FS, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
  m.position.y = .28; m.renderOrder = 2; m.userData.uniforms = u; return m;
}

export function updateShipWake(w, t, sd, sc, fc, fd) {
  const u = w?.userData?.uniforms ?? w?.material?.uniforms; if (!u) return;
  u.uTime.value = t; syncAtmo(u, sd, sc, fc, fd);
}
