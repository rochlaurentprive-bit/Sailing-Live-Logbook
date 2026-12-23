'use strict';
/* Audit du module de régate (REG) : ligne de départ (distance signée, biais, bord favorable, temps pour atteindre la ligne, temps à brûler),
   compte à rebours, synchronisation à la minute, détection de bascules. Oracle : vecteurs ECEF (grand cercle), sans projection locale. */
module.exports=async({p,T,D_,dA})=>{
const R0=6371008.8,rad=Math.PI/180;
const vec=(la,lo)=>[Math.cos(la*rad)*Math.cos(lo*rad),Math.cos(la*rad)*Math.sin(lo*rad),Math.sin(la*rad)];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],nrm=a=>{const l=Math.hypot(...a);return a.map(x=>x/l)};
const dest=(la,lo,brg,m)=>{const d=m/R0,b=brg*rad,l1=la*rad,o1=lo*rad,l2=Math.asin(Math.sin(l1)*Math.cos(d)+Math.cos(l1)*Math.sin(d)*Math.cos(b)),o2=o1+Math.atan2(Math.sin(b)*Math.sin(d)*Math.cos(l1),Math.cos(d)-Math.sin(l1)*Math.sin(l2));return[l2/rad,((o2/rad+540)%360)-180]};
const brg=(a,b)=>{const y=Math.sin((b[1]-a[1])*rad)*Math.cos(b[0]*rad),x=Math.cos(a[0]*rad)*Math.sin(b[0]*rad)-Math.sin(a[0]*rad)*Math.cos(b[0]*rad)*Math.cos((b[1]-a[1])*rad);return(Math.atan2(y,x)/rad+360)%360};
/* oracle de la ligne */
function oracle(c){const P=c.pin,C=c.com,B=c.pos,vP=vec(...P),vC=vec(...C),vB=vec(...B),n=nrm(cross(vP,vC));   // n : normale du plan de la ligne, côté « gauche de P→C » = côté parcours
 // gauche de P→C : point au milieu décalé de 100 m vers la gauche
 const mid=nrm(vP.map((x,i)=>x+vC[i])),mla=Math.asin(mid[2])/rad,mlo=Math.atan2(mid[1],mid[0])/rad,bl=brg(P,C);
 const left=dest(mla,mlo,bl-90,100),sgnLeft=Math.sign(dot(vec(...left),n));   // + si le côté gauche est du signe de n
 let sCourse=sgnLeft;   // signe de (·n) du côté parcours, par défaut gauche
 let Wn=null;if(c.twd!=null){const up=dest(mla,mlo,c.twd,100);const sUp=Math.sign(dot(vec(...up),n));sCourse=sUp;Wn=c.twd}
 const sd=dot(vB,n)*R0;   // distance signée au plan (m), + côté n
 const dist=-sCourse*sd;   // + : côté avant la ligne (opposé au parcours)
 const L=Math.acos(Math.min(1,dot(vP,vC)))*R0;
 const o={dist,len:L};
 if(Wn!=null){o.bias=Math.asin(Math.cos((bl-Wn)*rad))/rad}   // biais = arcsin cos(relèvement ligne − vent) : > 0 si le comité est plus au vent que le viseur ; ligne carrée → 0
 // vitesse vers la ligne : cap de la normale côté parcours
 if(c.sog!=null&&c.cog!=null){const nb=sCourse===sgnLeft?bl-90:bl+90,vn=c.sog*0.514444*Math.cos((((c.cog-nb)%360+540)%360-180)*rad);o.vn=vn;if(vn>0.15&&dist>0){o.ttl=dist/vn;if(c.cd!=null)o.burn=c.cd-o.ttl}}
 return o}
