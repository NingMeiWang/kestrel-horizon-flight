// Shared GLSL noise, fog & uniform helpers.

export const setVec3 = (t, v) => v && (v.x != null ? t.set(v.x, v.y, v.z) : t.set(v[0] || 0, v[1] || 0, v[2] || 0));
export const setColor = (t, v) => v != null && (Array.isArray(v) ? t.setRGB(v[0] || 0, v[1] || 0, v[2] || 0) : v.isColor ? t.copy(v) : t.set(v));

const CD = [['sunColor',1,.72,.4],['skyZenith',.032,.078,.195],['skyMid',.1,.21,.39],['skyHorizon',.95,.52,.22],['waterDeep',.008,.036,.082],['waterShallow',.024,.115,.175],['fogColor',.56,.38,.3]];
const uk = (k) => 'u' + k[0].toUpperCase() + k.slice(1);

export function atmoUniforms(T) {
  const u = { uSunDir: { value: new T.Vector3(.92, .15, -.36).normalize() }, uFogDensity: { value: 1.05e-4 }, uSunGlow: { value: .92 } };
  for (const [k, r, g, b] of CD) u[uk(k)] = { value: new T.Color(r, g, b) };
  return u;
}

export function syncAtmo(u, p, sc, fc, fd, ex) {
  if (!u || p == null) return;
  if (p.isVector3 || Array.isArray(p) || p.x != null) p = { sunDir: p, sunColor: sc, fogColor: fc, fogDensity: fd, ...ex };
  if (p.sunDir && u.uSunDir) setVec3(u.uSunDir.value, p.sunDir).normalize();
  for (const [k] of CD) if (u[uk(k)]) setColor(u[uk(k)].value, p[k]);
  if (p.fogDensity != null && u.uFogDensity) u.uFogDensity.value = p.fogDensity;
  if (p.sunGlow != null && u.uSunGlow) u.uSunGlow.value = p.sunGlow;
}

export const GLSL_TONE = `\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}`;

export const GLSL_HASH_NOISE_2D = `
#define SS smoothstep
float h21(vec2 p){p=fract(p*vec2(127.1,311.7));p+=dot(p,p+34.5);return fract(p.x*p.y);}
vec3 vng(vec2 p){vec2 i=floor(p),f=fract(p),e=vec2(1,0),u=f*f*f*(f*(f*6.-15.)+10.);float a=h21(i),b=h21(i+e)-a,c=h21(i+e.yx)-a,d=h21(i+1.)-a-b-c;return vec3(a+b*u.x+c*u.y+d*u.x*u.y,30.*f*f*(f*(f-2.)+1.)*vec2(b+d*u.y,c+d*u.x));}
float n2(vec2 p){return vng(p).x;}
float fbm4(vec2 p){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*n2(p);p=mat2(.8,-.6,.6,.8)*p*2.04+vec2(2.3,5.7);a*=.5;}return s;}`;

export const GLSL_NOISE_3D = `
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.yzx+33.3);return fract((p.x+p.y)*p.z);}
float m3(vec3 i,vec2 f,float z){vec3 o=vec3(0,1,z);return mix(mix(h31(i+o.xxz),h31(i+o.yxz),f.x),mix(h31(i+o.xyz),h31(i+o.yyz),f.x),f.y);}
float n3(vec3 p){vec3 i=floor(p),f=fract(p);f*=f*(3.-2.*f);return mix(m3(i,f.xy,0.),m3(i,f.xy,1.),f.z);}`;

export const GLSL_ATMOS_FOG = `
vec3 hzScat(vec3 v,vec3 sd,vec3 sc,vec3 sh,vec3 sm,vec3 sz,float sg){vec3 s=normalize(sd);vec2 h=normalize(v.xz+1e-5);float f=dot(h,normalize(s.xz+1e-5))*.5+.5,c=max(dot(vec3(h.x,0,h.y),s),0.);return mix(mix(sm*.72,sh*.36+sz*.64,.54),sh*.88,pow(max(f,1e-4),1.45))+sh*(.06+.09*f*f)+sc*clamp(.01/pow(max(1.61-1.56*c,.06),1.5),0.,.46)*sg;}
float aFog(float d,float n){return clamp(1.-exp(-pow(max(d*n,1e-4),1.35)),0.,1.);}`;
