import * as T from '../vendor/three.module.min.js';
import {ARCHIPELAGO_ISLANDS as ISL,FRIENDLY_CARRIER as FC} from './config.js';

const {sin,cos,abs,min,max,round,hypot,PI}=Math,TAU=PI*2,G1='#4cff9e',AM='#ffc024',B=T.BoxGeometry,C=T.CylinderGeometry,G=T.Group,V3=T.Vector3,dr=(d)=>d*PI/180;
const mt=(c,m=.5,r=.44,ex)=>new T.MeshStandardMaterial({color:c,metalness:m,roughness:r,...ex}),lm=(c,e,i=1)=>mt(c,.1,.24,{emissive:e,emissiveIntensity:i}),bm=(c,ex)=>new T.MeshBasicMaterial({color:c,...ex});
const aM=(g,geo,mat,p,r)=>{const m=new T.Mesh(geo,mat);p&&m.position.set(...p);r&&m.rotation.set(...r);g.add(m);return m;};
const aB=(g,s,m,p,r)=>aM(g,new B(...s),m,p,r),gp=(pa,p,r)=>{const g=new G();p&&g.position.set(...p);r&&g.rotation.set(...r);pa.add(g);return g;};
const tb=(pts,sg,rd,rs,cl=false)=>new T.TubeGeometry(new T.CatmullRomCurve3(pts,cl),sg,rd,rs,cl),cy=(a,b,h,s,rx=0)=>new C(a,b,h,s).rotateX(rx);
const ln=(c,a,b,x,y,s,w=2)=>{c.strokeStyle=s;c.lineWidth=w;c.beginPath();c.moveTo(a,b);c.lineTo(x,y);c.stroke();};
const ci=(c,x,y,r,f,s,w=2)=>{c.beginPath();c.arc(x,y,r,0,TAU);f&&(c.fillStyle=f,c.fill());s&&(c.strokeStyle=s,c.lineWidth=w,c.stroke());};
const rc=(c,x,y,w,h,f,s)=>{f&&(c.fillStyle=f,c.fillRect(x,y,w,h));s&&(c.strokeStyle=s,c.lineWidth=2.4,c.strokeRect(x,y,w,h));};
const tx=(c,s,x,y,f=G1,sz=16)=>{c.fillStyle=f;c.font=`bold ${sz}px monospace`;c.fillText(s,x,y);};

