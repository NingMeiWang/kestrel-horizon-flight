// Sky, Puffs, Plumes, Vapor & Ribbons.
import * as T from '../vendor/three.module.min.js';
import { atmoUniforms, GLSL_ATMOS_FOG, GLSL_HASH_NOISE_2D, GLSL_TONE, setColor, setVec3 } from './glslCommon.js';

const mx = Math.max, S = Math.sin, cl = (v, a = 0, b = 1) => mx(a, Math.min(b, v));
const C3 = (r, g, b) => new T.Color(r, g, b), SUN = () => C3(1, .78, .52), G = () => new T.Group(), M = (g, m) => new T.Mesh(g, m);
const V3 = (...a) => new T.Vector3(...a), CYL = (a, b, h, s, r) => new T.CylinderGeometry(a, b, h, s, r, true);
const MF = (g, m) => { const o = M(g, m); o.frustumCulled = false; o.userData.uniforms = m.uniforms; return o; };
const MV = `gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`, VF = `abs(dot(normalize(normalMatrix*normal),normalize(-m.xyz)))`;
const mkS = (u, vs, fs, o) => {
  for (const k in u) if (!('value' in Object(u[k]))) u[k] = { value: u[k] };
  return new T.ShaderMaterial({ uniforms: u, vertexShader: vs, fragmentShader: GLSL_HASH_NOISE_2D + fs + GLSL_TONE, transparent: true, depthWrite: false, side: T.DoubleSide, ...o });
};

const SKY_FS = `${GLSL_ATMOS_FOG}uniform vec3 uSunDir,uSunColor,uSkyZenith,uSkyMid,uSkyHorizon,uCloudTop,uCloudBottom;uniform float uSunGlow,uTime;varying vec3 vD;
float cm(vec2 p){return SS(.42,.74,fbm4(p*1.45));}
void main(){vec3 d=normalize(vD),s=normalize(uSunDir),sc=uSunColor,ct=uCloudTop,sz=uSkyZenith;float el=max(d.y,0.),sd=max(dot(d,s),0.),eg=SS(0.,.055,el),sg=uSunGlow;
  vec3 hz=hzScat(d,s,sc,uSkyHorizon,uSkyMid,sz,sg),k=mix(mix(hz,uSkyMid,SS(0.,.23,el)),sz,SS(.18,.78,el))+sc*(pow(sd,10.)*.35+pow(sd,96.)*.9)*eg*sg+(sc+vec3(1,.95,.84))*SS(.99978,.99993,sd)*eg;
  if(d.y>.014){vec2 u=d.xz/(d.y+.14)*.8+vec2(3e-3,-1.4e-3)*uTime;float fy=SS(.012,.14,d.y),dn=cm(u);
    k=mix(k,ct*.54+sc*.4,SS(.56,.84,fbm4(u*vec2(4.2,1.1)))*fy*.32);
    if(dn>.004){float tr=exp(-cm(u+s.xz*.14)*1.9);k=mix(k,mix(hz,mix(uCloudBottom,ct,min(tr*1.3,1.))+sc*pow(sd,6.)*tr*sg*.55,fy),dn*fy*SS(.95,.45,d.y)*.95);}}
  gl_FragColor=vec4(d.y<0.?mix(hz,sz*.24,SS(0.,-.26,d.y)):k,1.);`;

export function buildSkyDome() {
  return MF(new T.SphereGeometry(16500, 40, 24), mkS({ ...atmoUniforms(T), uCloudTop: C3(1, .84, .66), uCloudBottom: C3(.28, .24, .33), uTime: 0 }, `varying vec3 vD;void main(){vD=normalize(position);${MV}`, SKY_FS, { transparent: false, side: T.BackSide }));
}

let qGeo;
const PUFF_VS = `uniform vec2 uT;uniform vec3 uSd;varying vec2 vUv;varying vec3 vS;void main(){vUv=uv;float c=cos(uT.x),s=sin(uT.x);vS=normalize((viewMatrix*vec4(uSd,0)).xyz);vec4 m=modelViewMatrix*vec4(0,0,0,1);m.xy+=mat2(c,s,-s,c)*position.xy*uT.y;gl_Position=projectionMatrix*m;}`;
const PUFF_FS = `uniform vec4 uP;uniform vec3 uSc,uSm;varying vec2 vUv;varying vec3 vS;
void main(){vec2 p=vUv*2.-1.;float r=length(p);if(r>1.)discard;
  float ht=uP.z,n=fbm4(p*2.4+vec2(5.3,9.1)*uP.y+vec2(.15,-.24)*uP.x),e=r+(1.-n)*.54,a=SS(.96,.34,e)*uP.w;if(a<.005)discard;
  float nl=max(dot(normalize(vec3(p+(n-.5)*.5,sqrt(max(.06,1.-r*r)))),vS)*.58+.42,0.);
  vec3 c=mix(uSm*.48,uSm*1.5+uSc*.28*nl,nl)+uSc*SS(.38,.84,e)*SS(.97,.84,e)*.45;
  if(ht>.005){float rh=SS(.52,.04,r+(1.-n)*.28)*ht,tp=min(rh*(.6+.9*n)*1.45,1.2);c=mix(c+vec3(1.1,.3,.05)*rh*.5,mix(vec3(1.4,.2,.03),vec3(4.2,3.1,1.7),SS(.35,1.05,tp)),SS(.1,.58,tp));a=min(max(a,rh*uP.w),1.);}
  gl_FragColor=vec4(c,a);`;

