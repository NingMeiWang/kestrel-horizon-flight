import * as CF from './config.js';
import * as M from './math3d.js';
import {computeCarrierPapi as cPapi} from './aerodynamics.js';
import {getActiveNavTarget} from './missions.js';

const {sin,cos,abs,min,max,round,floor,ceil,hypot,atan2,PI}=Math,TAU=PI*2,G='#4eff8c',AM='#ffbe2e',RD='#ff4852',CR='#ff6448',CY='#52f6ff',W0='#f2fff7',MB='#030e09ad',MD='#4eff8cc2',BX='#030e0890',CD={0:'N',90:'E',180:'S',270:'W'};
const LF='left',RT='right',TP='top',BT='bottom',CT='center',{clamp:cl,degToRad:dr,projectPoint:prj,v3Add:vA,v3Len:vL,v3Scale:vS,v3Sub:vB,wrapAngleDeg:wD}=M;
const p2=(n)=>String(n|0).padStart(2,'0'),p3=(n)=>String(n|0).padStart(3,'0'),dm=(d)=>d<950?`${round(d)}M`:`${(d*CF.METERS_TO_NM).toFixed(1)}NM`;

export class AvionicsHUD {
  constructor(cv){this.cv=cv;this.c=cv.getContext('2d');this.shot=typeof window!=='undefined'&&location.search.includes('shot=');}
  resize(w,h){this.cv.width=w;this.cv.height=h;}