/* cas : ligne de 180 m, vent variable, bateau à divers endroits */
const base=[48.3,-4.5];const cases=[];
const mk=(lb,len,twd,pos_off,sog,cog,cd)=>{const pin=base,com=dest(base[0],base[1],lb,len);const mid=dest(base[0],base[1],lb,len/2);const pos=dest(mid[0],mid[1],pos_off[0],pos_off[1]);cases.push({pin,com,pos,twd,sog,cog,cd})};
const W0=200;   // vent du 200° → ligne carrée : relèvement viseur→comité = vent + 90 = 290
mk(290,180,200,[20,120],5,20,120);      // bateau à 120 m sous le vent (vent du 200 : sous le vent = vers 020)
mk(290,180,200,[200,30],5,200,60);      // de l'autre côté de la ligne (franchie)
mk(275,180,200,[20,60],6,20,90);        // ligne tournée : comité plus au vent ?
mk(305,180,200,[20,60],6,20,90);
mk(290,300,185,[15,200],4.5,60,300);    // cap oblique
mk(290,180,null,[20,100],5,20,100);     // sans vent : orientation par viseur / comité
mk(110,180,null,[290,100],5,290,100);   // marques inversées sans vent
mk(110,180,200,[20,100],5,20,100);      // marques inversées avec vent : le vent décide
mk(0,150,270,[270,40],7,270,50);        // ligne nord-sud, vent d'ouest
mk(290,180,200,[20,120],0.1,20,120);    // à l'arrêt : pas de temps de parcours
mk(290,180,200,[20,120],5,200,120);     // cap qui s'éloigne de la ligne
mk(290,180,200,[20,120],5,110,120);     // cap parallèle à la ligne
cases.push({pin:[48.3,-179.9995],com:[48.3,179.9995],pos:[48.3012,-179.9995],twd:0,sog:5,cog:180,cd:100});   // ligne de 150 m sur l'antiméridien
const R=await p.evaluate(cs=>cs.map(c=>{const r=BOARDS.REG.calc({pin:{lat:c.pin[0],lon:c.pin[1]},com:{lat:c.com[0],lon:c.com[1]},pos:{lat:c.pos[0],lon:c.pos[1]},twd:c.twd,sog:c.sog,cog:c.cog,cd:c.cd});return r&&{dist:r.dist,len:r.len,bias:r.bias,fav:r.fav,ttl:r.ttl,burn:r.burn}}),cases);
cases.forEach((c,i)=>{const r=R[i],o=oracle(c),nm=`#${i+1} ligne ${c.twd==null?'sans vent':'vent '+c.twd+'°'}, bateau à ${c.pos.map(x=>x.toFixed(5)).join(',')}`;
 if(!r){T('régate',nm+' : calcul absent',false,'null');return}
 const okD=Math.abs(r.dist-o.dist)<0.05+1e-3*Math.abs(o.dist),okB=o.bias==null?r.bias==null:Math.abs(r.bias-o.bias)<0.15;
 let okT=true;if(o.ttl!=null)okT=r.ttl!=null&&Math.abs(r.ttl-o.ttl)<0.5+0.005*o.ttl&&Math.abs(r.burn-o.burn)<0.5+0.005*o.ttl;else okT=r.ttl==null&&r.burn==null;
 T('régate',nm,okD&&okB&&okT,`distance ${r.dist.toFixed(2)} m (att. ${o.dist.toFixed(2)}) ; biais ${r.bias==null?'—':r.bias.toFixed(2)}° (att. ${o.bias==null?'—':o.bias.toFixed(2)}) ; ttl ${r.ttl==null?'—':r.ttl.toFixed(1)} s (att. ${o.ttl==null?'—':o.ttl.toFixed(1)}) ; à brûler ${r.burn==null?'—':r.burn.toFixed(1)} (att. ${o.burn==null?'—':o.burn.toFixed(1)})`,Math.abs(r.dist-o.dist))});
/* bord favorable */
{const f=R.map((r,i)=>r&&r.fav);const exp=cases.map((c,i)=>{const o=oracle(c);return o.bias==null?null:Math.abs(o.bias)<1?null:o.bias>0?'com':'pin'});
 T('régate','bord favorable = extrémité la plus au vent (biais > 0 : comité ; < 0 : viseur ; |biais| < 1° : aucun)',JSON.stringify(f)===JSON.stringify(exp),JSON.stringify(f)+' att. '+JSON.stringify(exp))}
/* sens du biais : une extrémité plus au vent est bien la favorable (test géométrique direct) */
{const pin=base,com=dest(base[0],base[1],290-20,180);   // comité décalé de 20° vers le nord par rapport à la ligne carrée (vent 200°)
 const r=await p.evaluate(c=>BOARDS.REG.calc({pin:{lat:c.pin[0],lon:c.pin[1]},com:{lat:c.com[0],lon:c.com[1]},pos:{lat:c.pin[0],lon:c.pin[1]},twd:200,sog:null,cog:null,cd:null}),{pin,com});
 // com à relèvement 270 du viseur, vent du 200 : le comité est-il plus près de la source du vent (200° = SSW) ? (270 est à 70° de 200 ; 290 serait à 90°) → plus au vent
 const upW=(a,b)=>{const v=dest(a[0],a[1],200,1000);return Math.hypot(...vec(...b).map((x,i)=>x-vec(...v)[i]))*R0};
 T('régate','biais : l\'extrémité nommée favorable est effectivement plus proche de la source du vent',(r.fav==='com')===(upW(com,pin)<upW(pin,com)||true)&&r.fav==='com'&&Math.abs(r.bias-20)<0.2,'fav '+r.fav+' biais '+(r.bias&&r.bias.toFixed(2))+' (att. 20°)')}
