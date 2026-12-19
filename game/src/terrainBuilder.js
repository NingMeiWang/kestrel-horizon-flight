import * as T from '../vendor/three.module.min.js';
import {fbm2D,ridgedNoise2D,smoothstep} from './math3d.js';
import {atmoUniforms,GLSL_ATMOS_FOG,GLSL_HASH_NOISE_2D,GLSL_TONE,syncAtmo} from './glslCommon.js';

export const ARCHIPELAGO_ISLANDS=[
  [1850,-1320,760,480,365,.25,1.7],[2250,1180,820,520,390,-.32,3.4],[4650,-180,1050,780,520,1.1,5.1],
  [-1450,-1150,680,440,295,.4,7.3],[1380,-920,520,360,255,-.2,9.2],
].map(([x,z,rx,rz,peakY,rot,seed])=>({x,z,rx,rz,peakY,rot,seed}));

function sampleIsl(i,x,z) {
  const dx=x-i.x,dz=z-i.z;if(Math.hypot(dx,dz)>Math.max(i.rx,i.rz)*1.04)return 0;
  const c=Math.cos(i.rot),s=Math.sin(i.rot),nx=(dx*c-dz*s)/i.rx,nz=(dx*s+dz*c)/i.rz,q=Math.hypot(nx,nz),qW=q<1?q+fbm2D(nx*2.4+i.seed,nz*2.4-i.seed*.7,3)*.14:1;
  if(qW>=1)return 0;
  const pk=Math.max(Math.exp(-((nx+.27)**2*4.2+(nz+.08)**2*5.8)),Math.exp(-((nx-.33)**2*5.2+(nz-.14)**2*6.4))*.86);
  let h=smoothstep(1,.8,qW)*(.1+(pk*.72+(1-qW)*.34)*(.52+ridgedNoise2D(nx*3.1+i.seed*2.3,nz*3.1+i.seed,4)*.78));
  if(i.peakY>450)h*=1-Math.exp(-((nx-.04)**2+(nz+.02)**2)*18)*.28;
  return Math.max(0,h*i.peakY);
}

export function sampleArchipelagoHeight(x,z) {let m=0;for(const i of ARCHIPELAGO_ISLANDS)m=Math.max(m,sampleIsl(i,x,z));return m;}

const TERRAIN_VS=`attribute vec3 color;varying vec3 vP,vN,vC;void main(){vec4 w=modelMatrix*vec4(position,1.);vP=w.xyz;vN=normalize(mat3(modelMatrix)*normal);vC=color;gl_Position=projectionMatrix*viewMatrix*w;}`;
const TERRAIN_FS=`uniform vec3 uSunDir,uSunColor,uSkyZenith,uSkyMid,uSkyHorizon;uniform float uSunGlow,uFogDensity,uHasMap;uniform sampler2D uCliffMap;varying vec3 vP,vN,vC;${GLSL_ATMOS_FOG}${GLSL_HASH_NOISE_2D}
void main(){vec3 t=cameraPosition-vP,V=normalize(t),L=normalize(uSunDir),sc=uSunColor;float stB=sin(vP.y*.32+fbm4(vP.xz*.018)*5.)*.12;vec3 N=normalize(vN+vec3(fbm4(vP.xz*.045)-.5,stB,fbm4(vP.zx*.045+4.3)-.5)*.45);float d=length(t),w=1.-SS(0.,22.,vP.y),nl=max(dot(N,L),0.);
  vec3 a=vC*(.8+.32*fbm4(vP.xz*.022+vP.y*.015))*mix(1.,.58,w);
  if(uHasMap>.5)a*=mix(vec3(1),texture2D(uCliffMap,vP.xz*.0045).rgb*1.45,.45);
  vec3 c=a*(mix(uSkyZenith*.47+.05,uSkyMid*.61+uSkyHorizon*.19,N.y*.5+.5)+sc*(nl*1.38+.12))+sc*pow(max(dot(N,normalize(L+V)),0.),mix(18.,48.,w))*mix(.06,.32,w)*nl;
  gl_FragColor=vec4(mix(c,hzScat(-V,L,sc,uSkyHorizon,uSkyMid,uSkyZenith,uSunGlow),aFog(d*1.06*mix(1.,.72,min(vP.y/520.,1.)),uFogDensity)),1.);${GLSL_TONE}`;