export function buildCockpitGroup(t0) {
  const root=new G(),nm=t0?.aircraftNormal||null,sk=t0?.aircraftSkin||null,rg=t0?.aircraftRoughness||null;
  const bowM=mt(0x28303b,.5,.44,{map:sk,normalMap:nm,roughnessMap:rg}),flM=mt(0x3a4452,.58,.38,{map:sk,normalMap:nm}),rvM=mt(0x98a8b8,.85,.24);
  const coM=mt(0x181e24,.24,.72,{normalMap:nm,roughnessMap:rg}),bzM=mt(0x262e38,.48,.46),knM=mt(0x6a7888,.78,.26),lbM=bm(0x38d878);
  const mkC=(w,fn)=>{const c=document.createElement('canvas');c.width=c.height=w;const x=c.getContext('2d');fn&&fn(x);const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.minFilter=t.magFilter=T.LinearFilter;t.generateMipmaps=false;return{ctx:x,tx:t};};
  const hT=mkC(64,(x)=>{rc(x,0,0,64,64,'#14171b');x.fillStyle='#eab518';for(let i=-64;i<128;i+=16){x.beginPath();x.moveTo(i,0);x.lineTo(i+8,0);x.lineTo(i-56,64);x.lineTo(i-64,64);x.fill();}}).tx;
  hT.wrapS=hT.wrapT=T.RepeatWrapping;const hzM=mt(0xffffff,.22,.52,{map:hT});

  const aPts=(rx,ry,zC,zD)=>Array.from({length:27},(_,i)=>{const a=dr(-28+i*236/26),cs=cos(a);return new V3(cs*rx,.9+sin(a)*ry,zC+cs*cs*zD);});
  const inC=new T.CatmullRomCurve3(aPts(.502,.46,-2.852,.08)),rvC=new T.CatmullRomCurve3(aPts(.514,.471,-2.842,.08));
  aM(root,tb(aPts(.53,.486,-2.865,.085),52,.025,10),bowM);aM(root,new T.TubeGeometry(inC,52,.0155,8,false),flM);

  const rvG=cy(.0044,.0052,.0048,8),eye=new V3(0,1.07,-2.3),up=new V3(0,1,0),td=new V3(),bsG=cy(.015,.017,.02,8,PI/2);
  for(let i=0;i<32;i++){const p=rvC.getPointAt(.03+i/31*.94);aM(root,rvG,rvM,[p.x,p.y,p.z]).quaternion.setFromUnitVectors(up,td.subVectors(eye,p).normalize());}
  for(const[a0,a1,sx]of[[.24,.35,1],[.65,.76,-1],[.07,.16,1],[.84,.93,-1]]){
    const p0=inC.getPointAt(a0),p1=inC.getPointAt(a1),md=p0.clone().add(p1).multiplyScalar(.5).add(new V3(-sx*.022,-.024,.034));
    aM(root,tb([p0,p0.clone().lerp(md,.58),md,p1.clone().lerp(md,.58),p1],14,.0085,8),bowM);aM(root,bsG,flM,[p0.x,p0.y,p0.z]);aM(root,bsG,flM,[p1.x,p1.y,p1.z]);
  }

  const mir=gp(root,[0,1.356,-2.835],[dr(14),0,0]);aB(mir,[.168,.026,.024],bowM);aB(mir,[.024,.024,.018],flM,[0,.018,-.006]);aM(mir,new T.PlaneGeometry(.152,.017),mt(0xaab8c6,.96,.06),[0,0,.0126]);
  const aB0=gp(root,[.158,1.33,-2.83],[dr(10),dr(-14),dr(-12)]);aB(aB0,[.038,.066,.028],bowM);aB(aB0,[.04,.004,.016],coM,[0,.033,.016]);
  const lA=[lm(0x4a1214,0xff2a32,.35),lm(0x5a3e0c,0xffb418,1.85),lm(0x164a22,0x2eff6e,.35),lm(0x5c3804,0xffaa10,1.2),lm(0x521010,0xff2c24,.5),lm(0x0c4a20,0x2eff72,1.65)];
  [2,1,0].forEach((k,i)=>aB(aB0,[.026,.014,.005],lA[k],[0,(1-i)*.019,.0145]));

  [[[.19,.048,.135],bzM,[0,.9,-2.94]],[[.165,.014,.095],flM,[0,.926,-2.93]],[[.7,.028,.24],mt(0x11151a,.06,.94),[0,.87,-3.02],[dr(8),0,0]],[[1.06,.36,.08],coM,[0,.71,-2.96]]].forEach((q)=>aB(root,...q));
  aM(root,cy(.028,.036,.02,12),coM,[0,.93,-2.922]);aM(root,new T.SphereGeometry(.024,12,8,0,TAU,0,PI*.55),mt(0x103824,.82,.1,{emissive:0x22ff78,emissiveIntensity:.6}),[0,.932,-2.922]).scale.y=.65;
  const hP=[[-.086,.916],[.086,.916],[.136,.976],[.138,1.132],[.068,1.228],[-.068,1.228],[-.138,1.132],[-.136,.976]].map(([x,y])=>new T.Vector2(x,y));
  aM(root,new T.ShapeGeometry(new T.Shape(hP)),bm(0x3cff88,{transparent:true,opacity:.045,side:2,depthWrite:false}),[0,0,-2.904]);
  aM(root,tb(hP.map((p)=>new V3(p.x,p.y,-2.903)),44,.0016,6,true),bm(0x7effb0,{transparent:true,opacity:.72,depthWrite:false}));
  aM(root,tb([[-.54,.775],[-.37,.878],[-.2,.916],[0,.922],[.2,.916],[.37,.878],[.54,.775]].map(([x,y])=>new V3(x,y,-2.93)),32,.024,8),coM);
  for(const s of[-1,1]){
    const st=gp(root,[s*.114,1.002,-2.908],[dr(6),0,-s*dr(8.5)]);aB(st,[.014,.185,.022],bowM);aB(st,[.007,.175,.012],flM,[-s*.008,.004,.004]);aB(st,[.022,.026,.032],bzM,[0,-.086,-.004]);
    aB(root,[.18,.42,.75],coM,[s*.56,.65,-2.65]);aB(root,[.032,.026,.62],bowM,[s*.5,.835,-2.62]);
    const wb=gp(root,[s*.182,.898,-2.892],[0,-s*dr(7),0]);aB(wb,[.095,.026,.018],bzM);aB(wb,[.016,.013,.005],lA[3],[-.015,0,.01]);aB(wb,[.018,.012,.005],lA[s>0?4:5],[.016,0,.01]);
    const ej=gp(root,[s*.356,.748,-2.856],[dr(-8),-s*dr(14),s*dr(6)]);aB(ej,[.022,.072,.018],hzM);aM(ej,new T.TorusGeometry(.016,.0045,6,14),hzM,[0,-.042,.005]);
  }
  aM(root,cy(.0068,.0072,.006,10,PI/2),lA[5],[.056,.908,-2.872]);

  const dL=mkC(256),dR=mkC(256),dU=mkC(256),uf=gp(root,[0,.798,-2.892],[dr(-6),0,0]);
  aB(uf,[.202,.168,.02],coM,[0,0,-.006]);aB(uf,[.194,.16,.006],bzM,[0,0,.003]);aM(uf,new T.PlaneGeometry(.092,.122),bm(0xffffff,{map:dU.tx,toneMapped:false}),[.038,.015,.0072]);
  for(let r=0;r<5;r++)aB(uf,[.009,.01,.007],coM,[-.012,.06-r*.0235,.009]),aB(uf,[.005,.002,.001],lbM,[-.012,.06-r*.0235,.013]);
  for(let r=0;r<4;r++)for(let k=0;k<3;k++)aB(uf,[.014,.014,.0075],coM,[-.072+k*.02,.044-r*.022,.009]),aB(uf,[.005,.005,.001],lbM,[-.072+k*.02,.044-r*.022,.0132]);
  aB(uf,[.056,.013,.004],lm(0x0b2c18,0x3cff88,.9),[-.052,.064,.008]);
  const uK=cy(.009,.01,.012,10,PI/2),bH=new B(.0115,.0075,.0065),bV=new B(.0075,.0115,.0065),lH=new B(.0075,.0014,.001),lV=new B(.0014,.0075,.001),kG=cy(.0055,.006,.008,8,PI/2);
  for(let k=0;k<4;k++)aM(uf,uK,knM,[-.066+k*.044,-.06,.01]);

  for(const[d,sx]of[[dL,-1],[dR,1]]){
    const m=gp(root,[sx*.234,.798,-2.882],[dr(-6),-sx*dr(8),0]);
    aB(m,[.168,.158,.014],bzM,[0,0,-.002]);aB(m,[.132,.126,.008],coM,[0,0,.003]);aM(m,new T.PlaneGeometry(.126,.12),bm(0xffffff,{map:d.tx,toneMapped:false}),[0,0,.008]);
    for(let i=0;i<5;i++)for(const s of[-1,1]){const t=(i-2)*.0225,ty=(i-2)*.0215;aM(m,bH,coM,[t,s*.0685,.009]);aM(m,lH,lbM,[t,s*.0685,.013]);aM(m,bV,coM,[s*.0735,ty,.009]);aM(m,lV,lbM,[s*.0735,ty,.013]);}
    for(const a of[-1,1])for(const b of[-1,1])aM(m,kG,knM,[a*.073,b*.068,.01]);
  }
  for(const[col,int,d,p]of[[0xffdfb8,.9,2.5,[.05,1.22,-2.15]],[0x9ec4f0,.34,2.2,[-.34,1.16,-2.36]],[0x3cff88,.1,1.3,[0,.92,-2.54]]]){const l=new T.PointLight(col,int,d,1.5);l.position.set(...p);root.add(l);}
  return((root.userData={d:[dL,dR,dU],lA,lastDraw:-1}),root);
}