export function createVolumetricPuffMesh(seed = 0) {
  return MF(qGeo ||= new T.PlaneGeometry(1, 1), mkS({ uP: new T.Vector4(0, seed, 0, .85), uT: new T.Vector2(seed * 2.4, 12), uSd: V3(.84, .19, -.51).normalize(), uSc: SUN(), uSm: C3(.13, .14, .17) }, PUFF_VS, PUFF_FS));
}

export function updateVolumetricPuff(m, o) {
  const u = m?.userData?.uniforms; if (!u || !o) return;
  const p = u.uP.value, t = u.uT.value;
  if (o.position) setVec3(m.position, o.position);
  p.set(o.time ?? p.x, o.seed ?? p.y, o.heat ?? p.z, o.opacity ?? p.w); t.set(o.rotation ?? t.x, o.scale ?? t.y);
  if (o.sunDir) setVec3(u.uSd.value, o.sunDir).normalize();
  setColor(u.uSc.value, o.sunColor); setColor(u.uSm.value, o.smokeColor);
  if (o.visible != null) m.visible = !!o.visible;
}

const PLUME_VS = `uniform vec3 uP;varying vec2 vUv;varying float vF;void main(){vUv=uv;float x=uv.y;vec4 m=modelViewMatrix*vec4(position.xy*(1.+.05*sin(x*31.4-uP.x*14.)*(1.-x)*uP.y),position.z,1.);vF=mix(.4,1.,${VF});gl_Position=projectionMatrix*m;}`;
const PLUME_FS = `uniform vec3 uP;varying vec2 vUv;varying float vF;
void main(){float x=vUv.y,ab=uP.z,sk=SS(.02,.09,x)*pow(max(sin(x*31.4-uP.x*14.),0.),8.)*(1.-x*.8)*(.35+1.25*ab),th=exp(-x*11.),ax=1.-x;
  vec3 c=mix(vec3(1.2,.36,.05),vec3(.2,.52,1.4),ab*vF*.8)*(.45+.45*ab)*ax*(.85+.3*n2(vec2(vUv.x*15.7,x*9.-uP.x*22.)))+vec3(1.65,.58,.1)*th+mix(vec3(1.75,.88,.23),vec3(.78,1.07,2.18),ab)*sk;
  float a=min((ax*.56+th*.82+sk*.95)*vF*uP.y,1.);if(a<.005)discard;gl_FragColor=vec4(c*vF*uP.y*.45,a);`;

export function createAfterburnerPlumeGroup(nozzles, a2 = 4.2, a3 = .31) {
  const len = mx(a2, a3), r = Math.min(a2, a3), g = G(), ls = nozzles?.length ? nozzles : [[0, 0, 0]];
  const mat = mkS({ uP: V3() }, PLUME_VS, PLUME_FS, { blending: T.AdditiveBlending });
  const geo = CYL(r * .2, r * .98, len, 14, 6).rotateX(1.5708).translate(0, 0, len / 2);
  const nozzleGroups = ls.map(([x, y, z]) => { const s = G(), i = M(geo, mat); i.scale.set(.62, .62, .92); s.position.set(x, y, z); s.add(M(geo, mat), i); return s; });
  const tl = new T.PointLight(0xff8a32, 0, 20, 1.5); tl.position.set(ls.length > 1 ? 0 : ls[0][0], ls[0][1] + .45, ls[0][2] + 1.35);
  g.add(...nozzleGroups, tl); g.visible = false; g.userData = { tl, u: mat.uniforms, nozzleGroups }; return g;
}

export function updateAfterburnerPlume(g, thr = 0, abA, t) {
  if (t == null) { t = abA ?? 0; abA = thr > .85; }
  const d = g?.userData, p = d?.u?.uP?.value; if (!p) return;
  const ab = +!!abA, dr = cl((thr - .16) / .84), it = ab ? .96 + .24 * dr : dr * .48;
  if (!(g.visible = it > .02)) return void (d.tl.intensity = 0);
  p.set(t, it, ab);
  const sZ = ab ? (1.35 + .32 * dr) * (1 + .065 * S(t * 46)) : .32 + .42 * dr, sX = ab ? 1.08 + .1 * dr : .78 + .16 * dr;
  for (const ng of d.nozzleGroups) ng.scale.set(sX, sX, sZ);
  d.tl.intensity = (ab ? 5.2 + 1.8 * dr : .95 * dr) * (.9 + .14 * S(t * 58));
}

