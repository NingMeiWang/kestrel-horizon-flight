import * as CF from './config.js';
import {computeCarrierPapi as cPapi} from './physics.js';
import {getActiveNavTarget} from './tactics.js';

export class AvionicsHUD {
  constructor(cv){this.cv=cv;this.c=cv.getContext('2d');this.shot=typeof window!=='undefined'&&location.search.includes('shot=');}
  resize(w,h){this.cv.width=w;this.cv.height=h;}
  render(cam,ac,m,cb,inp,t,ret=false,tac=null){
  const c=this.c,W=this.cv.width,H=this.cv.height,ck=cam.mode===CF.CAMERA_MODES.COCKPIT,ob=cam.mode===CF.CAMERA_MODES.ORBIT,FC=CF.FRIENDLY_CARRIER,EC=CF.ENEMY_CARRIER;
  const {sin,cos,abs,min,max,round,floor,ceil,hypot,atan2,PI}=Math,TAU=PI*2,{clamp:cl,degToRad:dr,projectPoint:prj,v3Add:vA,v3Dot:vD,v3Len:vL,v3Scale:vS,v3Sub:vB,wrapAngleDeg:wD}=CF;
  const G='#38ffc4',CY='#56ecff',AM='#ffb82e',RD='#ff385c',W0='#eefffb',DK='#020a0ee6',BX='#030e12bd',CD={0:'N',90:'E',180:'S',270:'W'},LF='left',RT='right',TP='top',BT='bottom',CT='center';
  const p2=(n)=>String(n|0).padStart(2,'0'),p3=(n)=>String(n|0).padStart(3,'0'),dm=(d)=>d<950?`${round(d)}M`:`${(d*CF.METERS_TO_NM).toFixed(1)}NM`,ld=(a)=>c.setLineDash(a);
  c.clearRect(0,0,W,H);c.lineJoin=c.lineCap='round';
  const bp=()=>c.beginPath(),sf=(f,s,w)=>{f&&(c.fillStyle=f,c.fill());s&&(c.strokeStyle=s,w&&(c.lineWidth=w),c.stroke());};
  const L=(a,b,x,y,s,w)=>(bp(),c.moveTo(a,b),c.lineTo(x,y),sf(0,s||c.strokeStyle,w)),L2=(a,b,x,y,s,w=1.5)=>(L(a,b,x,y,'#020a0eb8',w+2),L(a,b,x,y,s,w));
  const A=(x,y,r,f,s,w,a=0,b=TAU)=>(bp(),c.arc(x,y,r,a,b),sf(f,s,w)),A2=(x,y,r,s,w,a=0,b=TAU)=>(A(x,y,r,0,DK,w+1.7,a,b),A(x,y,r,0,s,w,a,b));
  const P=(q,k,f,s,w)=>{bp();for(let i=0;i<q.length;i+=2)c[i?'lineTo':'moveTo'](q[i],q[i+1]);k&&c.closePath();sf(f,s,w);},P2=(q,k,s,w)=>(P(q,k,0,DK,w+1.8),P(q,k,0,s,w));
  const D=(x,y,s,f,st,w)=>P([x,y-s,x+s,y,x,y+s,x-s,y],1,f,st,w),B=(x,y,w,h,f,s,lw=1.2)=>(f&&(c.fillStyle=f,c.fillRect(x,y,w,h)),s&&(c.strokeStyle=s,c.lineWidth=lw,c.strokeRect(x,y,w,h)));
  const T=(s,x,y,col=G,sz=11,al=CT,bl='middle')=>{c.font=`bold ${sz}px Consolas,monospace`;c.textAlign=al;c.textBaseline=bl;c.strokeStyle=DK;c.lineWidth=max(2.2,sz*.21);c.strokeText(s,x,y);c.fillStyle=col;c.fillText(s,x,y);};
  const clp=(f1,f2)=>{c.save();f1();c.clip();f2();c.restore();},xf=(x,y,r,fn)=>{c.save();c.translate(x,y);c.rotate(r);fn();c.restore();};
  const chP=(x,y,w,h,ch)=>[x+ch,y,x+w-ch,y,x+w,y+ch,x+w,y+h-ch,x+w-ch,y+h,x+ch,y+h,x,y+h-ch,x,y+ch],pod=(x,y,w,h,ch=6,f=BX,s=G,lw=1.4)=>P(chP(x,y,w,h,ch),1,f,s,lw);
  const pnl=(x,y,w,h,ch=12)=>{const q=chP(x,y,w,h,ch);P(q,1,'#030e128f',G+'94',1.3);P(chP(x+2.5,y+2.5,w-5,h-5,ch-2),1,0,CY+'33',.85);clp(()=>P(q,1),()=>{c.strokeStyle=G+'12';c.lineWidth=.75;for(let g=16;g<w;g+=18)L(x+g,y,x+g,y+h);for(let g=16;g<h;g+=18)L(x,y+g,x+w,y+g);});for(const[sx,sy]of[[0,0],[1,0],[0,1],[1,1]]){const ex=x+sx*w,ey=y+sy*h,dx=sx?-1:1,dy=sy?-1:1;P([ex,ey+dy*(ch+10),ex,ey+dy*ch,ex+dx*ch,ey,ex+dx*(ch+10),ey],0,0,CY,2);}};
  const hex=(x,y,r,rot,s,lw)=>P2([0,1,2,3,4,5].flatMap((i)=>[x+cos(rot+i*PI/3)*r,y+sin(rot+i*PI/3)*r]),1,s,lw);
  const sArc=(cx,cy,r,a0,a1,n,fr,cf,lw=4.6)=>{const st=(a1-a0)/n,gp=st*.24,lt=cl(fr,0,1)*n;for(let i=0;i<n;i++){const s0=a0+i*st+gp*.5,s1=a0+(i+1)*st-gp*.5,b0=min(s0,s1),b1=max(s0,s1);A(cx,cy,r,0,'#020a0eae',lw+2,b0,b1);A(cx,cy,r,0,i+.5<=lt?cf(i/(n-1)):G+'28',lw,b0,b1);}};
  const grA=(g,st)=>{st.forEach(([k,v])=>g.addColorStop(k,v));return g;},box=(tx,ty,ox,oy,fn)=>{c.save();c.translate(tx,ty);c.scale(sc,sc);c.translate(ox,oy);fn();c.restore();};
  const {pos,vel,angVel:av,hdgDeg:hd,pitchDeg:pt,rollDeg:rl,iasKt:ia,altFt:af,aglFt:ag,gLoad:gl,fuel:fl,hull:hl,throttle:th,mach:mc,flaps:fp,gearDown:gd,afterburnerActive:ab}=ac;
  const nav=getActiveNavTarget(m,cb),brg=wD(atan2(nav.x-pos[0],-(nav.z-pos[2]))*180/PI),flr=tac?.flares??24;
  const lad=(cx,cy,hw,hh,ppd,lb)=>{clp(()=>(bp(),c.rect(cx-hw,cy-hh,hw*2,hh*2)),()=>xf(cx,cy,dr(-rl),()=>{for(let d=lb?-40:-20;d<=(lb?40:20);d+=5){const y=(pt-d)*ppd;if(abs(y)>hh+6)continue;const b=d?(d%10?(lb?28:16):(lb?54:30)):(lb?98:52),g=lb?22:14,tk=d>0?5.5:-5.5,lw=d?1.35:1.85,col=d?G:CY;ld(d<0?[5,4]:[]);L2(-b,y,-g,y,col,lw);L2(g,y,b,y,col,lw);d&&(L2(-b,y,-b,y+tk,col,lw),L2(b,y,b,y+tk,col,lw));ld([]);lb&&d&&!(d%10)&&(T(`${d}`,-b-7,y,G,10.5,RT),T(`${d}`,b+7,y,G,10.5,LF));}}));lb&&P2([cx-20,cy,cx-7,cy,cx,cy+5.5,cx+7,cy,cx+20,cy],0,AM,1.85);};
  const fpv=(x0,x1,y0,y1,eb)=>{if(ac.speedMps<6)return;const p=prj(vA(pos,vS(vel,12)),cam.viewProj,W,H);if(!p.inFront&&!eb)return;const x=p.inFront?cl(p.x,x0,x1):(x0+x1)/2,y=p.inFront?cl(p.y,y0,y1):(y0+y1)/2,r=eb?5.5:6.5;A2(x,y,r,CY,1.8);L2(x-r-10,y,x-r,y,CY,1.6);L2(x+r,y,x+r+10,y,CY,1.6);L2(x,y-r,x,y-r-6.5,CY,1.6);if(eb&&gd){const ex=x-21,ey=y+cl((ac.alphaDeg-7)*3,-18,18);P([ex+5,ey-10,ex,ey-10,ex,ey+10,ex+5,ey+10],0,0,AM,1.45);L(ex,ey,ex+5,ey,AM,1.45);}};
  const hdg=(cx,by,tw,ppd,bx)=>{L2(cx-tw/2,by,cx+tw/2,by,G,1.4);bx&&L(cx-tw/2,by-25,cx+tw/2,by-25,CY+'3d',1);clp(()=>(bp(),c.rect(cx-tw/2,by-36,tw,40)),()=>{for(let d=floor((hd-38)/5)*5;d<=ceil((hd+38)/5)*5;d+=5){const x=cx+(d-hd)*ppd;if(abs(x-cx)>tw*.49)continue;const w=wD(d),mj=!(w%10);L2(x,by-(mj?9:4.5),x,by,mj?CY:G,mj?1.45:1);(bx?(CD[w]||!(w%30)):mj)&&T((bx&&CD[w])||p2(round(w/10)),x,by-(bx?12:8),bx&&CD[w]?AM:G,bx?11:9.5,CT,BT);}const b0=cl(cx+(((brg-hd+540)%360)-180)*ppd,cx-tw/2+6,cx+tw/2-6);P([b0,by+1,b0-5,by-6.5,b0+5,by-6.5],1,AM,DK,1);});bx&&(P([cx,by+1,cx-4.5,by+6,cx+4.5,by+6],1,CY),pod(cx-34,by+7,68,22,6,BX,CY,1.45),T(`${p3(round(hd)%360)}°`,cx,by+18.5,W0,14.5));};
  const alrt=(isC)=>{const ay=this.shot?16:isC?44:46,al=[tac?.samWarning&&['SAM LAUNCH · FLARES [Z]',RD],ac.stallWarning&&['STALL · NOSE DOWN',RD],ac.pullUpWarning&&['TERRAIN · PULL UP',RD],(tac?.bingoAlert||ac.lowFuelWarning)&&['BINGO FUEL · RTB CVN-09',AM],ac.overGWarning&&['OVER-G LIMIT',AM]].filter(Boolean);al.length&&(this.shot||sin(t*12)>-.15)&&(pod(W/2-154,ay,308,25,7,'#22040cd6',al[0][1],1.6),T(`▲ ${al[0][0]}`,W/2,ay+13,al[0][1],12));m.bannerTimer>0&&m.bannerText&&(pod(W/2-176,ay+32,352,26,7,'#031214d1',CY,1.35),T(m.bannerText,W/2,ay+45.5,W0,11.5));};

  if(ck){
    const cx=W/2,cy=H*.47,gw=min(132,W*.104),gt=H*.255,gb=H*.665,gls=[cx-gw*.5,gt,cx+gw*.5,gt,cx+gw*.96,H*.36,cx+gw*.94,H*.59,cx+gw*.6,gb,cx-gw*.6,gb,cx-gw*.94,H*.59,cx-gw*.96,H*.36];
    clp(()=>P(gls,1),()=>{P(gls,1,'#145a5214',G+'38',1);hdg(cx,H*.315,gw*1.12,2.6,0);lad(cx,cy,66,74,H*.0115,0);fpv(cx-52,cx+52,cy-52,cy+54,1);sArc(cx,cy,gw*.44,PI-.52,PI+.52,8,ia/460,(f)=>ab&&f>.7?AM:CY,2.4);sArc(cx,cy,gw*.44,.52,-.52,8,(abs(gl)-.5)/8.5,(f)=>f>.7?RD:f>.4?AM:G,2.4);const ix=cx-gw*.46,ax=cx+gw*.46;pod(ix-42,cy-11,45,22,5,BX,ac.stallWarning?RD:CY,1.4);pod(ax-3,cy-11,45,22,5,BX,ac.pullUpWarning?RD:G,1.4);T(`${round(ia)}`,ix-5,cy+.5,W0,12.5,RT);T(`${round(af)}`,ax+5,cy+.5,W0,12.5,LF);T(`α${ac.alphaDeg.toFixed(1)}`,ix-3,cy+21,G,8.5,RT);T(`M${mc.toFixed(2)}`,ix-3,cy-21,ab?AM:CY,8.5,RT);T(`R${round(ag)}`,ax+3,cy+21,G,8.5,LF);T(`${gl.toFixed(1)}G`,ax+3,cy-21,abs(gl)>5?AM:CY,8.5,LF);if(gd){const gy=cy+cl((cPapi(FC,pos).glideAngleDeg-3.2)*8,-22,22);L(cx-38,gy,cx-26,gy,AM,1.6);L(cx+26,gy,cx+38,gy,AM,1.6);}T(gd?`LDG · FLP ${fp} · HOOK DN`:ab?`A/B · N1 ${round(th*100)}%`:`NAV · N1 ${round(th*100)}%`,cx,gb-22,ab?AM:G,9.5);});
    T(`${ac.spec.name} // HMDS COCKPIT`,18,14,CY,11,LF,TP);T(`GUN ${p3(ac.cannonAmmo)} · MSL ${ac.missileAmmo} · FLR ${flr}`,W-18,14,G,11,RT,TP);return void alrt(1);
  }

  if(!ob){
    const cx=W/2,cy=H*.44,arcR=min(138,W*.132,H*.255);lad(cx,cy,134,112,H*.011,1);
    if(!ac.onGround&&ac.speedMps>20){
      const lP=[],rP=[],pr=cl(av[0],-1.8,1.8),yr=cl(av[1],-1.8,1.8),r0=cl(av[2],-2.4,2.4);
      for(let i=0;i<=5;i++){const s=.12+i*.19,s2=s*s,fx=cx+(yr*36-r0*pr*16)*s2*1.45,fy=cy+16+pr*68*s2+s*18,hw=30/(1+s*2.45);lP.push(fx-hw,fy);rP.push(fx+hw,fy);i>0&&i<5&&L(fx-hw,fy,fx+hw,fy,CY+'38',1);}
      P(lP,0,0,G+'85',1.5);P(rP,0,0,G+'85',1.5);A(cx,cy+16,2.2,CY);
    }
    fpv(W*.27,W*.73,H*.21,H*.68,0);
    sArc(cx,cy,arcR,PI-.58,PI+.58,16,ia/480,(f)=>ab&&f>.72?AM:f>.48?G:CY,4.8);sArc(cx,cy,arcR,.58,-.58,16,(abs(gl)-.5)/8.5,(f)=>f>.72?RD:f>.42?AM:CY,4.8);
    A(cx,cy,arcR+6,0,G+'42',1,PI-.6,PI+.6);A(cx,cy,arcR+6,0,G+'42',1,-.6,.6);
    [1,0].forEach((isI)=>{
      const sx=cx+(isI?-1:1)*(arcR+24),y0=cy-92,val=isI?ia:af,st=isI?10:100,px=isI?1.85:.21,al=isI?RT:LF,sd=isI?-1:1,wn=isI?ac.stallWarning:ac.pullUpWarning,pw=isI?72:90;
      L2(sx,y0,sx,y0+184,G,1.35);
      clp(()=>(bp(),c.rect(isI?sx-82:sx-4,y0,isI?86:98,184)),()=>{for(let k=max(0,floor((val-st*6)/st)*st);k<=val+st*7;k+=st){const y=cy-(k-val)*px;if(abs(y-cy)<17)continue;const mj=!(k%(st*2));L2(sx,y,sx+sd*(mj?10:5.5),y,mj?CY:G,mj?1.4:1);mj&&T(`${k}`,sx+sd*14,y,G,10.5,al);}});
      T(isI?'IAS · KT':'ALT · FT',sx+sd*2,y0-8,CY,10,al,BT);pod(isI?sx-pw-5:sx+5,cy-14,pw,28,6,BX,wn?RD:isI?CY:G,1.55);
      P([sx+sd,cy,sx+sd*6,cy-4,sx+sd*6,cy+4],1,wn?RD:CY);T(isI?`${round(val)}`:`${round(val).toLocaleString('en-US')}`,isI?sx-13:sx+13,cy+.5,wn?'#ff7c94':W0,15,al);
      if(isI){const cfg=[gd&&'GEAR',fp>0&&`FLP${fp}`,ac.brakePos>.25&&'BRK'].filter(Boolean).join(' · ');pod(sx-82,y0+194,82,20,5,ab?'#3c2204c7':BX,ab?AM:CY,1.25);T(`M ${mc.toFixed(2)} · ${ab?'A/B':round(th*100)+'%'}`,sx-41,y0+204.5,ab?AM:CY,10);cfg&&T(cfg,sx-2,y0+225,AM,10,RT);}
      else{const hg=abs(gl)>5.5;pod(sx,y0+194,88,20,5,hg?'#360812c7':BX,hg?RD:G,1.25);T(`G ${gl.toFixed(1)} · R${round(ag)}`,sx+44,y0+204.5,hg?RD:abs(gl)>4?AM:G,10);T(`RALT ${round(ag)} FT`,sx+2,y0+225,ag<220&&!ac.onGround?AM:CY,10,LF);}
    });
    const lkId=cb?.lockedTarget?.id,lk=!!cb?.lockedTarget?.locked,lkP=cb?.lockedTarget?.lockProgress??0,lbs=[];
    const drawT=(e,nm,p3v,v3,k)=>{
      if(!e.alive)return;const act=e.id===lkId,p=prj(p3v,cam.viewProj,W,H);if(!p.inFront||p.x<64||p.x>W-64||p.y<54||p.y>H-172)return;
      const dl=vB(p3v,pos),d=vL(dl),hr=e.maxHp>0?cl(e.hp/e.maxHp,0,1):1,col=act&&lk?RD:act||k==='r'?AM:k==='s'?'#ff8b4a':G;D(p.x,p.y,act?11:8,0,col,act?2:1.35);
      if(act||hr<.99){const bw=k==='s'?48:34,by=p.y+(act?42:14);B(p.x-bw/2-1,by-1,bw+2,5.5,'#020a0ed1');B(p.x-bw/2,by,bw*hr,3.5,hr<.35?RD:hr<.68?AM:G);}
      if(act){
        const r0=22+(1-lkP)*14+(lk?sin(t*14)*1.5:0),rot=t*(lk?2.1:1),b=17;
        for(let i=0;i<6;i++)A2(p.x,p.y,r0,col,2.1,rot+i*PI/3+.12,rot+(i+1)*PI/3-.12);
        for(const[sx,sy]of[[-1,-1],[1,-1],[-1,1],[1,1]])P([p.x+sx*b,p.y+sy*(b-5),p.x+sx*b,p.y+sy*b,p.x+sx*(b-5),p.y+sy*b],0,0,col,1.7);
        if(k==='f'&&v3){const lp=prj(vA(p3v,vS(v3,cl(d/760,.1,2))),cam.viewProj,W,H);if(lp.inFront&&hypot(lp.x-p.x,lp.y-p.y)>10){ld([4,3]);L2(p.x,p.y,lp.x,lp.y,AM,1.25);ld([]);A2(lp.x,lp.y,5.5,AM,1.6);A(lp.x,lp.y,1.5,W0);}}
        const vc=round(vD(dl,vB(vel,v3||[0,0,0]))/max(1,d)*CF.MPS_TO_KNOTS);
        T(lk?`TGT LOCK · ${dm(d)}`:`${nm} · ${dm(d)}`,p.x,p.y-r0-6,col,10.5,CT,BT);T(`VC ${vc>=0?'+':''}${vc}KT`,p.x,p.y+r0+6,lk?W0:AM,9.5,CT,TP);lbs.push([p.x,p.y]);
      }
    };
    if(cb&&m.def.mode!=='recovery'){cb.enemyFighters.forEach((e)=>drawT(e,e.callsign,e.pos,e.vel,'f'));(cb.radarGarrisons||[]).forEach((e)=>drawT(e,e.name,[e.pos[0],e.pos[1]+8,e.pos[2]],0,'r'));cb.enemyShips.forEach((e)=>drawT(e,e.name,[e.pos[0],e.pos[1]+16,e.pos[2]],0,'s'));}
    if(nav&&(nav.kind==='ring'||nav.kind==='carrier')){const p=prj([nav.x,nav.y,nav.z],cam.viewProj,W,H);if(p.inFront&&p.x>64&&p.x<W-64&&p.y>54&&p.y<H-172){const col=nav.kind==='carrier'?AM:CY;hex(p.x,p.y,12,PI/6,col,1.75);A(p.x,p.y,2,col);!lbs.some((q)=>hypot(q[0]-p.x,q[1]-p.y)<80)&&T(`${nav.label} · ${dm(vL(vB([nav.x,nav.y,nav.z],pos)))}`,p.x,p.y+16,col,10.5,CT,TP);}}
    if(cb?.lastHitTimer>0&&cb.lastHitTargetPos){const hp=prj(cb.lastHitTargetPos,cam.viewProj,W,H),k=!!cb.lastHitWasKill;hp.inFront&&([-1,1].forEach((s)=>L2(hp.x-s*15,hp.y-15,hp.x+s*15,hp.y+15,k?RD:'#fff0a8',k?2.8:1.9)),k&&cb.lastHitText&&T(cb.lastHitText,hp.x,hp.y-24,AM,13,CT,BT));}
    if(ret&&inp.mouseYoke&&inp.mouseActive&&!ac.onGround){const mx=(inp.smoothMouseX*.5+.5)*W,my=(inp.smoothMouseY*.5+.5)*H;for(let i=0;i<4;i++)A(mx,my,14,0,CY,1.5,i*PI/2+.22,(i+1)*PI/2-.22);for(const s of[-1,1])L(mx+s*8,my,mx+s*20,my,G,1.3),L(mx,my+s*8,mx,my+s*20,G,1.3);}
    hdg(cx,max(54,H*.165),min(268,W*.23),4.2,1);
  }

  const lk=!!cb?.lockedTarget?.locked,sc=min(1,W/640,H/380);
  T(`${ac.spec.name} // ${ob?'DECK VIEW':'HMDS CHASE'}`,18,13,CY,11.5,LF,TP);T(m.def.name,18,29,W0,13.5,LF,TP);
  T(ac.stoppedOnRunway?`[BOSS] ${ac.spec.callsign} WIRE ${ac.wireNumber||3} TRAP`:tac?.samWarning?'[RWR] SAM LAUNCH · FLARES [Z]!':lk?`[OVERLORD] ${cb.lockedTarget.name} LOCKED · [RMB]`:'[OVERLORD] STRAIT HOT · WEAPONS FREE',18,48,tac?.samWarning||lk?RD:G,10.5,LF,TP);
  T(`GUN ${p3(ac.cannonAmmo)} | MSL ${ac.missileAmmo} [${lk?'LOCK':'RDY'}] | FLR ${flr}`,W-18,13,lk?RD:G,12,RT,TP);
  T(`SCORE ${String(round(m.score)).padStart(5,'0')}`,W-18,30,AM,14.5,RT,TP);T(`AIR ${m.killsAir} · SAM ${m.killsRadar} · SHIP ${m.killsShip} · T+${p2(m.elapsedSec/60)}:${p2(m.elapsedSec%60)}`,W-18,49,'#b8fff0',10.5,RT,TP);

  box(18,H-18,0,-156,()=>{
    const rcx=78,rcy=83,rr=62,ppm=rr/4200,rp=(x,z)=>[(x-pos[0])*ppm,(z-pos[2])*ppm];pnl(0,0,156,156,12);
    clp(()=>A(rcx,rcy,rr),()=>{A(rcx,rcy,rr,'#021014e0');xf(rcx,rcy,dr(-hd),()=>{for(const i of CF.ARCHIPELAGO_ISLANDS)xf(...rp(i.x,i.z),-i.rot,()=>{const rx0=max(5,i.rx*ppm),rz0=max(3.5,i.rz*ppm);for(const[k,f,s,w]of[[1,'#14605257',G+'ad',1],[.66,0,CY+'94',.9],[.34,0,'#b4ffebbf',.85]]){bp();c.ellipse(0,0,rx0*k,rz0*k,0,0,TAU);sf(f,s,w);}});const sh=(x,z,h,col,bg)=>xf(...rp(x,z),dr(h),()=>B(bg?-3:-1.8,bg?-6.5:-3.4,bg?6:3.6,bg?13:6.8,col,DK,.7));sh(FC.x,FC.z,FC.headingDeg,CY,1);CF.FRIENDLY_ESCORTS.forEach((e)=>sh(e.x,e.z,e.headingDeg,CY+'bf',0));if(cb){for(const g of cb.radarGarrisons||[])g.alive&&D(...rp(g.pos[0],g.pos[2]),4.2,AM,DK,.8);for(const s of cb.enemyShips)s.alive&&sh(s.pos[0],s.pos[2],s.id===EC.id?EC.headingDeg:265,s.id===EC.id?RD:AM,s.id===EC.id);for(const f of cb.enemyFighters)if(f.alive){const[fx,fz]=rp(f.pos[0],f.pos[2]);xf(fx,fz,f.vel?atan2(f.vel[0],-f.vel[2]):0,()=>P([0,-4.5,3.6,3.5,0,1.4,-3.6,3.5],1,RD));}}for(const s of tac?.incomingSams||[]){const[px,pz]=rp(s.pos[0],s.pos[2]),ang=atan2(pz,px),pl=sin(t*20)>-.2;L(0,0,px,pz,pl?RD:AM,1.7);D(px,pz,3.8,'#fff29c',RD,1);A(0,0,rr-2,0,pl?RD:RD+'73',4.2,ang-.34,ang+.34);}});const sw=(t*2.15)%TAU;bp();c.moveTo(rcx,rcy);c.arc(rcx,rcy,rr,sw-.68,sw);c.closePath();sf(G+'2e');L(rcx,rcy,rcx+cos(sw)*rr,rcy+sin(sw)*rr,CY+'e0',1.4);});
    for(const k of[1/3,2/3])A(rcx,rcy,rr*k,0,G+'42',.85);L(rcx-rr,rcy,rcx+rr,rcy,G+'38',.85);L(rcx,rcy-rr,rcx,rcy+rr,G+'38',.85);A(rcx,rcy,rr,0,tac?.samWarning?RD:G,1.45);P([rcx,rcy-6,rcx+4.5,rcy+4.5,rcx,rcy+1.8,rcx-4.5,rcy+4.5],1,W0,DK,.9);
    for(const[d,lb]of[[0,'N'],[90,'E'],[180,'S'],[270,'W']]){const a=dr(d-hd-90);T(lb,rcx+cos(a)*(rr-6.5),rcy+sin(a)*(rr-6.5),lb==='N'?AM:'#9efae0',8.5);}T(tac?.samWarning?'RWR · SAM!':'PHASED RDR',12,6,tac?.samWarning?RD:CY,8.5,LF,TP);T('CVN-09',144,6,CY,8.5,RT,TP);
  });
  box(W-18,H-18,-276,-146,()=>{
    const ax=53,ay=75,gr=40,py=cl(pt*1.6,-34,34);pnl(0,0,276,146,12);L(104,14,104,134,G+'38',1);L(184,14,184,134,G+'38',1);
    clp(()=>A(ax,ay,gr),()=>xf(ax,ay,dr(-rl),()=>{B(-54,-54,108,54+py,grA(c.createLinearGradient(0,-gr,0,py),[[0,'#083258'],[.65,'#126496'],[1,'#2896c8']]));B(-54,py,108,56,grA(c.createLinearGradient(0,py,0,gr+16),[[0,'#683814'],[1,'#2d1406']]));c.strokeStyle=CY+'57';c.lineWidth=.85;for(let i=-2;i<=2;i++){bp();c.ellipse(0,0,max(2,abs((i-((hd%30)/30-.5))*17)),gr,0,0,TAU);c.stroke();}for(const lt of[-22,-11,11,22]){const ly=py-lt*1.45;bp();c.moveTo(-gr,ly);c.quadraticCurveTo(0,ly+lt*.22,gr,ly);c.stroke();}L(-46,py,46,py,W0,2);for(const d of[-20,-10,10,20])L(d%20?-11:-18,py-d*1.6,d%20?11:18,py-d*1.6,'#d8fbff',1.25);A(0,0,gr,grA(c.createRadialGradient(-10,-12,4,0,0,gr),[[0,'#ffffff28'],[.72,'#00000000'],[1,'#020a1094']]));}));
    for(let i=0;i<24;i++){const a=dr(i*15-hd-90),mj=!(i%6);L(ax+cos(a)*(gr+1),ay+sin(a)*(gr+1),ax+cos(a)*(gr+(mj?4.8:2.8)),ay+sin(a)*(gr+(mj?4.8:2.8)),i?CY+'a6':AM,mj?1.5:.9);}
    A(ax,ay,gr,0,CY,1.65);for(const b of[-60,-30,0,30,60]){const q=dr(b-90);L(ax+cos(q)*(gr-5),ay+sin(q)*(gr-5),ax+cos(q)*gr,ay+sin(q)*gr,b?G:AM,b?1.1:1.8);}
    xf(ax,ay,dr(-rl),()=>P([0,-gr+1,-3.5,-gr+6.5,3.5,-gr+6.5],1,AM));P2([ax-23,ay,ax-7,ay,ax,ay+5.5,ax+7,ay,ax+23,ay],0,AM,2.2);A(ax,ay,2,W0);T('GYRO-ADI',ax,7,CY,8.5,CT,TP);T(`R${round(rl)}° P${round(pt)}°`,ax,134,'#d8fff4',8.5,CT,BT);
    const dial=(gx,gy,fr,col,tl,vt,st,mk=-1)=>{const a0=PI*.78,a1=a0+PI*1.44;sArc(gx,gy,24,a0,a1,14,fr,()=>col,4.4);A(gx,gy,18.5,0,CY+'38',1.2,a0,a1);A(gx,gy,18.5,0,col,1.4,a0,a0+(a1-a0)*cl(fr,0,1));if(mk>=0){const ma=a0+(a1-a0)*cl(mk,0,1);L(gx+cos(ma)*16,gy+sin(ma)*16,gx+cos(ma)*28,gy+sin(ma)*28,RD,2.2);}T(tl,gx,gy-8.5,'#9af5df',7.8);T(vt,gx,gy+2.5,W0,11);T(st,gx,gy+24.5,col,7.8);};
    const bng=tac?.bingoFuelPct??20,px0=191,{lamps}=cPapi(FC,pos),sb=tac?.subsystems||{turbine:100,fuelTank:100,hydraulics:100,radar:100};
    dial(144,42,th/1.2,ab?AM:CY,ab?'A/B':'THR',`${round(th*100)}%`,`${round(ac.egtC||680)}°C`);dial(144,105,fl/100,fl<=bng?RD:fl<35?AM:G,'FUEL',`${round(fl)}%`,fl<=bng?`BNG ${(tac?.rtbDistNm??0).toFixed(1)}NM`:`BNG ${bng}%`,bng/100);
    T('BALL',px0,8,CY,8,LF,TP);L(px0+27,12.5,px0+73,12.5,G+'66',1.2);lamps.forEach((l,i)=>A(px0+34+i*11,12.5,3.4,l.isWhite?W0:RD,DK,.8));
    const jx=px0+38,jy=46;P([0,-19,3.5,-8,17,3,17,7,5.5,7,10,16,4.5,16,2.5,12,-2.5,12,-4.5,16,-10,16,-5.5,7,-17,7,-17,3,-3.5,-8].map((v,i)=>v+(i%2?jy:jx)),1,CY+'1f',hl<45?RD:hl<75?AM:CY,1.35);
    for(let i=0;i<8;i++){const sd=i%2?1:-1,st=(i/2)|0,tx=jx+sd*(8+st*4.5),ty=jy+1+st*2,on=i<ac.missileAmmo;L(tx,ty-3.5,tx,ty+3.5,on?(lk?RD:AM):G+'2e',on?2.1:1);}
    [['ENG',sb.turbine],['TNK',sb.fuelTank],['HYD',sb.hydraulics],['FCS',sb.radar]].forEach(([lb,v],i)=>{const x0=px0+(i%2)*39,y0=73+((i/2)|0)*20,flt=v<75,crt=v<55,col=crt?RD:flt?AM:G;pod(x0,y0,35,16,3.5,crt?'#440812d1':flt?'#3e2404c7':'#06221ab8',flt&&sin(t*10)>0?W0:col,1.15);T(lb,x0+17.5,y0+8.5,col,8.5);});
    T(`MSL ${ac.missileAmmo}/8`,px0,124,CY,9,LF,BT);T(`FLR ${flr}`,px0,137,flr<6?AM:G,9,LF,BT);
  });alrt(0);
  }
}

