'use strict';
/* Audit de la géométrie du radar (module RDR) : distance / azimut → écran, cap en haut / nord en haut, relèvement vrai et relatif d'une mesure,
   anneaux, zone de garde, superposition AIS, couche carte. Les VRAIES fonctions sont appelées ; l'attendu est calculé ici, à part. */
module.exports=async({p,T,D_,dA})=>{
await p.evaluate(()=>{cfg.src='frozen';delete cfg.radarNorth});
/* ---------- 1. rayon → pixel (ingest + paint), cap en haut et nord en haut ---------- */
{const cases=[];[0,45,200,359.6].forEach(h=>[0,256,512,768,1000,37].forEach(a=>[false,true].forEach(n=>cases.push({h,a,n}))));
 const R=await p.evaluate(cs=>{const out=[];const T0=RDR.PPI;const N=256;
  cs.forEach(k=>{
   cfg.radarNorth=k.n;const n=Date.now();Object.keys(T).forEach(x=>delete T[x]);D.hdg=k.h;T.hdg=NOW();
   RDR.R.S=0;RDR.R.buf=null;RDR.R.rangeM=0;RDR.R.lastAng=0;
   const S=1024,LEN=512,Rm=9260,cell=300;const L=[];for(let j=0;j<8;j++){const d=new Uint8Array(LEN);for(let q=0;q<6;q++)d[cell+q]=200;L.push({angle:(k.a+j)%S,range:Rm,data:d})}
   RDR.ingest(L,D.hdg);
   T0.N=N;T0.u32=new Uint32Array(N*N);T0.ctx={putImageData(){}};T0.key='';T0.cv=null;
   RDR.fades(performance.now());const off=(!k.n)?Math.round(RDR.hdgOwn()/360*RDR.R.S)%RDR.R.S:0;RDR.paint(T0,off,RDR.tabs().ppi);
   let sx=0,sy=0,c=0;for(let y=0;y<N;y++)for(let x=0;x<N;x++)if(T0.u32[y*N+x]){sx+=x+0.5;sy+=y+0.5;c++}
   const cx=N/2,dx=sx/c-cx,dy=cx-sy/c;out.push({k,c,ang:(Math.atan2(dx,dy)*180/Math.PI+360)%360,r:Math.hypot(dx,dy),Rm,cell,S,LEN})});
  return out},cases);
 let bad=0,mxA=0,mxR=0,info='';
 R.forEach(o=>{const k=o.k;let exp=k.n?((k.a+4)/1024*360+Math.round(k.h/360*1024)/1024*360)%360:((k.a+4)/1024*360);   // nord en haut : relèvement vrai ; cap en haut : angle relatif à la proue
  const eR=(o.cell+3)/o.LEN*128,da=Math.abs(dA(o.ang,exp)),dr=Math.abs(o.r-eR);mxA=Math.max(mxA,da);mxR=Math.max(mxR,dr);
  if(o.c===0||da>1.6||dr>1.5){bad++;if(bad<4)info+=` [h=${k.h} a=${k.a} ${k.n?'N':'cap'}: ang ${o.ang.toFixed(1)} att. ${exp.toFixed(1)} ; r ${o.r.toFixed(1)} att. ${eR.toFixed(1)}]`}});
 T('radar','rayon (angle relatif à la proue, portée) → pixel : 48 cas, cap en haut et nord en haut, cap 0…359,6°',bad===0,'écart angle max '+mxA.toFixed(2)+'° (quantification 0,35° par rayon + pixel) ; écart rayon max '+mxR.toFixed(2)+' px'+info,mxA);
}
/* cap qui change APRÈS la réception : l'écho stabilisé nord doit tourner à l'écran de l'angle de cap */
{const R=await p.evaluate(()=>{cfg.radarNorth=false;Object.keys(T).forEach(x=>delete T[x]);D.hdg=30;T.hdg=NOW();const T0=RDR.PPI,N=256;RDR.R.S=0;RDR.R.buf=null;RDR.R.rangeM=0;RDR.R.lastAng=0;
  const L=[];for(let j=0;j<8;j++){const d=new Uint8Array(512);for(let q=0;q<6;q++)d[300+q]=200;L.push({angle:252+j,range:9260,data:d})}RDR.ingest(L,30);   // écho à 90° de la proue, cap 30° → relèvement vrai 120°
  const meas=h=>{D.hdg=h;T.hdg=NOW();T0.N=N;T0.u32=new Uint32Array(N*N);T0.ctx={putImageData(){}};T0.key='';RDR.fades(performance.now());RDR.paint(T0,Math.round(RDR.hdgOwn()/360*RDR.R.S)%RDR.R.S,RDR.tabs().ppi);
   let sx=0,sy=0,c=0;for(let y=0;y<N;y++)for(let x=0;x<N;x++)if(T0.u32[y*N+x]){sx+=x+.5;sy+=y+.5;c++}return(Math.atan2(sx/c-128,128-sy/c)*180/Math.PI+360)%360};
  return[meas(30),meas(60),meas(120)]});
 T('radar','écho fixe en mer, le bateau vire de 30° à 60° puis 120° : l\'écho tourne à l\'écran de −30° puis −90° (relèvement vrai 120° constant)',Math.abs(dA(R[0],90))<1.6&&Math.abs(dA(R[1],60))<1.6&&Math.abs(dA(R[2],0))<1.6,R.map(x=>x.toFixed(1)).join(' → ')+' (att. 90 → 60 → 0)')}
/* ---------- 2. pixel → mesure (EBL/VRM) ---------- */
{const R=await p.evaluate(()=>{const o=[];RDR.R.rangeM=9260;RDR.V.W=600;const cx=300,Rd=600*0.435;
  const go=(nord,h,px,py)=>{cfg.radarNorth=nord;Object.keys(T).forEach(x=>delete T[x]);D.hdg=h;T.hdg=NOW();RDR.measAt(px,py);const m=RDR.V.meas;return{b:m.b,d:m.d,txt:document.getElementById('rdMeas')?document.getElementById('rdMeas').textContent:''}};
  o.push(go(false,90,cx+Rd/2,cx));   // à droite de l'écran, cap en haut, cap 090 → relèvement vrai 180, relatif +90, distance moitié
  o.push(go(true,90,cx+Rd/2,cx));    // nord en haut : à droite = relèvement 090 vrai, relatif 0
  o.push(go(false,350,cx-Rd*0.3,cx-Rd*0.3));   // en haut à gauche : relatif 315° (−45°), vrai 305°
  o.push(go(true,0,cx,cx-Rd));       // en haut, bord : 000 vrai, distance = portée
  return o});
 const ok1=Math.abs(dA(R[0].b,180))<1e-6&&Math.abs(R[0].d-4630)<1;
 T('radar','mesure : touche à droite, cap en haut, cap 090° : relèvement vrai 180°, distance = demi-portée (4630 m)',ok1,'obtenu '+R[0].b.toFixed(2)+'° '+R[0].d.toFixed(0)+' m');
 T('radar','mesure : nord en haut, touche à droite : relèvement vrai 090°',Math.abs(dA(R[1].b,90))<1e-6,R[1].b.toFixed(2));
 T('radar','mesure : cap 350°, touche en haut à gauche (45°) : vrai 305°, distance 0,424·Rd',Math.abs(dA(R[2].b,305))<1e-6&&Math.abs(R[2].d/9260-Math.hypot(.3,.3)*1/1)<1e-3,R[2].b.toFixed(2)+'° '+R[2].d.toFixed(0)+' m');
 T('radar','mesure : bord du cercle, nord en haut : 000° à la portée maximale',Math.abs(dA(R[3].b,0))<1e-6&&Math.abs(R[3].d-9260)<1,R[3].b.toFixed(2)+' '+R[3].d.toFixed(0));
 const t2=R[0].txt;T('radar','texte de la mesure : « relatif +90° » pour 180° vrai / cap 090° ; « 180° »',/180°/.test(t2)&&/\+90°/.test(t2),t2)}
/* ---------- 3. surcouche : anneaux, zone de garde, AIS, bateau, avec un contexte 2D enregistreur ---------- */
{const R=await p.evaluate(()=>{
  const rec=[];const g=new Proxy({},{get:(t,k)=>{if(k==='setTransform'||k==='clearRect'||k==='save'||k==='restore'||k==='setLineDash'||k==='beginPath'||k==='closePath'||k==='stroke'||k==='fill'||k==='createConicGradient')return()=>undefined;
    return(...a)=>{rec.push([String(k),...a])}},set:()=>true});
  Object.keys(T).forEach(x=>delete T[x]);const n=NOW();D.lat=48;D.lon=-5;D.hdg=90;D.cog=90;D.sog=0;['lat','lon','hdg','cog','sog'].forEach(x=>T[x]=n);
  cfg.radarNorth=false;cfg.radarGz=true;cfg.radarGzA=-30;cfg.radarGzB=30;cfg.radarGzD1=0.3;cfg.radarGzD2=2;cfg.radarAis=true;cfg.aisOn=true;
  RDR.V.og=g;RDR.V.W=600;RDR.V.dpr=1;RDR.R.rangeM=Math.round(3*1852);RDR.R.mode='none';RDR.R.power='';RDR.R.link='ok';
  const k=Math.cos(48*Math.PI/180);AIS.t={};
  AIS.t['1']={mmsi:'1',lat:48+1/60,lon:-5,sog:0,cog:null,seen:n,cls:'A'};   // 1 NM plein nord
  AIS.t['2']={mmsi:'2',lat:48,lon:-5+1/60/k,sog:0,cog:90,seen:n,cls:'B'};   // 1 NM plein est (distance vraie 1 NM)
  AIS.t['3']={mmsi:'3',lat:48,lon:-5+(1/60/k)*1.5,sog:6,cog:0,seen:n,cls:'A'};   // 1,5 NM est, route nord, vecteur
  window.__rec=rec;RDR.drawOv(performance.now());return rec});
 const cx=300,Rd=600*0.435,near=(a,b,t)=>Math.abs(a-b)<t;
 const arcs=R.filter(x=>x[0]==='arc'),rings=arcs.filter(a=>near(a[1],cx,.01)&&near(a[2],cx,.01)&&a[3]>Rd*0.2&&a[5]===2*Math.PI);
 const ringR=[...new Set(rings.map(a=>+a[3].toFixed(2)))].sort((a,b)=>a-b);
 T('radar','anneaux de distance : rayons Rd/4, Rd/2, 3Rd/4, Rd (portée 3 NM)',[1,2,3,4].every(i=>ringR.some(r=>near(r,Rd*i/4,.05))),ringR.join(' ; ')+' (att. '+[1,2,3,4].map(i=>(Rd*i/4).toFixed(2)).join(' ; ')+')');
 const lab=R.filter(x=>x[0]==='fillText').map(x=>x[1]);
 T('radar','légendes des anneaux : 3/4 NM, 1 1/2 NM, 2,25 NM (cases i/4 de la portée 3 NM)',lab.includes('0,75 NM')||lab.includes('3/4 NM')?(lab.some(t=>/1[,.]5 NM/.test(t))&&lab.some(t=>/2[,.]25 NM/.test(t))):false,lab.filter(t=>/NM/.test(t)).join(' | '));
 const tr=R.filter(x=>x[0]==='translate');   // symboles AIS
 const exp1=[cx-0,cx-Rd/3],exp2=[cx+0,cx];   // cap en haut, cap 090 : nord → gauche ; est → haut
 const want1=[cx-Rd/3,cx],want2=[cx,cx-Rd/3];
 const has=(w)=>tr.some(t=>near(t[1],w[0],.6)&&near(t[2],w[1],.6));
 T('radar','AIS 1 NM plein nord, cap en haut cap 090° : à gauche, à Rd/3',has(want1),JSON.stringify(tr.map(t=>[+t[1].toFixed(1),+t[2].toFixed(1)]))+' att. '+want1.map(x=>x.toFixed(1)));
 T('radar','AIS 1 NM plein est : droit devant (haut), à Rd/3',has(want2),'');
 const want3=[cx,cx-Rd*0.5];T('radar','AIS à 1,5 NM plein est : haut, à Rd/2',has(want3),'');
 const rot=R.filter(x=>x[0]==='rotate').map(x=>x[1]);
 T('radar','symbole AIS : route 000° en cap 090° → symbole tourné de −90° ; route inconnue → 0',rot.some(r=>near(r,-Math.PI/2,1e-6))&&rot.some(r=>near(r,0,1e-9)),rot.map(r=>(r*180/Math.PI).toFixed(1)).join(','));
 const a2=arcs.filter(a=>near(a[1],cx,.01)&&a[5]!==2*Math.PI);   // arcs de la zone de garde
 const gzOuter=a2.find(a=>near(a[3],Rd*2/3,.05)),gzInner=a2.find(a=>near(a[3],Rd*0.3/3,.05));
 T('radar','zone de garde −30°…+30° (cap en haut) : arc extérieur à 2 NM (2/3 Rd) de −120° à −60° canvas',!!gzOuter&&near(gzOuter[4]*180/Math.PI,-120,1e-6)&&near(gzOuter[5]*180/Math.PI,-60,1e-6),gzOuter?(gzOuter[4]*180/Math.PI).toFixed(1)+'→'+(gzOuter[5]*180/Math.PI).toFixed(1):'absent');
 T('radar','zone de garde : arc intérieur à 0,3 NM, parcouru en sens inverse',!!gzInner,gzInner?gzInner[3].toFixed(2):'absent');
 /* vecteur de la cible 3 : 6 nds vers le nord, aisVec min */
 const lines=R.filter(x=>x[0]==='lineTo');D_('radar','vecteur de route AIS : '+lines.length+' segments tracés (voir test de la formule : sog × minutes / 60 NM, converti en degrés /60)','')}
/* distances de la couche AIS près de l'antiméridien */
{const R=await p.evaluate(()=>{const rec=[];const g=new Proxy({},{get:(t,k)=>{if(['setTransform','clearRect','save','restore','setLineDash','beginPath','closePath','stroke','fill','createConicGradient'].includes(k))return()=>undefined;return(...a)=>{rec.push([String(k),...a])}},set:()=>true});
  Object.keys(T).forEach(x=>delete T[x]);const n=NOW();D.lat=10;D.lon=179.995;D.hdg=0;D.cog=0;D.sog=0;['lat','lon','hdg','cog','sog'].forEach(x=>T[x]=n);cfg.radarNorth=true;cfg.radarGz=false;
  RDR.V.og=g;RDR.V.W=600;RDR.V.dpr=1;RDR.R.rangeM=Math.round(1852);AIS.t={'9':{mmsi:'9',lat:10,lon:-179.995,sog:0,cog:0,seen:n,cls:'A'}};RDR.drawOv(performance.now());return rec.filter(x=>x[0]==='translate')});
 // distance réelle : 0,01° de longitude à 10° N = 0,59 NM → doit être dessinée à droite du centre
 T('radar','cible AIS de l\'autre côté de l\'antiméridien (0,59 NM à l\'est) : dessinée',R.length===1,'symboles dessinés : '+R.length)}

/* ---------- 3b. zone de garde : secteur et plage de distance de l'analyse (gzScan) ---------- */
{const R=await p.evaluate(()=>{const out=[];const run=(brg,cell,hdg,a1,a2,d1,d2)=>{
   cfg.radarGz=true;cfg.radarGzA=a1;cfg.radarGzB=a2;cfg.radarGzD1=d1;cfg.radarGzD2=d2;cfg.radarGzN=3;Object.keys(T).forEach(x=>delete T[x]);D.hdg=hdg;T.hdg=NOW();
   const r=RDR.R;r.S=0;r.buf=null;r.rangeM=0;r.lastAng=0;const L=[];for(let j=-3;j<=3;j++){const d=new Uint8Array(512);for(let q=0;q<4;q++)d[cell+q]=15;L.push({angle:0,bearing:(Math.round(brg/360*1024)+j+1024)%1024,range:Math.round(3*1852),data:d})}
   RDR.ingest(L,hdg);r.power='transmit';RDR.GZ.cnt=0;RDR.gzScan();return{hit:RDR.GZ.hit,cells:RDR.GZ.cells}};
   const c1=Math.floor(1*1852/5556*512);   // cellule à 1 NM
   out.push(run(100,c1,90,-30,30,0.3,2));      // écho à 100° vrai, cap 090 : relatif +10° → dans le secteur, à 1 NM
   out.push(run(200,c1,90,-30,30,0.3,2));      // relatif +110° → hors secteur
   out.push(run(100,Math.floor(2.6*1852/5556*512),90,-30,30,0.3,2));   // 2,6 NM → au-delà de D2
   out.push(run(100,Math.floor(0.1*1852/5556*512),90,-30,30,0.3,2));   // 0,1 NM → en deçà de D1
   out.push(run(350,c1,0,-30,30,0.3,2));       // secteur à cheval sur le nord : relatif −10°
   out.push(run(10,c1,0,-30,30,0.3,2));
   out.push(run(100,c1,90,-170,170,0.3,2));    // secteur 340° (à cheval sur l'arrière)
   out.push(run(270,c1,90,30,-30,0.3,2));      // secteur A=+30 → B=−30 : 330° (par l'arrière)
   return out});
 const e=[true,false,false,false,true,true,true,true];
 T('radar','zone de garde : écho dans le secteur et la plage → oui ; hors secteur, au-delà de D2, en deçà de D1 → non ; secteur à cheval sur le nord → oui',R.every((x,i)=>x.hit===e[i]),JSON.stringify(R.map(x=>x.hit)))}
/* ---------- 4. couche carte : échelle ---------- */
{const lat=48,d=111132.92-559.82*Math.cos(2*lat*Math.PI/180)+1.175*Math.cos(4*lat*Math.PI/180);
 D_('radar','couche carte : l\'échelle prend 111 320 m par degré de latitude ; valeur WGS84 à 48° = '+d.toFixed(0)+' m ; écart '+((111320/d-1)*100).toFixed(2)+' % (rayon de la couche trop petit de ce pourcentage ; classe C)','',(111320/d-1)*100)}
/* ---------- 5. ordre de grandeur : décalage antenne / GPS, cap absent ---------- */
{const R=await p.evaluate(()=>{Object.keys(T).forEach(x=>delete T[x]);cfg.radarNorth=false;const a=RDR.hdgOwn();D.cog=77;T.cog=NOW();const b=RDR.hdgOwn();return[a,b]});
 D_('radar','sans cap ni route fraîche : hdgOwn()='+R[0]+' : le radar « cap en haut » devient nord en haut sans l\'indiquer (classe B)','');
 D_('radar','sans cap mais avec route fond fraîche : hdgOwn()='+R[1]+' (la route fond remplace le cap : faux à l\'arrêt et en dérive ; classe B)','')}
};