  render(cam,ac,m,cb,inp,t,ret=false,tac=null) {
    const c=this.c,W=this.cv.width,H=this.cv.height,ck=cam.mode===CF.CAMERA_MODES.COCKPIT,ob=cam.mode===CF.CAMERA_MODES.ORBIT,FC=CF.FRIENDLY_CARRIER,EC=CF.ENEMY_CARRIER;
    c.clearRect(0,0,W,H);c.lineJoin='round';
    const bp=()=>c.beginPath(),sf=(f,s,w)=>{f&&(c.fillStyle=f,c.fill());s&&(c.strokeStyle=s,w&&(c.lineWidth=w),c.stroke());};
    const L=(a,b,x,y,s,w)=>(bp(),c.moveTo(a,b),c.lineTo(x,y),sf(0,s||c.strokeStyle,w));
    const A=(x,y,r,f,s,w,a=0,b=TAU)=>(bp(),c.arc(x,y,r,a,b),sf(f,s,w));
    const P=(q,k,f,s,w)=>{bp();for(let i=0;i<q.length;i+=2)c[i?'lineTo':'moveTo'](q[i],q[i+1]);k&&c.closePath();sf(f,s,w);};
    const D=(x,y,s,f,st,w)=>P([x,y-s,x+s,y,x,y+s,x-s,y],1,f,st,w);
    const B=(x,y,w,h,f,s,lw=1.25)=>(f&&(c.fillStyle=f,c.fillRect(x,y,w,h)),s&&(c.strokeStyle=s,c.lineWidth=lw,c.strokeRect(x,y,w,h)));
    const T=(s,x,y,col=G,sz=11,al=CT,bl='middle')=>{c.font=`bold ${sz}px Consolas,monospace`;c.textAlign=al;c.textBaseline=bl;c.strokeStyle='#020c06eb';c.lineWidth=2.2;c.strokeText(s,x,y);c.fillStyle=col;c.fillText(s,x,y);};
    const clp=(f1,f2)=>{c.save();f1();c.clip();f2();c.restore();},xf=(x,y,r,fn)=>{c.save();c.translate(x,y);c.rotate(r);fn();c.restore();};
    const {pos,vel,hdgDeg:hd,pitchDeg:pt,rollDeg:rl,iasKt:ia,altFt:af,aglFt:ag,gLoad:gl,fuel:fl,hull:hl,throttle:th,mach:mc,flaps:fp,gearDown:gd}=ac;
    const nav=getActiveNavTarget(m,cb),brg=wD(atan2(nav.x-pos[0],-(nav.z-pos[2]))*180/PI),flr=tac?.flares??24;

    const lad=(cx,cy,hw,hh,ppd,lb)=>{
      clp(()=>(bp(),c.rect(cx-hw,cy-hh,hw*2,hh*2)),()=>xf(cx,cy,dr(-rl),()=>{
        for(let d=lb?-40:-20;d<=(lb?40:20);d+=5){
          const y=(pt-d)*ppd;if(abs(y)>hh+6)continue;
          const b=d?(d%10?(lb?30:18):(lb?54:30)):(lb?104:54),g=lb?22:14,tk=d>0?5:-5,lw=d?1.35:1.7;
          c.setLineDash(d<0?[5,4]:[]);L(-b,y,-g,y,G,lw);L(g,y,b,y,G,lw);d&&(L(-b,y,-b,y+tk,G,lw),L(b,y,b,y+tk,G,lw));c.setLineDash([]);
          lb&&d&&!(d%10)&&(T(`${d}`,-b-6,y,G,11,RT),T(`${d}`,b+6,y,G,11,LF));
        }
      }));
      lb&&P([cx-18,cy,cx-6,cy,cx,cy+5,cx+6,cy,cx+18,cy],0,0,G,1.75);
    };
    const fpv=(x0,x1,y0,y1,eb)=>{
      if(ac.speedMps<6)return;const p=prj(vA(pos,vS(vel,12)),cam.viewProj,W,H);if(!p.inFront&&!eb)return;
      const x=p.inFront?cl(p.x,x0,x1):(x0+x1)/2,y=p.inFront?cl(p.y,y0,y1):(y0+y1)/2,r=eb?5.5:6.5;
      A(x,y,r,0,G,1.7);L(x-r-9,y,x-r,y,G);L(x+r,y,x+r+9,y,G);L(x,y-r,x,y-r-6,G);
      if(eb&&gd){const ex=x-21,ey=y+cl((ac.alphaDeg-7)*3,-18,18);P([ex+5,ey-10,ex,ey-10,ex,ey+10,ex+5,ey+10],0,0,G,1.35);L(ex,ey,ex+5,ey,G);}
    };
    const hdg=(cx,by,tw,ppd,bx)=>{
      L(cx-tw/2,by,cx+tw/2,by,G,1.35);
      clp(()=>(bp(),c.rect(cx-tw/2,by-34,tw,38)),()=>{
        for(let d=floor((hd-38)/5)*5;d<=ceil((hd+38)/5)*5;d+=5){
          const x=cx+(d-hd)*ppd;if(abs(x-cx)>tw*.49)continue;
          const w=wD(d),mj=!(w%10);L(x,by-(mj?9:5),x,by,G,mj?1.5:1);
          (bx?(CD[w]||!(w%30)):mj)&&T((bx&&CD[w])||p2(round(w/10)),x,by-(bx?12:8),bx&&CD[w]?AM:G,bx?11.5:10,CT,BT);
        }
        const b0=cl(cx+(((brg-hd+540)%360)-180)*ppd,cx-tw/2+6,cx+tw/2-6);P([b0,by,b0-4,by-6,b0+4,by-6],1,bx?AM:G);
      });
      bx&&(B(cx-31,by+6,62,22,BX,G,1.5),T(`${p3(round(hd)%360)}°`,cx,by+17.5,W0,15.5));
    };
    const alrt=(isC)=>{
      const ay=this.shot?16:isC?46:48,al=[tac?.samWarning&&['SAM LAUNCH · FLARES [Z]',RD],ac.stallWarning&&['STALL · NOSE DOWN',CR],ac.pullUpWarning&&['TERRAIN · PULL UP',CR],(tac?.bingoAlert||ac.lowFuelWarning)&&['BINGO FUEL · RTB CVN-09',AM],ac.overGWarning&&['OVER-G LIMIT',CR]].filter(Boolean);
      al.length&&(this.shot||sin(t*12)>-.15)&&(B(W/2-148,ay,296,25,'#240608d6',al[0][1],1.5),T(`⚠ ${al[0][0]}`,W/2,ay+13,al[0][1],12.5));
      m.bannerTimer>0&&m.bannerText&&(B(W/2-170,ay+32,340,26,'#040e09d2',G,1.35),T(m.bannerText,W/2,ay+45.5,W0,12));
    };

    if(ck){
      const cx=W/2,cy=H*.47,gw=min(132,W*.104),gt=H*.255,gb=H*.665;
      clp(()=>P([cx-gw*.5,gt,cx+gw*.5,gt,cx+gw*.96,H*.36,cx+gw*.94,H*.59,cx+gw*.6,gb,cx-gw*.6,gb,cx-gw*.94,H*.59,cx-gw*.96,H*.36],1),()=>{
        hdg(cx,H*.315,gw*1.12,2.6,0);lad(cx,cy,68,78,H*.012,0);fpv(cx-54,cx+54,cy-54,cy+56,1);
        const ix=cx-gw*.45,ax=cx+gw*.45;B(ix-40,cy-10,44,20,BX,G,1.4);B(ax-4,cy-10,44,20,BX,G,1.4);
        T(`${round(ia)}`,ix-4,cy+.5,W0,12.5,RT);T(`${round(af)}`,ax+4,cy+.5,W0,12.5,LF);
        T(`α${ac.alphaDeg.toFixed(1)}`,ix-2,cy+20,G,9,RT);T(`M${mc.toFixed(2)}`,ix-2,cy-20,G,9,RT);
        T(`R${round(ag)}`,ax+2,cy+20,G,9,LF);T(`${gl.toFixed(1)}G`,ax+2,cy-20,G,9,LF);
        T(gd?`LDG · FLP ${fp} · HOOK DN`:`NAV · N1 ${round(th*100)}%`,cx,gb-22,G,9.5);
      });
      T(`${ac.spec.name} // ${m.def.name}`,18,14,G,11,LF,TP);T(`GUN ${p3(ac.cannonAmmo)} · MSL ${ac.missileAmmo} · FLR ${flr}`,W-18,14,G,11,RT,TP);
      return void alrt(1);
    }

    if(!ob){
      lad(W/2,H*.43,140,116,H*.0112,1);fpv(W*.28,W*.72,H*.22,H*.68,0);
      const lkId=cb?.lockedTarget?.id,lk=!!cb?.lockedTarget?.locked,lbs=[];
      const dt=(e,nm,p3v,v3,k)=>{
        if(!e.alive)return;const act=e.id===lkId,p=prj(p3v,cam.viewProj,W,H);
        if(!p.inFront||p.x<64||p.x>W-64||p.y<58||p.y>H-166)return;
        const d=vL(vB(p3v,pos)),col=act&&lk?CR:act||k==='r'?AM:k==='s'?'#ff904e':G,sz=act?15:8.5,hr=e.maxHp>0?cl(e.hp/e.maxHp,0,1):1;
        D(p.x,p.y,sz,0,col,act?1.9:1.35);
        if(act||hr<.99){const bw=k==='s'?48:34,by=p.y+(act?39:15);B(p.x-bw/2-1,by-1,bw+2,6,'#020a06cc');B(p.x-bw/2,by,bw*hr,4,hr<.35?RD:hr<.68?AM:G);}
        if(act){
          const b=21+(lk?sin(t*14)*1.6:0);for(const[sx,sy]of[[-1,-1],[1,-1],[-1,1],[1,1]])P([p.x+sx*b,p.y+sy*(b-6),p.x+sx*b,p.y+sy*b,p.x+sx*(b-6),p.y+sy*b],0,0,col,1.9);
          if(k==='f'&&v3){const lp=prj(vA(p3v,vS(v3,cl(d/760,.1,2))),cam.viewProj,W,H);lp.inFront&&hypot(lp.x-p.x,lp.y-p.y)>10&&(A(lp.x,lp.y,5,0,'#ffe266',1.3),L(p.x,p.y,lp.x,lp.y,'#ffe266'));}
          T('TGT',p.x,p.y-b-4,col,11,CT,BT);T(lk?`LOCK · ${dm(d)}`:`${nm} ${dm(d)}`,p.x,p.y+b+5,col,11,CT,TP);lbs.push([p.x,p.y]);
        }
      };
      if(cb&&m.def.mode!=='recovery'){cb.enemyFighters.forEach((e)=>dt(e,e.callsign,e.pos,e.vel,'f'));(cb.radarGarrisons||[]).forEach((e)=>dt(e,e.name,[e.pos[0],e.pos[1]+8,e.pos[2]],0,'r'));cb.enemyShips.forEach((e)=>dt(e,e.name,[e.pos[0],e.pos[1]+16,e.pos[2]],0,'s'));}
      if(nav&&(nav.kind==='ring'||nav.kind==='carrier')){const p=prj([nav.x,nav.y,nav.z],cam.viewProj,W,H);if(p.inFront&&p.x>64&&p.x<W-64&&p.y>58&&p.y<H-166){const col=nav.kind==='carrier'?AM:G;D(p.x,p.y,10,0,col,1.6);!lbs.some((q)=>hypot(q[0]-p.x,q[1]-p.y)<78)&&T(`${nav.label} · ${dm(vL(vB([nav.x,nav.y,nav.z],pos)))}`,p.x,p.y+14,col,10.5,CT,TP);}}
      if(cb?.lastHitTimer>0&&cb.lastHitTargetPos){const hp=prj(cb.lastHitTargetPos,cam.viewProj,W,H),k=!!cb.lastHitWasKill;hp.inFront&&([-1,1].forEach((s)=>L(hp.x-s*16,hp.y-16,hp.x+s*16,hp.y+16,k?RD:'#fff0a8',k?3:2)),k&&cb.lastHitText&&T(cb.lastHitText,hp.x,hp.y-24,'#ffd24c',13,CT,BT));}
      if(ret&&inp.mouseYoke&&inp.mouseActive&&!ac.onGround){const mx=(inp.smoothMouseX*.5+.5)*W,my=(inp.smoothMouseY*.5+.5)*H;A(mx,my,14,0,G,1.5);L(mx-20,my,mx+20,my,G);L(mx,my-20,mx,my+20,G);}
      hdg(W/2,max(56,H*.175),min(260,W*.22),4.2,1);
      [1,0].forEach((isI)=>{
        const sx=W/2+(isI?-1:1)*min(184,W*.148),cy=H*.43,y0=cy-96,val=isI?ia:af,st=isI?10:100,px=isI?1.85:.21,al=isI?RT:LF,sd=isI?-1:1,wn=isI?ac.stallWarning:ac.pullUpWarning;
        L(sx,y0,sx,y0+192,G,1.45);clp(()=>(bp(),c.rect(isI?sx-78:sx-4,y0,isI?82:96,192)),()=>{for(let k=max(0,floor((val-st*6)/st)*st);k<=val+st*7;k+=st){const y=cy-(k-val)*px;if(abs(y-cy)<16)continue;const mj=!(k%(st*2));L(sx,y,sx+sd*(mj?11:6),y,G,mj?1.5:1);mj&&T(`${k}`,sx+sd*15,y,G,11.5,al);}});
        T(isI?'IAS':'ALT',sx+sd*2,y0-8,G,11.5,al,BT);B(isI?sx-69:sx+5,cy-13,isI?64:88,26,BX,wn?RD:G,1.5);
        T(isI?`${round(val)}`:`${round(val).toLocaleString('en-US')} FT`,sx+sd*12,cy+.5,wn?'#ff8088':W0,15.5,al);
        T(isI?`M ${mc.toFixed(2)} · ${ac.afterburnerActive?'A/B':round(th*100)+'%'}`:`G: ${gl.toFixed(1)}`,sx,y0+206,isI?(ac.afterburnerActive?AM:G):(abs(gl)>4.5?AM:G),11,al);
        T(isI?[gd&&'GEAR',fp>0&&`FLP${fp}`,ac.brakePos>.25&&'BRK'].filter(Boolean).join(' · '):`RALT ${round(ag)} FT`,sx,y0+221,isI?AM:(ag<220&&!ac.onGround?AM:G),11,al);
      });
    }

    const lk=!!cb?.lockedTarget?.locked;
    T(`${ac.spec.name} // ${ob?'DECK VIEW':'CHASE'}`,18,14,AM,11.5,LF,TP);T(m.def.name,18,30,W0,13.5,LF,TP);
    T(ac.stoppedOnRunway?`[BOSS] ${ac.spec.callsign} WIRE ${ac.wireNumber||3} TRAP`:tac?.samWarning?'[RWR] SAM LAUNCH · FLARES [Z]!':lk?`[OVERLORD] ${cb.lockedTarget.name} LOCKED · [RMB]`:'[OVERLORD] STRAIT HOT · WEAPONS FREE',18,49,tac?.samWarning?RD:lk?CR:G,10.5,LF,TP);
    T(`GUN ${p3(ac.cannonAmmo)} | MSL ${ac.missileAmmo} [${lk?'LOCK':'RDY'}] | FLR ${flr}`,W-18,14,lk?CR:G,12,RT,TP);
    T(`SCORE ${String(round(m.score)).padStart(5,'0')}`,W-18,31,AM,14.5,RT,TP);T(`AIR ${m.killsAir} · SAM ${m.killsRadar} · SHIP ${m.killsShip} · T+${p2(m.elapsedSec/60)}:${p2(m.elapsedSec%60)}`,W-18,50,'#c4ffd8',10.5,RT,TP);

    const rx=18,ry=H-162,rcx=rx+73,rcy=ry+77,rr=61,ppm=rr/4200,rp=(x,z)=>[(x-pos[0])*ppm,(z-pos[2])*ppm];B(rx,ry,146,146,MB,MD,1.35);
    clp(()=>A(rcx,rcy,rr),()=>{
      B(rx,ry,146,146,'#03140dd8');
      xf(rcx,rcy,dr(-hd),()=>{
        for(const i of CF.ARCHIPELAGO_ISLANDS)xf(...rp(i.x,i.z),-i.rot,()=>{bp();c.ellipse(0,0,max(4,i.rx*ppm),max(3,i.rz*ppm),0,0,TAU);sf('#547e407a','#86cc66b8',1.1);});
        const sh=(x,z,h,col,bg)=>xf(...rp(x,z),dr(h),()=>B(bg?-3:-1.8,bg?-6:-3.2,bg?6:3.6,bg?12:6.4,col));
        sh(FC.x,FC.z,FC.headingDeg,CY,1);CF.FRIENDLY_ESCORTS.forEach((e)=>sh(e.x,e.z,e.headingDeg,'#52f6ffb8',0));
        if(cb){for(const g of cb.radarGarrisons||[])g.alive&&D(...rp(g.pos[0],g.pos[2]),4,'#ffe038');for(const s of cb.enemyShips)s.alive&&sh(s.pos[0],s.pos[2],s.id===EC.id?EC.headingDeg:265,s.id===EC.id?RD:AM,s.id===EC.id);for(const f of cb.enemyFighters)f.alive&&A(...rp(f.pos[0],f.pos[2]),3.1,RD);}
        for(const s of tac?.incomingSams||[]){const[px,pz]=rp(s.pos[0],s.pos[2]);L(0,0,px,pz,sin(t*18)>-.2?RD:AM,1.6);A(px,pz,3.2,'#fff088');}
      });
      const sw=(t*2.1)%TAU;bp();c.moveTo(rcx,rcy);c.arc(rcx,rcy,rr,sw-.62,sw);sf('#4eff8c28');L(rcx,rcy,rcx+cos(sw)*rr,rcy+sin(sw)*rr,'#4eff8ccc',1.25);
    });
    A(rcx,rcy,rr/2,0,'#4eff8c4c',1);L(rcx-rr,rcy,rcx+rr,rcy,'#4eff8c4c');L(rcx,rcy-rr,rcx,rcy+rr,'#4eff8c4c');A(rcx,rcy,rr,0,G,1.3);
    P([rcx,rcy-5.5,rcx+4,rcy+4.5,rcx,rcy+2,rcx-4,rcy+4.5],1,W0);
    for(const[d,lb]of[[0,'N'],[90,'E'],[180,'S'],[270,'W']]){const a=dr(d-hd-90);T(lb,rcx+cos(a)*(rr-6),rcy+sin(a)*(rr-6),lb==='N'?AM:'#9cf8be',8.5);}
    T(tac?.samWarning?'RWR · SAM!':'STRAIT RDR',rx+6,ry+4,tac?.samWarning?RD:G,9,LF,TP);T('CVN',rx+140,ry+4,CY,9,RT,TP);

    const sx=W-270,sy=H-150,ax=sx+48,ay=sy+70,py=cl(pt*1.65,-34,34);B(sx,sy,252,134,MB,MD,1.35);
    clp(()=>A(ax,ay,38),()=>xf(ax,ay,dr(-rl),()=>{B(-52,-52,104,52+py,'#1b6ca3');B(-52,py,104,54,'#704018');L(-46,py,46,py,'#fff',2);for(const d of[-20,-10,10,20])L(d%20?-11:-18,py-d*1.65,d%20?11:18,py-d*1.65,'#e8f8ffd8',1.25);}));
    A(ax,ay,38,0,'#9efbc0',1.8);for(const b of[-60,-30,0,30,60]){const q=dr(b-90);L(ax+cos(q)*33,ay+sin(q)*33,ax+cos(q)*38,ay+sin(q)*38,b?G:AM,b?1.1:1.8);}
    P([ax-22,ay,ax-7,ay,ax,ay+5,ax+7,ay,ax+22,ay],0,0,'#ffe038',2.4);T('ADI HORIZON',ax,sy+6,'#b8ffd2',9,CT,TP);T(`R${round(rl)}° P${round(pt)}°`,ax,sy+118,'#d8ffe8',9,CT,TP);
    const dial=(gx,gy,fr,col,tl,vt,st,mk=-1)=>{const a0=PI*.78,sp=PI*1.44;A(gx,gy,22,0,'#4eff8c33',5,a0,a0+sp);A(gx,gy,22,0,col,5,a0,a0+sp*cl(fr,0,1));if(mk>=0){const ma=a0+sp*cl(mk,0,1);L(gx+cos(ma)*17,gy+sin(ma)*17,gx+cos(ma)*26,gy+sin(ma)*26,RD,2.2);}T(tl,gx,gy-9,'#98eebb',8);T(vt,gx,gy+2,W0,11);T(st,gx,gy+26,col,8);};
    const bng=tac?.bingoFuelPct??20,px0=sx+170,{lamps}=cPapi(FC,pos),sb=tac?.subsystems||{turbine:100,fuelTank:100,hydraulics:100,radar:100};
    dial(sx+130,sy+36,th/1.2,ac.afterburnerActive?AM:G,ac.afterburnerActive?'A/B':'THR',`${round(th*100)}%`,`${round(ac.egtC||680)}°C`);
    dial(sx+130,sy+98,fl/100,fl<=bng?RD:fl<35?AM:G,'FUEL',`${round(fl)}%`,fl<=bng?`BINGO ${(tac?.rtbDistNm??0).toFixed(1)}NM`:`BNG ${bng}%`,bng/100);
    T('BALL',px0,sy+7,'#a8ffc6',8.5,LF,TP);lamps.forEach((l,i)=>A(px0+36+i*11,sy+11.5,3.5,l.isWhite?'#fffbe6':'#ff3238'));
    P([0,-16,4,-6,16,4,16,8,5,8,9,16,-9,16,-5,8,-16,8,-16,4,-4,-6].map((v,i)=>v+(i%2?sy+40:px0+38)),1,0,hl<45?RD:hl<75?AM:G,1.4);
    [['ENG',sb.turbine],['TNK',sb.fuelTank],['HYD',sb.hydraulics],['FCS',sb.radar]].forEach(([lb,v],i)=>{const x0=px0+(i%2)*38,y0=sy+64+((i/2)|0)*19,col=v<55?RD:v<75?AM:G;B(x0,y0,34,15,v<75?'#40100ac8':'#082616b8',col,1.1);T(lb,x0+17,y0+8,col,8.5);});
    T(`MSL ${ac.missileAmmo}/8`,px0,sy+116,G,9.5,LF,BT);T(`FLR ${flr}`,px0,sy+128,flr<6?AM:'#ffd966',9.5,LF,BT);alrt(0);
  }
}