export class FlightAudio {
  constructor(){this.ctx=this.buf=null;this.muted=this.started=this.wasAB=false;this.lastBeep=0;}
  unlock(){const AC=!this.started&&!this.muted&&(window.AudioContext||window.webkitAudioContext);if(!AC)return;try{const c=(this.ctx=new AC()),m=(this.master=c.createGain()),sr=c.sampleRate;m.gain.value=.28;m.connect(c.destination);const buf=(this.buf=c.createBuffer(1,sr,sr)),d=buf.getChannelData(0);for(let i=0,b=0;i<sr;i++){const w=Math.random()*2-1;d[i]=CF.clamp((b=.975*b+w*.15)+w*.22,-1,1);}this.ps=[['l',120,.9,.12,.1],['s',60,0,.12,.1],['t',740,0,.14,.14],['b',460,.72,.1,.09],['b',950,1.1,.08,.08]].flatMap(([k,f,q,t1,t2])=>{const[s,p,g]=mkN(c,buf,m,k,q,1);g.gain.value=0;p.frequency.value=f;s.start();return[[p.frequency,t1],[g.gain,t2]];});this.started=true;}catch{}}
  setMuted(m){this.muted=m;this.master?.gain.setTargetAtTime(m?0:.28,this.ctx.currentTime,.05);}
  fx(items){if(!this.started||this.muted)return;const c=this.ctx,now=c.currentTime;for(const[k,f0,f1,d,v,dl=0,q=0]of items){const t=now+dl,[s,p,g]=mkN(c,this.buf,this.master,k,k in FT?q:0,0),gn=g.gain;gn.setValueAtTime(5e-4,t);gn.linearRampToValueAtTime(v,t+Math.min(.012,d*.35));gn.exponentialRampToValueAtTime(8e-4,t+d);p.frequency.setValueAtTime(f0,t);f1&&p.frequency.exponentialRampToValueAtTime(Math.max(15,f1),t+d);s.start(t);s.stop(t+d+.03);}}
  update(ac){if(!this.started||this.muted)return;const c=this.ctx,now=c.currentTime,cl=CF.clamp;c.state[0]=='s'&&c.resume().catch(()=>{});const th=ac.fuel>0?cl(ac.throttle/1.2,0,1):0,sp=cl(ac.iasKt/340,0,1.25),gb=cl((Math.abs(ac.gLoad)-2.6)/5.2,0,1),ab=+(ac.afterburnerActive&&!ac.crashed);ab&&!this.wasAB&&this.fx(FX.ab);this.wasAB=!!ab;if(ac.crashed)return this.ps.forEach(([p],i)=>i%2&&p.setTargetAtTime(0,now,.12));const ps={vx14:1.12,fa19:.82,a12:.82}[ac.aircraftId]||1,vs=[95+th*115+ab*35,.1+th*.2+ab*.18,(52+th*40)*ps,.03+th*.06+ab*.05,(580+th*920)*ps,.016+th*.022,280+th*1050+ab*260,.04+th*.14+ab*.14,600+sp*950+ac.brakePos*620+gb*400,ac.onGround?sp*.04:cl(sp*.09+gb*.14+ac.brakePos*sp*.22,0,.34)];this.ps.forEach(([p,tc],i)=>p.setTargetAtTime(vs[i],now,tc));ac.stallWarning&&now-this.lastBeep>.36&&(this.lastBeep=now,this.fx([['t',860,0,.09,.14]]));}
  playCrash(){this.playExplosion(1);}
  playCannonShot(h){this.fx([['t',h?88:118,h?42:58,.045,h?.24:.18],['w',h?1120:1350,380,.028,.08],['b',h?720:1120,620,.04,h?.22:.16,0,.9]]);}
  playHitConfirm(k,m){this.fx([['t',m?2150:2450,1180,.055,k?.3:.22],['s',3300,0,.028,k?.2:.14],...(k?[['s',115,38,.28,.36],['t',1760,0,.09,.2,.03],['t',2349,0,.16,.22,.1]]:[])]);}
  playExplosion(b){const d=b?1.15:.55;this.fx([['s',b?74:96,b?24:38,d*.8,b?.44:.26],['l',b?420:620,95,d,b?.46:.28,0,.8],['b',1450,950,.24,b?.22:.14,0,.8]]);}
  playTouchdown(w=3){const f=225+CF.clamp(w,1,4)*14;this.fx([['b',880,340,.16,.28,0,3.2],['s',125,42,.24,.36],['t',f,0,.42,.18,.04],['s',f*2.13,0,.32,.12,.04]]);}
}