function islandGeo(i) {
  const c=Math.cos(i.rot),s=Math.sin(i.rot),S=(a,b)=>sampleIsl(i,a,b),n=105*81*3,P=new Float32Array(n),N=new Float32Array(n),C=new Float32Array(n),I=[];
  for(let z=0;z<=80;z++)for(let x=0;x<=104;x++){
    const lx=(x/104*2.08-1.04)*i.rx,lz=(z/80*2.08-1.04)*i.rz,wx=i.x+lx*c+lz*s,wz=i.z-lx*s+lz*c;
    const h=S(wx,wz),nx=S(wx-8,wz)-S(wx+8,wz),nz=S(wx,wz-8)-S(wx,wz+8),iv=1/Math.hypot(nx,16,nz),ny=16*iv;
    const k=(z*105+x)*3,st=smoothstep(.84,.56,ny)*.45,w0=1-st,m=smoothstep(22,68,h),hi=smoothstep(145,310,h);
    P.set([wx,h>.05?h:-3.5,wz],k);N.set([nx*iv,ny,nz*iv],k);
    C.set([(.13+m*.13+hi*.17)*w0+.21*st,(.14+m*.14+hi*.13)*w0+.2*st,(.16+m*.04+hi*.18)*w0+.22*st],k);
    if(z<80&&x<104){const a=z*105+x,d=a+105;I.push(a,d,a+1,a+1,d,d+1);}
  }
  const g=new T.BufferGeometry().setIndex(I);[['position',P],['normal',N],['color',C]].forEach(([k,a])=>g.setAttribute(k,new T.BufferAttribute(a,3)));return g;
}

const G=()=>new T.Group(),sm=(c,r,m=.1)=>new T.MeshStandardMaterial({color:c,roughness:r,metalness:m}),bm=(c,o)=>new T.MeshBasicMaterial({color:c,...o});
const M=(g,m,x=0,y=0,z=0,rx=0)=>{const o=new T.Mesh(g,m);o.position.set(x,y,z);o.rotation.x=rx;return o;};
const cyl=(a,b,h,s,m,...p)=>M(new T.CylinderGeometry(a,b,h,s),m,...p),box=(w,h,d,m,...p)=>M(new T.BoxGeometry(w,h,d),m,...p);
const spr=(map,color,sz,y)=>{const s=new T.Sprite(new T.SpriteMaterial({map,color,transparent:true,opacity:.9,blending:T.AdditiveBlending,depthWrite:false}));s.scale.set(sz,sz,1);s.position.y=y;return s;};

export function buildVolcanicArchipelago(tex) {
  const g=G(),cr=tex?.cliffRock||null,u={...atmoUniforms(T),uHasMap:{value:cr?1:0},uCliffMap:{value:cr}},mat=new T.ShaderMaterial({uniforms:u,vertexShader:TERRAIN_VS,fragmentShader:TERRAIN_FS});
  for(const i of ARCHIPELAGO_ISLANDS)g.add(M(islandGeo(i),mat));
  if(tex?.flareSprite){const b=spr(tex.flareSprite,0xffd278,34,Math.max(24,sampleArchipelagoHeight(1360,-790))+10);b.position.x=1360;b.position.z=-790;g.add(b);}
  g.userData={uniforms:u,updateAtmosphere:(...a)=>syncAtmo(u,...a)};return g;
}

export function buildRadarGarrisonMesh(tex) {
  const g=G(),cc=sm(0x5c605c,.88),st=sm(0x2a3036,.48,.62),ol=sm(0x454e3c,.72,.22),dm=sm(0xdce2e6,.45),dish=G(),sam=G(),bc=M(new T.SphereGeometry(.65,8,8),bm(0xff2818),-5.6,17.2,4.8);
  dish.position.set(4.5,10.6,1.8);dish.add(cyl(1.1,1.6,3.6,8,st,0,-1.8),box(7.2,2.8,.55,dm,0,0,0,-.18),cyl(.16,.16,2.8,6,st,0,.2,1.5,1.57));
  sam.position.set(1.2,8.2,-5.6);sam.add(cyl(2,2.4,1.8,8,ol),box(1.3,1.3,6.8,ol,-1.05,2.2,.4,-.64),box(1.3,1.3,6.8,ol,1.05,2.2,.4,-.64));
  if(tex?.flareSprite)bc.add(spr(tex.flareSprite,0xff3020,14,0));
  g.add(cyl(11,13.5,12.5,8,cc,0,.25),cyl(11.4,11.4,1.4,8,st,0,6.9),M(new T.IcosahedronGeometry(4.6,1),dm,-4.2,9.8,-2.4),cyl(.18,.26,9.5,6,st,-5.6,12.2,4.8),dish,sam,bc);
  return Object.assign(g,{userData:{dish,beacon:bc}});
}

export function buildTacticalTargetRing() {
  const g=G(),em=bm(0x3cff9e,{transparent:true,opacity:.88}),gd=bm(0xffbe44),tr=(r,t,s)=>M(new T.TorusGeometry(r,t,8,s),em);
  g.add(tr(1,.044,32),tr(1.06,.016,8),M(new T.RingGeometry(.84,1.15,32),bm(0x3cff9e,{transparent:true,opacity:.26,blending:T.AdditiveBlending,side:T.DoubleSide,depthWrite:false})));
  for(let k=0;k<4;k++){const a=k*1.5708,t=box(.08,.22,.14,gd,Math.cos(a)*.92,Math.sin(a)*.92);t.rotation.z=a+1.5708;g.add(t);}
  return g;
}