const VAP_VS = `varying vec2 vUv;varying float vF;void main(){vUv=uv;vec4 m=modelViewMatrix*vec4(position,1.);vF=${VF};gl_Position=projectionMatrix*m;}`;
const VAP_FS = `uniform vec3 uP,uSunColor;varying vec2 vUv;varying float vF;
void main(){float m=uP.z,sy=sin(3.14*vUv.y),ev=m>.5?sy*sy*vF*.68:sin(3.14*vUv.x)*SS(0.,.16,vUv.y)*(1.-vUv.y)*mix(.58,1.,vF)*1.85;
  float a=ev*SS(.18,.72,fbm4(m>.5?vec2(cos(vUv.x*6.28)*2.2,vUv.y*3.4-uP.x*8.5):vec2(vUv.x*3.6,vUv.y*1.9-uP.x*6.8)))*uP.y;
  if(a<.005)discard;gl_FragColor=vec4(uSunColor*.14+vec3(.86,.88,.91),min(a,.85));`;

export function createTransonicVaporGroup(o = {}) {
  const n = typeof o === 'number', wS = n ? o / 13 : o.wingScale ?? (o.wingSpan || 13) / 13, fS = n ? 1 : o.fuselageScale ?? 1;
  const g = G(), mk = (m) => mkS({ uP: V3(0, 0, m), uSunColor: SUN() }, VAP_VS, VAP_FS), wM = mk(0), sM = mk(1), wg = G();
  wg.scale.setScalar(wS); for (const s of [-1, 1]) wg.add(M(new T.PlaneGeometry(3.5, 4.4).rotateX(-1.5708).translate(s * 2.6, .34, .3), wM));
  const sk = M(CYL(1.1, 4.4, 2.8, 22, 1).rotateX(-1.5708), sM); sk.position.set(0, .08, 1.15); sk.scale.setScalar(fS);
  g.add(wg, sk); g.visible = false; g.userData = { wg, sk, wingUniforms: wM.uniforms, skirtUniforms: sM.uniforms, fS }; return g;
}

export function updateTransonicVapor(g, a = 0, m = .85, gl = 1, t) {
  if (t == null) { t = gl; gl = m; m = .85; }
  const d = g?.userData; if (!d?.wingUniforms) return;
  const v = cl(a), M = mx(0, m), wA = mx(v * .92, cl((Math.abs(gl) - 2.1) / 4) * cl((M - .26) / .44) * .88), sA = mx(v * .72, Math.exp(-((M - .98) ** 2) * 58) * .85);
  if (!(g.visible = wA > .015 || sA > .015)) return;
  d.wingUniforms.uP.value.set(t, wA, 0); d.skirtUniforms.uP.value.set(t, sA, 1);
  d.wg.visible = wA > .015; d.sk.visible = sA > .015;
  const b = d.fS, p = 1 + .04 * S(t * 24); d.sk.scale.set(b * p, b * p, b * (.92 + .16 * sA));
}

const RIBBON_FS = `uniform float uTime;uniform vec4 uCfg;uniform vec3 uB,uS,uSunColor,uTint;varying vec2 vUv;
void main(){float g=vUv.x,l=abs(vUv.y-.5)*2.,c=uCfg.w,pf=fbm4(vec2(g*uCfg.z-uTime*1.15+uCfg.y*7.3,vUv.y*2.4+uCfg.y*3.1));
  float a=SS(1.04,.2,l+(1.-pf)*(.46+g*.2))*SS(0.,.025,g)*pow(max(1.-g,1e-4),mix(.42,1.45,c))*uCfg.x;if(a<.005)discard;
  vec3 lt=uB*mix(.89,.94,c)+uSunColor*mix(.16,.09,c);
  gl_FragColor=vec4(mix(uS,lt,SS(.16,.8,vUv.y*.75+pf*.4))*uTint+vec3(2.2,1.25,.48)*(1.-c)*exp(-g*24.)*(1.-l*.65),min(a,.96));`;

export function createSmokeRibbonMaterial(o = {}) {
  const c = +!!o.isContrail, col = (v, r, g, b) => { const x = C3(r, g, b); setColor(x, v); return x; };
  return mkS({ uTime: 0, uCfg: new T.Vector4(o.opacity ?? (c ? .46 : .78), o.seed ?? 0, o.noiseFreq ?? (c ? 9.5 : 15), c), uB: col(o.color, 1, .99, .98), uS: col(o.shadowColor, .38, .42, .5), uSunColor: col(o.sunColor, 1, .78, .52), uTint: col(o.tint, .95, .93, .9) }, `varying vec2 vUv;void main(){vUv=uv;${MV}`, RIBBON_FS);
}
