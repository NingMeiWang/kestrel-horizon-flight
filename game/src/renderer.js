import * as T from '../vendor/three.module.min.js';
import {CAMERA_MODES as CM,FRIENDLY_CARRIER as FC} from './config.js';
import {clamp as cl,degToRad as dr,quatRotateVec as qR} from './math3d.js';
import {computeCarrierPapi as cPapi} from './aerodynamics.js';
import {createNavalTextures} from './textures.js';
import * as O from './oceanShader.js';
import * as S from './skyAndVfxShaders.js';
import * as A from './aircraftBuilder.js';
import {buildCockpitGroup,updateCockpitAvionics as uCk} from './cockpitBuilder.js';
import * as F from './fleetBuilder.js';
import {buildRadarGarrisonMesh} from './terrainBuilder.js';

const {sin,cos,pow,min,max,hypot,PI}=Math,J=['yf29','vx14','fa19'],V=T.Vector3,C=T.CylinderGeometry,G=T.Group,_a=new V(),_b=new V(),_u=new V(0,1,0);
const pl=(n,f)=>Array.from({length:n},(_,i)=>f(i)),fr=(o)=>cl(o.age/o.maxAge,0,1),sP=(o,p)=>o.position.set(p[0],p[1],p[2]),sQ=(o,q)=>o.quaternion.set(q[0],q[1],q[2],q[3]);
const ms=(g,m,o=0)=>{const x=new T.Mesh(g,m);x.renderOrder=o;return x;},ba=(n,k)=>new T.BufferAttribute(new Float32Array(n*k),k===18?3:2);

export class FlightRenderer {
  constructor(cv) {
    const r=this.r=new T.WebGLRenderer({canvas:cv,antialias:true,preserveDrawingBuffer:true});
    r.setPixelRatio(1);r.toneMapping=T.ACESFilmicToneMapping;r.toneMappingExposure=1.02;r.outputColorSpace=T.SRGBColorSpace;
    const sc=this.s=new T.Scene(),tx=createNavalTextures(),H=(o)=>(o.visible=false,sc.add(o),o);
    this.c=new T.PerspectiveCamera(58,16/9,.35,22e3);
    for(const k in tx)tx[k]?.isTexture&&(tx[k].anisotropy=8);
    const dl=(c,i,p)=>{const l=new T.DirectionalLight(c,i);sP(l,p);return l;};
    sc.add(this.sL=dl(0xffcb8c,2.95,[840,190,-510]),dl(0xaac8f0,1.45,[-520,460,380]),new T.HemisphereLight(0x8bb4de,0x2c3e52,1.5));
    this.sD=new V(.84,.19,-.51).normalize();this.sC=new T.Color(1,.78,.52);

    const th=this.th=F.buildNavalTheater(tx);
    sc.add(th.sky,th.ocean,th.horizon,th.friendlyCarrier,th.enemyCarrier,...th.friendlyEscorts,...th.enemyEscorts);
    for(const[sh,lm,of]of[[th.friendlyCarrier,5,0],[th.enemyCarrier,3,1]])(sh.userData.parkedJetSlots||[]).slice(0,lm).forEach((s,i)=>{const j=A.buildParkedDeckJetMesh(tx,i+of);j.position.set(s.x,s.y,s.z);j.rotation.y=s.rotY;sh.add(j);});
    this.bakeSkyEnvironment();

    const sp=(c,z,o=.96,ord=6)=>{const s=new T.Sprite(new T.SpriteMaterial({map:tx.flareSprite,color:c,transparent:true,opacity:o,blending:2,depthWrite:false}));s.scale.set(z,z,1);s.renderOrder=ord;return s;};
    const rb=(n,o)=>{const g=new T.BufferGeometry(),mat=S.createSmokeRibbonMaterial({opacity:.92,noiseFreq:14,color:[.98,.96,.93],shadowColor:[.48,.52,.6],...o}),rM=H(ms(g,mat,4));g.setAttribute('position',ba(n,18));g.setAttribute('uv',ba(n,12));rM.frustumCulled=false;return{rM,g,mat};};
    const sm=(c,m,rg)=>new T.MeshStandardMaterial({color:c,metalness:m,roughness:rg}),bm=(c,o)=>new T.MeshBasicMaterial({color:c,transparent:true,opacity:o,blending:2,depthWrite:false});
    const tG=new C(.22,.22,1,5).rotateX(PI/2),mG=new C(.16,.16,3.2,8).rotateX(PI/2),mM=sm(0xf0f4f8,.42,.34);
    this.J=A.buildAllPlayerAircraft(tx);J.forEach((k)=>H(this.J[k].root));
    this.K=H(buildCockpitGroup(tx));this.G=pl(3,()=>H(buildRadarGarrisonMesh(tx)));this.R=pl(4,()=>H(F.buildGuidanceRingMesh()));
    this.B=pl(6,()=>H(A.buildEnemyFighterMesh(tx)));this.W=pl(2,()=>H(ms(new C(.095,.095,1,6),sm(0xd8e2ec,.86,.24))));
    this.ft=pl(48,()=>H(ms(tG,bm(0xffda68,.92))));this.ht=pl(80,()=>H(ms(tG,bm(0xff6828,.9))));
    this.ms=pl(14,(i)=>{const g=new G(),q=i>9,f=sp(q?0xff5224:0xffc862,q?11:9.2,.98);f.position.z=1.9;g.add(ms(mG,mM),f);return{m:H(g),...rb(q?40:64,{seed:i*2.1+.5,tint:q?[.98,.78,.64]:[.98,.96,.94]})};});
    this.fl=pl(24,(i)=>{const g=new G();g.add(sp(0xfff8d4,1.9,1,7),sp(0xff9d2e,4.2,.86));return{m:H(g),...rb(28,{seed:i*1.9+.4,noiseFreq:11,color:[1,.96,.86],shadowColor:[.74,.58,.36],tint:[1,.88,.66]})};});
    this.pf=pl(140,(i)=>H(S.createVolumetricPuffMesh(i*1.73+.31)));
    this.tr=[0,1].map((i)=>rb(64,{isContrail:true,seed:i*3.7+1.1,opacity:.44,noiseFreq:9.5}));
  }