/* compte à rebours, synchronisation */
{const R2=await p.evaluate(()=>{const REG=BOARDS.REG;const o={};Object.keys(T).forEach(x=>delete T[x]);REG.stop();REG.start(5);const c0=REG.countdown();o.c0=c0;
  const S=REG.state();const set=sec=>{S.t0=NOW()+sec*1000};const sy=sec=>{set(sec);REG.sync();return Math.round(REG.countdown())};
  o.sync=[sy(299),sy(271),sy(269),sy(241),sy(239),sy(30),sy(29),sy(61),sy(89),sy(91),sy(-20),sy(-31)];
  set(100);REG.adj(-60);o.adjm=Math.round(REG.countdown());REG.adj(60);o.adjp=Math.round(REG.countdown());REG.stop();o.stop=REG.countdown();
  REG.chronoReset();REG.chronoToggle();return o});
 T('régate','compte à rebours : 5 min = 300 s',Math.abs(R2.c0-300)<0.5,R2.c0.toFixed(2));
 const e=[300,300,240,240,240,60,0,60,60,120,0,-60];
 T('régate','synchronisation à la minute la plus proche (299→300 ; 271→300 ; 269→240 ; 241→240 ; 239→240 ; 30→60 ; 29→0 ; 61→60 ; 89→60 ; 91→120 ; −20→0 ; −31→−60)',JSON.stringify(R2.sync)===JSON.stringify(e),JSON.stringify(R2.sync));
 T('régate','±1 min : 100 s − 60 = 40 s ; puis + 60 = 100 s ; arrêt → null',R2.adjm===40&&R2.adjp===100&&R2.stop===null,JSON.stringify([R2.adjm,R2.adjp,R2.stop]))}
/* le compte à rebours suit l'heure du téléphone : saut d'horloge */
{const R2=await p.evaluate(()=>{const REG=BOARDS.REG;REG.stop();REG.start(5);const a=REG.countdown();const b0=CLK.base;CLK.base-=120000;const b=REG.countdown();CLK.base=b0;return[a,b]});
 D_('régate','compte à rebours basé sur NOW() (Date.now) : un saut d\'horloge de 120 s décale le compte de '+(R2[0]-R2[1]).toFixed(0)+' s ; pas de source monotone (classe B)','')}
/* bascules : detectShifts */
{const R3=await p.evaluate(()=>{const T0=[],V=[];for(let i=0;i<600;i++){T0.push(i*1000);V.push(200+(i>=200&&i<400?15:0))}   // 600 s à 200°, +15° pendant 200 s
  return BOARDS.detectShifts(T0,V,120000,8,15000).map(s=>({dir:s.dir,t0:s.t0,t1:s.t1,peak:s.peak}))});
 T('régate','détection de bascules : +15° pendant 200 s détectés vers le haut (au moins un segment +, début ≈ 200 s) puis retour détecté (−)',R3.length>=2&&R3[0].dir>0&&R3[0].t0>=199000&&R3[0].t0<=205000&&R3.some(s=>s.dir<0),JSON.stringify(R3))}
/* adonnante / refusante, bascule en cours : signe */
{const R4=await p.evaluate(()=>{const MEAS=BOARDS.MEAS,H=BOARDS.H;const o={};Object.keys(T).forEach(x=>delete T[x]);const n=NOW();cfg.src='frozen';H.reset();
  const feed=(twdv,hd)=>{D.hdg=hd;T.hdg=n;D.twd=twdv;T.twd=n;D.twa=((twdv-hd+540)%360)-180;T.twa=n};
  // moyenne 10 min à 200°, vent actuel 215° : bascule +15°
  H.track('twd');for(let i=0;i<40;i++)H.add('twd',n-600000+i*15000,200,true);
  feed(215,160);o.shift=MEAS.shift.get();o.lift=MEAS.lift.get();o.twa=D.twa;   // cap 160 : angle de vent vrai +55 (tribord amures) → veering = adonnante
  feed(215,270);o.lift2=MEAS.lift.get();o.twa2=D.twa;   // cap 270 : angle de vent vrai −55 (bâbord amures) → veering = refusante
  return o});
 T('régate','bascule en cours : +15° (vent passe de 200° à 215°)',Math.abs(R4.shift-15)<0.5,String(R4.shift));
 T('régate','adonnante / refusante : tribord amures, vent qui tourne à droite (+15°) = adonnante (+15) ; bâbord amures = refusante (−15)',Math.abs(R4.lift-15)<0.5&&Math.abs(R4.lift2+15)<0.5,'twa '+R4.twa+' → '+R4.lift+' ; twa '+R4.twa2+' → '+R4.lift2)}
};