export class FlightInput {
  constructor(cv,cb){const s=this,ks=(s.keys=new Set()),pd=(e)=>e.preventDefault(),go=(k,v)=>cb['on'+k]?.(v),ui=()=>go('UserInteract'),on=(t,e,f,o)=>t.addEventListener(e,f,o),W=window,cl=CF.clamp;s.callbacks=cb;s.mouseYoke=true;s.mouseActive=false;s.l=s.m=s.f=s.x=s.y=s.w=s.smoothMouseX=s.smoothMouseY=0;on(W,'keydown',(e)=>{const c=e.code;if(e.ctrlKey||e.metaKey||(/w|Sp|Ta/.test(c)&&pd(e),ks.has(c)))return;ks.add(c);ui();const k=c[0]=='K'?c[3]:'';AK[k]?go(AK[k]):k=='M'?go('ToggleMouseAim',s.mouseYoke=!s.mouseYoke):k=='Z'||c=='Tab'?(s.f=1):c[0]=='D'&&MS[c[5]-1]&&go('SelectMission',MS[c[5]-1]);});on(W,'keyup',(e)=>ks.delete(e.code));on(W,'blur',()=>(ks.clear(),s.l=0));on(W,'mouseup',(e)=>e.button||(s.l=0));on(cv,'contextmenu',pd);on(cv,'mousemove',(e)=>(s.x=cl(e.offsetX*2/cv.clientWidth-1,-1,1),s.y=cl(e.offsetY*2/cv.clientHeight-1,-1,1),s.mouseActive=true));on(cv,'mousedown',(e)=>{const b=e.button;ui();b?b<3&&(pd(e),s[b<2?'f':'m']=1):(s.l=1);});on(cv,'wheel',(e)=>(pd(e),ui(),s.w=cl(s.w+(e.deltaY<0?.08:-.08),-.4,.4)),{passive:false});}
  updateSmoothing(dt){const s=this,a=CF.clamp(dt*18,0,1);s.smoothMouseX+=(s.x-s.smoothMouseX)*a;s.smoothMouseY+=(s.y-s.smoothMouseY)*a;}
  sampleControls(ma){const s=this,h=(r)=>r.test([...s.keys]);let pitch=h(/yS|wD/)-h(/yW|wU/),roll=h(/yD|wR/)-h(/yA|wL/),yaw=h(/yE/)-h(/yQ/),ms=!!(pitch||roll);if(s.mouseYoke&&s.mouseActive&&ma&&!ms)({pitch,roll}=ma),yaw||=ma.yaw;const o={pitch,roll,yaw,manualStick:ms,throttleStep:s.w,throttleDelta:(h(/hi|Eq/)-h(/yX|Mi/))*.65,wheelBrakes:h(/y[BX]/),fireCannon:!!(s.l||h(/Sp/)),fireMissile:!!s.m,deployFlares:!!s.f};return(s.w=s.m=s.f=0),o;}
}