export function updateCockpitAvionics(cg,ac,cb,m,pOrT=0,tM) {
  const u=cg?.userData;if(!u||!ac)return;
  const papi=pOrT&&typeof pOrT==='object'?pOrT:null,t=tM??(papi?0:pOrT)??0,aoa=ac.aoaDeg??6.5,gd=!!ac.gearDown,al=ac.stalling||ac.fuel<22||cb?.missileWarning;
  [aoa<5?1.9:.25,aoa>=5&&aoa<=9.8?1.9:.28,aoa>9.8?1.9:.25,al?1.8*(.7+.3*sin(t*12)):.65,cb?.lockedEnemy||cb?.missileWarning?1.9:.32,gd?1.85:.25].forEach((v,i)=>u.lA[i].emissiveIntensity=v);
  if(u.lastDraw>=0&&t-u.lastDraw<.05)return;u.lastDraw=t;

  const[lc,rc0,uc]=u.d.map((x)=>x.ctx),fl=round(ac.fuel??85),py=max(-68,min(68,(ac.pitchRad||0)*140)),hdg=String(round(((ac.headingDeg||0)%360+360)%360)).padStart(3,'0'),fC=fl<25?AM:G1;
  rc(lc,0,0,256,256,'#041214','#268856');lc.save();lc.beginPath();lc.arc(128,120,82,0,TAU);lc.clip();lc.translate(128,120);lc.rotate(-(ac.rollRad||0));
  rc(lc,-130,-140,260,140+py,'#1b82d6');rc(lc,-130,py,260,150,'#925220');ln(lc,-110,py,110,py,'#fff',3);
  for(const k of[-20,-10,10,20])ln(lc,-28,py-k*2.4,28,py-k*2.4,'#e6f4ff');lc.restore();
  ci(lc,128,120,82,0,G1,2.8);ln(lc,94,120,118,120,AM,3.5);ln(lc,138,120,162,120,AM,3.5);ci(lc,128,120,5,AM);
  tx(lc,`IAS ${round(ac.speedKts||0)}`,10,22);tx(lc,`ALT ${round(ac.altFt||0)}`,144,22);tx(lc,`${fl<25?'BINGO':'FUEL'} ${fl}%`,10,226,fC);rc(lc,10,234,max(8,fl*1.15),11,fC);
  tx(lc,ac.afterburner?'A/B MAX':`THR ${round((ac.throttle||.5)*100)}%`,144,226,ac.afterburner?'#ff9828':G1);tx(lc,gd?'3 GRN/HK':'FCS NORM',144,246,gd?AM:G1,14);

  rc(rc0,0,0,256,256,'#03120c','#268856');for(const r of[36,72,104])ci(rc0,128,134,r,0,'#1e6e48',1.4);
  ln(rc0,128,28,128,240,'#1a5c3d',1.4);ln(rc0,22,134,234,134,'#1a5c3d',1.4);
  const sw=t*1.9,hR=dr(ac.headingDeg||0),cs=cos(hR),sn=sin(hR),p=ac.pos||{x:0,z:0};
  const pr=(x,z)=>[128+((x-p.x)*cs-(z-p.z)*sn)*.022,134+((x-p.x)*sn+(z-p.z)*cs)*.022],ok=(x,y)=>hypot(x-128,y-134)<102;
  ln(rc0,128,134,128+cos(sw)*104,134+sin(sw)*104,G1,2.2);
  for(const i of ISL){const[a,b]=pr(i.x,i.z);ok(a,b)&&ci(rc0,a,b,max(8,i.rx*.018),'#26582e99','#5ce088',1.4);}
  const[cx,cy0]=pr(FC.x,FC.z);rc(rc0,cx-5,cy0-11,10,22,'#40ecff');
  for(const e of cb?.enemies||[])if(e.alive){const[a,b]=pr(e.pos.x,e.pos.z);ok(a,b)&&ci(rc0,a,b,5.5,cb.lockedEnemy===e?'#ffe038':'#ff3838');}
  if(gd||papi){const dv=papi?.glideErr??max(-1,min(1,((ac.altFt||220)-220)/180));rc(rc0,206,52,34,152,'#04120a',AM);ln(rc0,206,128,240,128,AM,2.4);ci(rc0,223,128-dv*56,10,abs(dv)<.28?G1:'#ff9824');}
  tx(rc0,`HDG ${hdg}`,10,22);tx(rc0,gd?'ILS CH09':'RDR 25NM',144,22);ci(rc0,128,134,4,'#fff');

  rc(uc,0,0,256,256,'#04160e',G1);
  [['TACAN 09X',38],['HDG '+hdg+'°',82],['AOA '+aoa.toFixed(1),126],['G '+(ac.gLoad||1).toFixed(1),170],[gd?'HOOK DN':'MSTR ARM',214,gd?AM:G1],[gd?'3 GRN':'CVN-09',244]].forEach(([s,y,c])=>tx(uc,s,14,y,c||G1,22));
  u.d.forEach((x)=>{x.tx.needsUpdate=true;});
}