  bakeSkyEnvironment() {
    try{const pm=new T.PMREMGenerator(this.r),es=new T.Scene(),sk=this.th.sky.clone();sk.position.set(0,0,0);sk.material=this.th.sky.material.clone();es.add(sk);this.eRT?.dispose();this.eRT=pm.fromScene(es,.04);this.s.environment=this.eRT.texture;sk.material.dispose();pm.dispose();}catch{}
  }

  resize(w,h) {this.r.setSize(w,h,false);this.c.aspect=w/max(1,h);this.c.updateProjectionMatrix();}

  rib(g,pts,bw,cp,md,tip) {
    if(tip&&pts?.length)pts=[...pts,tip];
    const pA=g.getAttribute('position'),uA=g.getAttribute('uv'),pa=pA.array,ua=uA.array,n=pts?min(pts.length-1,(pa.length/18)|0):0,st=n?pts.length-1-n:0;
    if(n<1)return(g.setDrawRange(0,0),false);
    let x0=0,y0=0,z0=0,pp=0,up=0;
    const P=(p,x,y,z,k)=>{pa[pp++]=p[0]+x*k;pa[pp++]=p[1]+y*k;pa[pp++]=p[2]+z*k;};
    for(let i=0;i<n;i++){
      const a=pts[st+i],b=pts[st+i+1],dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2],vx=cp[0]-b[0],vy=cp[1]-b[1],vz=cp[2]-b[2];
      const sx=dy*vz-dz*vy,sy=dz*vx-dx*vz,sz=dx*vy-dy*vx,l=hypot(sx,sy,sz)||1,x1=sx/l,y1=sy/l,z1=sz/l,g0=1-i/n,g1=1-(i+1)/n,w0=bw*(.45+g0*md),w1=bw*(.45+g1*md);
      if(!i){x0=x1;y0=y1;z0=z1;}
      P(a,x0,y0,z0,-w0);P(a,x0,y0,z0,w0);P(b,x1,y1,z1,w1);P(a,x0,y0,z0,-w0);P(b,x1,y1,z1,w1);P(b,x1,y1,z1,-w1);
      ua.set([g0,0,g0,1,g1,1,g0,0,g1,1,g1,0],up);up+=12;x0=x1;y0=y1;z0=z1;
    }
    return(pA.needsUpdate=uA.needsUpdate=true,g.setDrawRange(0,n*6),true);
  }

  render(ca,ac,m,cb,t,rp=ac.pos,rq=ac.quat,tac=null) {
    const {c,s,th,sC,sD,J:jt,K:ck,R:rg,G:ga,fl,B:bd,ms:ml,ft,ht,pf,tr,W:wr,sL}=this,ak=m.def.atmosphere??'sunset',fc=th.friendlyCarrier.userData;
    c.fov=ca.fovDeg;c.near=ca.mode===CM.COCKPIT?.2:.6;sP(c,ca.pos);c.up.set(...ca.up);c.lookAt(...ca.target);c.updateProjectionMatrix();c.updateMatrixWorld();
    if(this.atmo!==ak){
      this.atmo=ak;const {preset:pr,sunVec:sv}=F.applyAtmospherePreset(th,ak);
      sD.copy(sv);sC.setRGB(...pr.sunColor);sL.position.copy(sv).multiplyScalar(1200);sL.color.copy(sC);sL.intensity=ak==='battle'?3.15:2.95;
      s.fog=new T.FogExp2(new T.Color(...pr.fogColor).getHex(),pr.fogDensity*.54);this.bakeSkyEnvironment();
    }
    th.sky.position.set(ca.pos[0],0,ca.pos[2]);th.sky.material.uniforms.uTime.value=t;O.updateOceanMesh(th.ocean,ca.pos,t);
    const shE=m.def.mode!=='recovery';th.enemyCarrier.visible=shE;th.enemyEscorts.forEach((e)=>e.visible=shE);
    if(shE&&cb)for(const es of cb.enemyShips)th.shipMeshes.get(es.id)?.position.set(es.pos[0],0,es.pos[2]);
    th.allShips.forEach((sh,i)=>{const u=sh.userData;u?.wakeMesh&&O.updateShipWake(u.wakeMesh,t);u?.radarBar&&(u.radarBar.rotation.y=t*(i<3?1.4:-1.2)+i);});

    const papi=cPapi(FC,rp),ws=fc.arrestingWires||[];
    (fc.papiSprites||[]).forEach((x,i)=>x.material.color.setHex(papi.lamps[i]?.isWhite?0xfff8e4:0xff2824));
    ws.forEach((w)=>w.visible=true);wr.forEach((l)=>l.visible=false);
    if(ac.landed&&ac.wireNumber>=1&&ac.wireNumber<=4){
      const wi=ac.wireNumber-1,wx=-132+wi*14.5,wy=FC.elevation+.16,wz=2-wi*2.2,o=qR(rq,[0,-ac.spec.gearHeight+.24,ac.aircraftId==='fa19'?4.95:4.55]),hk=[rp[0]+o[0],max(wy,rp[1]+o[1]),rp[2]+o[2]];ws[wi]&&(ws[wi].visible=false);
      [-1,1].forEach((sd,k)=>{const w=wr[k];_a.set(wx-sd*2.97,wy,wz+sd*19.94);_b.set(...hk);const l=_a.distanceTo(_b);if(w.visible=l>.3){w.position.addVectors(_a,_b).multiplyScalar(.5);w.quaternion.setFromUnitVectors(_u,_b.sub(_a).normalize());w.scale.set(1,l,1);}});
    }

    J.forEach((k)=>jt[k].root.visible=false);ck.visible=false;
    if(ca.mode===CM.COCKPIT){
      const ens=[...(cb?.enemyFighters||[]),...(cb?.enemyShips||[]),...(cb?.radarGarrisons||[])].filter((e)=>e.alive).map((e)=>({alive:true,pos:{x:e.pos[0],z:e.pos[2]},id:e.id}));
      ck.visible=true;sP(ck,rp);sQ(ck,rq);
      uCk(ck,{pitchRad:dr(ac.pitchDeg),rollRad:dr(ac.rollDeg),speedKts:ac.iasKt,altFt:ac.altFt,aoaDeg:ac.alphaDeg,headingDeg:ac.hdgDeg,fuel:ac.fuel,throttle:ac.throttle,afterburner:ac.afterburnerActive,gearDown:ac.gearDown,stalling:ac.stallWarning,gLoad:ac.gLoad,pos:{x:rp[0],z:rp[2]}},{enemies:ens,lockedEnemy:ens.find((e)=>e.id===cb?.lockedTarget?.id)||null,missileWarning:!!tac?.samWarning},m,{glideErr:cl((papi.glideAngleDeg-3.2)/1.8,-1,1)},t);
    }else{
      const j=jt[ac.aircraftId]??jt.yf29,b=ac.fuel>0&&(!ac.onGround||ac.throttle>.2),eT=b?cl(ac.throttle,0,1.2):0;
      j.root.visible=true;sP(j.root,rp);sQ(j.root,rq);j.airbrakePivot.rotation.x=ac.brakePos*dr(54);
      j.flapsGroup.visible=ac.flapPos>.02;j.flapsGroup.rotation.x=-ac.flapPos*dr(26);j.gearGroup.visible=ac.gearPos>.03;j.gearGroup.scale.set(1,max(.05,ac.gearPos),1);j.gearGroup.position.y=1-ac.gearPos;
      S.updateAfterburnerPlume(j.burnerGroup,eT,b&&ac.afterburnerActive,t);
      const vu=j.vaporCone?.userData;vu?.wingUniforms?.uSunColor?.value.copy(sC);vu?.skirtUniforms?.uSunColor?.value.copy(sC);S.updateTransonicVapor(j.vaporCone,ac.vaporConeAlpha,ac.mach,ac.gLoad,t);j.missiles.forEach((x,i)=>x.visible=ac.missileAmmo>i);
    }

    rg.forEach((x,i)=>{const r=m.def.rings?.[m.activeRingIndex+i];if(x.visible=!!r){x.position.set(r.x,r.y,r.z);x.rotation.set(0,dr(-r.headingDeg),t*(i?.2:.55));x.scale.setScalar(r.radius*(i?.92:1+.04*sin(t*4)));}});
    ga.forEach((x,i)=>{const g=cb?.radarGarrisons?.[i];if(x.visible=!!g){x.position.set(g.pos[0],g.pos[1]-6,g.pos[2]);x.rotation.set(g.alive?0:.18,i*1.1,g.alive?0:.22);g.alive&&(x.userData.dish.rotation.y=t*1.9+i);x.userData.beacon.visible=g.alive&&sin(t*8+i*2)>-.25;}});
    const uR=(x,it,bw,md,isF,i)=>{if(!it)return(x.m.visible=x.rM.visible=false);x.m.visible=true;sP(x.m,it.pos);!isF&&it.quat&&sQ(x.m,it.quat);isF&&x.m.scale.setScalar((.75+cl(it.life/(it.maxLife||3.4),0,1)*.45)*(.9+.16*sin(t*36+i*2)));x.mat.uniforms.uTime.value=t;x.mat.uniforms.uSunColor.value.copy(sC);x.rM.visible=this.rib(x.g,it.trail,bw,ca.pos,md,it.pos);};
    ml.forEach((x,i)=>uR(x,i<10?cb?.missiles?.[i]:tac?.incomingSams?.[i-10],i<10?2.1:1.9,2.4,0,i));
    fl.forEach((x,i)=>uR(x,tac?.activeFlares?.[i],.56,1.4,1,i));

    let pI=0,fi=0,hi=0;
    const eP=(p,sc,rt,ht,op)=>pI<140&&S.updateVolumetricPuff(pf[pI++],{visible:true,position:p,scale:sc,rotation:rt,time:t,heat:ht,opacity:op,sunDir:sD,sunColor:sC,smokeColor:[.1,.1,.12]});
    if(cb){
      bd.forEach((x,i)=>{const f=cb.enemyFighters[i];if(x.visible=!!f?.alive){sP(x,f.pos);sQ(x,f.quat);x.userData.burnerGroup&&S.updateAfterburnerPlume(x.userData.burnerGroup,.94,true,t+i*.63);}});
      for(const b of cb.bullets){const p=b.hostile?ht:ft,k=b.hostile?hi++:fi++;if(k<p.length){const x=p[k],r=b.hostile?2.1:1.4;x.visible=true;sP(x,b.pos);x.lookAt(b.pos[0]+b.vel[0],b.pos[1]+b.vel[1],b.pos[2]+b.vel[2]);x.scale.set(r,r,b.hostile?38:26);}}
      for(const e of cb.explosions){const f=fr(e);eP(e.pos,e.maxRadius*(1+pow(f,.55)*3.2),e.age,cl(1.15-f,.15,1),cl(1-f,0,1));}
      for(const f0 of cb.flakClouds){const f=fr(f0);eP(f0.pos,f0.radius*(1.8+f*2.2),f0.age,cl(1-f*2.4,0,1),sin(min(1,f*8)*PI/2)*(1-f));}
      for(const s0 of cb.smokePuffs){const f=fr(s0);eP(s0.pos,s0.size*(1.6+f*3.8),s0.age,f<.34&&s0.fiery!==false?(1-f/.34)*.88:0,sin(min(1,f*4)*PI/2)*(1-f)*.85);}
    }
    for(;fi<48;fi++)ft[fi].visible=false;for(;hi<80;hi++)ht[hi].visible=false;for(;pI<140;pI++)pf[pI].visible=false;
    const shT=ca.mode!==CM.COCKPIT&&ac.trailsL.length>2,tw=ac.brakePos>.35||ac.gLoad>2.2?.56:.34;
    tr.forEach((x,sd)=>{x.mat.uniforms.uTime.value=t;x.mat.uniforms.uSunColor.value.copy(sC);x.rM.visible=shT&&this.rib(x.g,sd?ac.trailsR:ac.trailsL,tw,ca.pos,.75,null);});
    this.r.render(s,c);
  }
}