const OT={s:'sine',t:'triangle',w:'sawtooth',q:'square'},FT={l:'lowpass',b:'bandpass',h:'highpass'};
const FX={ab:[['s',64,34,.44,.32],['l',380,160,.55,.28,0,.8]],msl:[['t',1950,420,.04,.24],['s',92,44,.11,.28],['b',2600,760,1.15,.38,.025,1.8],['l',340,110,1,.24,.025,.8]],lock:[['s',1520,0,.065,.16],['s',1920,0,.095,.18,.085]],cat:[['b',2600,880,1.7,.34,0,1.2],['t',65,165,1.65,.26],['s',110,72,.14,.32]],flare:[['t',460,130,.055,.28],['t',410,115,.055,.24,.055],['h',2600,1800,.34,.24,.01,1]],sam:[['q',2280,1720,.075,.13],['q',2280,1720,.075,.13,.105]],ring:[['t',587,0,.14,.22],['t',880,0,.22,.2,.075]],clk:[['s',540,0,.045,.12]]};
function mkN(c,buf,m,k,q,lp){const nz=k in FT,g=c.createGain(),s=nz?Object.assign(c.createBufferSource(),{buffer:buf,loop:!!lp}):Object.assign(c.createOscillator(),{type:OT[k]}),p=nz?Object.assign(c.createBiquadFilter(),{type:FT[k]}):s;if(nz){p.Q.value=q;s.connect(p);}p.connect(g).connect(m);return[s,p,g];}
for(const[m,k]of Object.entries({AfterburnerIgnite:'ab',MissileLaunch:'msl',LockTone:'lock',CatapultLaunch:'cat',FlarePop:'flare',SamWarning:'sam',RingChime:'ring',SwitchClick:'clk'}))FlightAudio.prototype['play'+m]=function(){this.fx(FX[k]);};
const MS='carrier-scramble strait-sead fleet-strike bingo-trap full-campaign'.split(' '),AK={C:'ToggleCamera',G:'ToggleGear',F:'CycleFlaps',B:'ToggleBrake',V:'CycleAircraft',R:'Restart',U:'ToggleMute'};
