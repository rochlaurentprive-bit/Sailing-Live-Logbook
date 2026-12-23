'use strict';
/* Volet « Météo, mer, marées et courants » : GRIB de synthèse (écrits par l'oracle octet par octet), réponses Open-Meteo Marine et Windy construites selon la documentation.
   Aucun service externe n'est interrogé (réseau bloqué) : les réponses sont servies par page.route / lues sur disque. */
module.exports=async({p,c,U,T,D_,EXP,RES,fs,path,dA})=>{
const FIX=path.join(__dirname,'fixtures');

/* ---------- GRIB ---------- */
{const G=EXP.grib,names={u10:'wind_u-surface',v10:'wind_v-surface',gust:'gust-surface',msl:'pressure-surface'};
 for(const fn of G.files){
  const b64=fs.readFileSync(path.join(FIX,fn)).toString('base64');
  const R=await p.evaluate(async([b64,pts,ref,name])=>{
    const bin=Uint8Array.from(atob(b64),ch=>ch.charCodeAt(0));const pr=GRIBS.parse(bin.buffer,name);GRIBS.set([pr]);
    const out={nf:pr.fields.length,warn:pr.warn,pts:[]};
    for(const q of pts){const w=GRIBS.point(q.lat,q.lon,['wind']),v=GRIBS.point(q.lat,q.lon,['waves','swell1']);out.pts.push({w,v})}
    GRIBS.set([]);return out},[b64,G.pts,G.ref_ms,fn]);
  T('grib',fn+' : 20 champs décodés (10 paramètres × 2 échéances)',R.nf===20,'obtenu '+R.nf+(R.warn.length?' · '+R.warn.join(' / '):''));
  let mx=0,bad=[];
  G.pts.forEach((e,i)=>{const r=R.pts[i];if(!r.w||!r.v){bad.push('point '+i+' sans données');return}
   const chk=(label,got,exp,tol)=>{if(got==null){bad.push(label+' absent');return}const d=Math.abs(got-exp);mx=Math.max(mx,d/Math.max(1,Math.abs(exp)));if(d>tol)bad.push(`${label} ${got.toFixed(4)} ≠ ${exp.toFixed(4)}`)};
   [0,1].forEach(k=>{
    chk(`u10@${k}`,r.w['wind_u-surface'][k],e.u10[k],2e-3);chk(`v10@${k}`,r.w['wind_v-surface'][k],e.v10[k],2e-3);
    chk(`rafale@${k}`,r.w['gust-surface'][k],e.gust[k],2e-3);chk(`pression@${k}`,r.w['pressure-surface'][k],e.msl[k],0.02);
    chk(`Hs@${k}`,r.v['waves_height-surface'][k],e.hs[k],2e-3);chk(`période@${k}`,r.v['waves_period-surface'][k],e.hsPer[k],2e-3);
    chk(`houle Hs@${k}`,r.v['swell1_height-surface'][k],e.sw[k],2e-3)})});
  T('grib',fn+' : valeurs au point (grille, balayage, longitude, empaquetage) conformes',bad.length===0,bad.slice(0,3).join(' ; '),mx);
  // directions : entre 350° et 10° la valeur interpolée doit rester du côté du nord (moyenne circulaire), pas passer par 180°
  let dbad=[];G.pts.forEach((e,i)=>{const r=R.pts[i];if(!r.v)return;[0,1].forEach(k=>{const g=r.v['waves_direction-surface']&&r.v['waves_direction-surface'][k],ex=e.hsDir[k];if(g==null){dbad.push('absent');return}const d=Math.abs(dA(g,ex));if(d>0.5)dbad.push(`pt ${e.lat},${e.lon} : ${g.toFixed(1)}° (att. ${ex.toFixed(1)}°)`)})});
  T('grib',fn+' : direction des vagues interpolée entre 350° et 10° sans passer par 180°',dbad.length===0,dbad.slice(0,2).join(' ; '));
 }}

/* ---------- vent : composantes u/v → direction d'où il vient, nœuds ---------- */
{const cs=EXP.windy.cases;
 const R=await p.evaluate(cs=>cs.map(k=>{const r={ts:[Date.now()],'wind_u-surface':[k.u],'wind_v-surface':[k.v],'wind_u':null};const o=wxParse(r,null);const s=makeSampler({wx:convWind(Object.assign({},r))?{lats:[0,1],lons:[0,1],pts:[[convWind(r),convWind(r)],[convWind(r),convWind(r)]]}:null});const q=s(0.5,0.5,r.ts[0]);return{wx:o.S.wind[0],dir:o.S.dir[0],sw:q.tws,sd:q.wdir}}),cs);
 cs.forEach((k,i)=>{const r=R[i],okW=Math.abs(r.wx-k.tws)<1e-3&&Math.abs(r.sw-k.tws)<1e-3;const okD=k.tws<0.01||(Math.abs(dA(r.dir,k.from))<1e-6&&Math.abs(dA(r.sd,k.from))<1e-6);
  T('windy',`u ${k.u} v ${k.v} m/s → ${k.tws.toFixed(2)} nds, vent d'où : ${k.from.toFixed(1)}°`,okW&&okD,`écran ${r.wx.toFixed(3)} nds ${r.dir.toFixed(1)}° · routage ${r.sw.toFixed(3)} nds ${r.sd.toFixed(1)}°`,Math.abs(r.wx-k.tws))})}

/* ---------- Windy : vagues (direction d'où), courant (vers), pression Pa → hPa, température K → °C, rafale m/s → nds ---------- */
{const R=await p.evaluate(()=>{const ts=[Date.UTC(2026,6,1,12),Date.UTC(2026,6,1,13)];
  const r={ts,'wind_u-surface':[0,0],'wind_v-surface':[-10,-10],'gust-surface':[12,12],'temp-surface':[288.15,293.15],'pressure-surface':[101325,100000],'past3hprecip-surface':[3,0],'rh-surface':[80,60]};
  const w={ts,'waves_height-surface':[2,2],'waves_direction-surface':[270,270],'waves_period-surface':[7,7],'swell1_height-surface':[1,1],'swell1_direction-surface':[350,350],'swell1_period-surface':[12,12]};
  const o=wxParse(r,w);
  const cw=convWave(w),cc=convCur({ts,'seacurrents_u-surface':[1,1],'seacurrents_v-surface':[0,0]});
  const L={wx:{lats:[0,1],lons:[0,1],pts:[[convWind(r),convWind(r)],[convWind(r),convWind(r)]]},wave:{lats:[0,1],lons:[0,1],pts:[[cw,cw],[cw,cw]]},cur:{lats:[0,1],lons:[0,1],pts:[[cc,cc],[cc,cc]]}};
  const s=makeSampler(L)(0.5,0.5,ts[0]);
  return{gust:o.S.gust[0],temp:[o.S.temp[0],o.S.temp[1]],pres:[o.S.pres[0],o.S.pres[1]],wh:o.S.wh[0],wd:o.S.wd[0],sd:o.S.sd[0],s,wind:o.S.wind[0],dir:o.S.dir[0]}});
 const near=(a,b,e)=>Math.abs(a-b)<=e;
 T('windy','rafale 12 m/s → 23,3 nds',near(R.gust,12*1.943844,1e-3),R.gust.toFixed(3));
 T('windy','température 288,15 K → 15 °C et 293,15 K → 20 °C',near(R.temp[0],15,1e-9)&&near(R.temp[1],20,1e-9),R.temp.join(' / '));
 T('windy','pression 101325 Pa → 1013,25 hPa',near(R.pres[0],1013.25,1e-9)&&near(R.pres[1],1000,1e-9),R.pres.join(' / '));
 T('windy','vagues de 270° (venant de l\'ouest) : direction conservée « d\'où » à l\'écran et au routage',near(R.wd,270,1e-9)&&near(R.s.hd,270,1e-6),'écran '+R.wd+' · routage '+R.s.hd.toFixed(2));
 T('windy','houle de 350° : direction conservée',near(R.sd,350,1e-9)&&near(R.s.sd,350,1e-6),'écran '+R.sd+' · routage '+R.s.sd.toFixed(2));
 T('windy','courant u = 1 m/s vers l\'est → 1,94 nd portant à l\'est (cu > 0, cv = 0)',near(R.s.cu,1.943844,1e-6)&&near(R.s.cv,0,1e-9),`cu ${R.s.cu.toFixed(3)} cv ${R.s.cv.toFixed(3)}`);
 T('windy','vent v = −10 m/s (souffle vers le sud) : vient du nord (0°), 19,4 nds',near(R.dir,0,1e-6)&&near(R.wind,19.43844,1e-3),R.dir.toFixed(1)+'° '+R.wind.toFixed(2))}

/* ---------- Open-Meteo Marine : marée et courant ---------- */
{const TD=EXP.tide,HR=3600e3;
 const t0=Math.floor(Date.now()/HR)*HR-TD.T0H*HR;   // première heure de la série (past_days = 1 : 24 h avant l'heure courante)
 const body={latitude:48.4,longitude:-4.5,generationtime_ms:0.5,utc_offset_seconds:0,timezone:'GMT',timezone_abbreviation:'GMT',hourly_units:{time:'unixtime',sea_level_height_msl:'m',ocean_current_velocity:'km/h',ocean_current_direction:'°'},
  hourly:{time:TD.cur.map((_,i)=>Math.round((t0+i*HR)/1000)),sea_level_height_msl:TD.h.map(x=>+x.toFixed(2)),ocean_current_velocity:TD.cur.map(x=>+x.kmh.toFixed(2)),ocean_current_direction:TD.cur.map(x=>Math.round(x.dir))}};
 let url='';await p.route('https://marine-api.open-meteo.com/**',r=>{url=r.request().url();r.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify(body)})});
 await p.evaluate(()=>{cfg.src='signalk';cfg.host='127.0.0.1:1';Object.keys(T).forEach(x=>delete T[x]);set('lat',48.4);set('lon',-4.5);WXV.mode='here';cfg.tideOff=0});
 const R=await p.evaluate(async()=>{let e=await TIDE.ensure();for(let k=0;k<3&&e.err;k++){await new Promise(r=>setTimeout(r,600));e=await TIDE.ensure()}const nx=TIDE.next();const n=NOW();const at=[];for(let k=0;k<6;k++){const t=Math.floor(n/3600e3)*3600e3+k*3600e3;at.push({t,r:TIDE.at(t)})}return{err:e.err,list:nx&&nx.list,at,now:n}}).catch(e=>({err:String(e)}));
 const q=new URL(url||'http://x/');
 T('marée','requête : hôte marine-api.open-meteo.com, timeformat=unixtime, timezone=GMT, variables demandées',!!url&&q.searchParams.get('timeformat')==='unixtime'&&q.searchParams.get('timezone')==='GMT'&&/sea_level_height_msl/.test(q.searchParams.get('hourly'))&&/ocean_current_velocity/.test(q.searchParams.get('hourly'))&&/ocean_current_direction/.test(q.searchParams.get('hourly')),url.replace(/^https:\/\//,''));
 T('marée','réponse acceptée sans erreur',!R.err,String(R.err||''));
 if(R.list){
  const exp=TD.ext.map(e=>({type:e.type,t:t0+e.th*HR,h:e.h})).filter(e=>e.t>R.now);
  let mt=0,mh=0,bad=[];R.list.slice(0,4).forEach((e,i)=>{const x=exp[i];if(!x||x.type!==e.type){bad.push('type '+(x&&x.type)+' ≠ '+e.type);return}mt=Math.max(mt,Math.abs(e.t-x.t)/60000);mh=Math.max(mh,Math.abs(e.h-x.h))});
  T('marée','4 prochains extrema (PM / BM) : type, heure (≤ 5 min) et hauteur (≤ 5 cm)',bad.length===0&&mt<=5&&mh<=0.05,`écart max ${mt.toFixed(1)} min · ${(mh*100).toFixed(1)} cm ${bad.join(' ; ')}`,mh);
  T('marée','hauteurs restituées par rapport au niveau moyen de la série (pas de recalage sur un zéro hydrographique)',Math.abs(R.list.reduce((s,e)=>s+e.h,0)/R.list.length-(TD.ext.reduce((s,e)=>s+e.h,0)/TD.ext.length))<1.5,'')}
 else T('marée','extrema disponibles',false,'aucune liste');
 if(R.at){let mh=0,mc=0,md=0;R.at.forEach(({t,r})=>{if(!r)return;const th=(t-t0)/HR,i=Math.round(th);mh=Math.max(mh,Math.abs(r.h-TD.h[i]));if(r.cur){mc=Math.max(mc,Math.abs(r.cur.kn-TD.cur[i].kmh/1.852));md=Math.max(md,Math.abs(dA(r.cur.dir,TD.cur[i].dir)))}});
  T('marée','hauteur à l\'heure pleine = valeur de la série (arrondie au cm)',mh<0.011,mh.toFixed(3)+' m',mh);
  T('marée','courant : km/h → nœuds (÷ 1,852), direction VERS conservée',mc<0.01&&md<0.5,`écart ${mc.toFixed(4)} nd, ${md.toFixed(2)}°`,mc)}
 await p.unroute('https://marine-api.open-meteo.com/**');
 // erreur d'interpolation linéaire entre deux heures (C) mesurée sur la série analytique
 {const ivl=await p.evaluate(()=>1);let m=0;for(let th=24;th<60;th+=0.1){const i=Math.floor(th),f=th-i;const a=TD.h[i],b=TD.h[i+1];const lin=a+(b-a)*f;const tr=EXP.tide.z0+EXP.tide.harm.reduce((s,[A,P,ph])=>s+A*Math.cos(2*Math.PI*th/P-ph),0);m=Math.max(m,Math.abs(lin-tr))}
  D_('marée','interpolation linéaire entre deux heures : écart maximal à la courbe réelle '+(m*100).toFixed(1)+' cm (C : marnage 3,3 m, M2 12,42 h)',null,m)}
}
/* ---------- soleil (nuit / jour du routage, « nuit » de la fiche) ---------- */
{const R=await p.evaluate(cs=>cs.map(k=>sunPos(k.lat,k.lon,k.ms).el),EXP.sun);let mx=0;
 EXP.sun.forEach((k,i)=>{const e=Math.abs(R[i]-k.el);mx=Math.max(mx,e);T('soleil',`lat ${k.lat} lon ${k.lon} ${new Date(k.ms).toISOString().slice(0,16)}Z`,e<0.3,`hauteur ${R[i].toFixed(2)}° (NOAA ${k.el.toFixed(2)}°)`,e)})}

/* ---------- distance d'un trajet : bruit GPS à l'arrêt ---------- */
{const R=await p.evaluate(()=>{let s=12345;const rnd=()=>{s=(s*1103515245+12345)%2147483648;return s/2147483648},g=()=>Math.sqrt(-2*Math.log(rnd()+1e-12))*Math.cos(2*Math.PI*rnd());
  const pts=[];const t0=Date.now();for(let i=0;i<720;i++)pts.push({t:t0+i*5000,lat:48+g()*2/111120,lon:-4.5+g()*2/(111120*Math.cos(48*Math.PI/180)),sog:0.1});
  const a=tripStats({points:pts,start:t0});
  const m=[{t:t0,lat:48,lon:-4.5,sog:6},{t:t0+3600e3,lat:48.1,lon:-4.5,sog:6}];const b=tripStats({points:m,start:t0});
  return{rest:a.dist,run:b.dist}});
 T('trajet','6 NM parcourues en 1 h : distance = 6,00 NM (1/10 de degré de latitude)',Math.abs(R.run-6.0)<0.02,R.run.toFixed(3)+' NM');
 D_('trajet','trajet sans marque de filtre (enregistré avant le filtre du bruit) : 1 h à l\'arrêt avec 2 m de bruit, un point toutes les 5 s : '+R.rest.toFixed(2)+' NM conservés au lieu de 0 ; le nouveau filtre (TRK, test calc-audit-dist) donne < 0,02 NM et se déclenche par le bouton « Recalculer la distance »',null,R.rest)}
/* ---------- onglet Météo : durées en heures réelles pour un modèle à pas de 3 h (GFS) ---------- */
{const R=await p.evaluate(()=>{const st=3*3600e3,t0=Math.floor(Date.now()/st)*st,n=60,ts=[],S={wind:[],gust:[],dir:[],temp:[],pres:[],rain:[],cloud:[],rh:[],wh:[],wp:[],wd:[],sh:[],sp:[],sd:[],s2h:[]};
  for(let i=0;i<n;i++){ts.push(t0+i*st);S.wind.push(i>=2&&i<=5?12:30);S.gust.push(15);S.dir.push(200);S.temp.push(15);S.pres.push(1015-3*i);S.rain.push(3);S.cloud.push(50);S.rh.push(70);S.wh.push(1);S.wp.push(6);S.wd.push(200);S.sh.push(0.5);S.sp.push(9);S.sd.push(200);S.s2h.push(0)}
  WXV.when='now';WXV.limW=20;WXV.limH=1.5;const d={ts,S,wave:true,place:{lat:48,lon:-4}};
  return{sum:wxSummary(d),win:wxWindows(d),step:wxStep(d),idx:wxIdx(d)}});
 const txt=R.sum.join(' | ');
 T('météo','pas de 3 h détecté',R.step===3,'pas = '+R.step+' h');
 T('météo','pluie cumulée sur 48 h : 16 pas de 3 h × 3 mm = 48,0 mm',/48\.0 mm/.test(txt),txt.match(/Pluie[^|]*/)?txt.match(/Pluie[^|]*/)[0]:txt);
 T('météo','tendance : −3 hPa en 3 h (un pas) et non −9 hPa',/-3\.0 hPa\/3 h/.test(txt),(txt.match(/Pression[^|]*/)||[''])[0]);
 T('météo','fenêtre favorable de 4 pas = 12 h (3 h minimum) détectée avec sa vraie durée',R.win.length>=1&&(R.win[0][1]-R.win[0][0]+1)===4,JSON.stringify(R.win))}
/* ---------- routage : conventions de direction (vent « d'où », courant « vers », vagues « d'où ») et temps de parcours ---------- */
{const R=await p.evaluate(()=>{USER_POLAR=null;const A={lat:48,lon:-5},t0=Date.UTC(2026,6,1),cosl=Math.cos(48*Math.PI/180);
  const run=(B,s)=>{const r=routeAll([A,B],t0,6,()=>s,{});return r.error?null:(r.path[r.path.length-1].t-t0)/60000};
  const E={lat:48,lon:-5+6/60/cosl},W={lat:48,lon:-5-6/60/cosl},N={lat:48+6/60,lon:-5};
  const out={};
  out.est0=run(E,{tws:12,wdir:0});                         // 6 NM vers l'est, vent du nord (travers) : 6 nds → 60 min
  out.estCurE=run(E,{tws:12,wdir:0,cu:2,cv:0});            // courant 2 nds vers l'est : 8 nds fond → 45 min
  out.estCurW=run(W,{tws:12,wdir:0,cu:2,cv:0});            // courant vers l'est, route vers l'ouest : 4 nds fond → 90 min
  out.runN=run(N,{tws:12,wdir:180});                        // vent du sud, route plein nord : vent arrière
  out.beatN=run(N,{tws:12,wdir:0});                         // vent du nord, route plein nord : au près
  const b=(hdg,s)=>boat(6,hdg,s,{});
  out.headSea=b(0,{tws:12,wdir:90,hs:3,hd:0}).stw;out.followSea=b(0,{tws:12,wdir:90,hs:3,hd:180}).stw;out.noSea=b(0,{tws:12,wdir:90}).stw;
  out.twaPort=b(0,{tws:12,wdir:270}).twa;out.twaStbd=b(0,{tws:12,wdir:90}).twa;out.twa0=b(90,{tws:12,wdir:90}).twa;out.twa180=b(270,{tws:12,wdir:90}).twa;
  return out});
 const near=(a,b,e)=>a!=null&&Math.abs(a-b)<=e;
 T('routage','6 NM vers l\'est, vent du nord, sans courant : 60 min à 6 nds',near(R.est0,60,1.5),R.est0&&R.est0.toFixed(1)+' min',R.est0&&Math.abs(R.est0-60));
 T('routage','courant de 2 nds VERS l\'est, route vers l\'est : 45 min (8 nds fond)',near(R.estCurE,45,1.5),R.estCurE&&R.estCurE.toFixed(1)+' min',R.estCurE&&Math.abs(R.estCurE-45));
 T('routage','courant de 2 nds vers l\'est, route vers l\'ouest : 90 min (4 nds fond)',near(R.estCurW,90,2),R.estCurW&&R.estCurW.toFixed(1)+' min',R.estCurW&&Math.abs(R.estCurW-90));
 T('routage','vent du sud (arrière) plus rapide que vent du nord (debout) pour une route plein nord',R.runN!=null&&R.beatN!=null&&R.runN<R.beatN,`arrière ${R.runN&&R.runN.toFixed(0)} min · au près ${R.beatN&&R.beatN.toFixed(0)} min`);
 T('routage','angle de vent : vent de 90° cap 0 → +90 (tribord) ; cap 90 vent de 90° → 0 ; cap 270 → 180',near(R.twaStbd,90,1e-9)&&near(R.twa0,0,1e-9)&&near(R.twa180,180,1e-9),`${R.twaStbd} / ${R.twa0} / ${R.twa180}`);
 T('routage','mer debout (venant du cap) ralentit, mer de l\'arrière ne ralentit pas',R.headSea<R.noSea&&near(R.followSea,R.noSea,1e-9),`debout ${R.headSea.toFixed(2)} · arrière ${R.followSea.toFixed(2)} · sans ${R.noSea.toFixed(2)}`);
 D_('routage','ralentissement par la mer : 8 % par mètre de Hs de mer debout (Hs 3 m : '+((1-R.headSea/R.noSea)*100).toFixed(0)+' %), plafonné à 40 % — empirique, non issu d\'une polaire de résistance ajoutée (C)',null,(1-R.headSea/R.noSea)*100)}
/* ---------- profondeur Signal K : trois chemins = trois grandeurs ---------- */
{const R=await p.evaluate(()=>{cfg.src='frozen';Object.keys(T).forEach(x=>delete T[x]);delete D.depth;
  skValue('environment.depth.belowTransducer',5.0);skValue('environment.depth.belowKeel',3.2);skValue('environment.depth.belowSurface',5.4);const a=D.depth;
  skValue('environment.depth.belowTransducer',4.9);const b=D.depth;
  Object.keys(T).forEach(x=>delete T[x]);skValue('environment.depth.belowSurface',5.4);const c=D.depth;return{a,b,c}});
 T('profondeur','Signal K : « sous sonde » 5,0 puis « sous quille » 3,2 et « sous surface » 5,4 : la valeur affichée reste 5,0 (pas d\'alternance)',R.a===5.0&&R.b===4.9,JSON.stringify(R));
 T('profondeur','Signal K : « sous surface » seul est accepté',R.c===5.4,String(R.c))}

/* ---------- mouillage : portée de la chaîne, rapport de touée (Pythagore, sans caténaire) ---------- */
{const R=await p.evaluate(()=>{const C=ANCHOR.calc;return{reach:C.reach(40,5,1),ratio:C.ratio(40,5,1),chain:C.chainFor(5,5,1),short:C.reach(5,5,1),sw:C.swing({chain:40,depth:5,davit:1,bow:3,loa:12,margin:10,acc:0}),tide:C.tide({depth:5,davit:1,chain:40},2.0,-1.5,5,1.8)}});
 const h=6,rr=Math.sqrt(40*40-h*h);
 T('mouillage','portée horizontale = √(chaîne² − h²), h = profondeur + davier : 40 m, 5 m + 1 m → '+rr.toFixed(2)+' m',Math.abs(R.reach.v-rr)<1e-9,R.reach.v.toFixed(3));
 T('mouillage','rapport chaîne / hauteur d\'eau = 40 / 6 = 6,67',Math.abs(R.ratio-40/6)<1e-9,R.ratio.toFixed(3));
 T('mouillage','chaîne à filer pour 5:1 par 5 m + 1 m = 30 m',R.chain===30,String(R.chain));
 T('mouillage','chaîne plus courte que la hauteur d\'eau : pas de portée',R.short.ok===false,JSON.stringify(R.short));
 T('mouillage','rayon d\'alarme = portée + distance antenne-étrave + marge = '+(rr+3+10).toFixed(2),Math.abs(R.sw.limit-(rr+3+10))<1e-9&&Math.abs(R.sw.rStern-(rr+12))<1e-9,`${R.sw.limit.toFixed(2)} / poupe ${R.sw.rStern.toFixed(2)}`);
 T('mouillage','pleine mer +2,0 m : profondeur 7 m, chaîne nécessaire 5 × 8 = 40 m ; basse mer −1,5 m : 3,5 m',Math.abs(R.tide.high.depth-7)<1e-9&&R.tide.high.chainFor===40&&Math.abs(R.tide.low.depth-3.5)<1e-9&&Math.abs(R.tide.low.ukc-1.7)<1e-9,JSON.stringify({h:R.tide.high.depth,c:R.tide.high.chainFor,l:R.tide.low.depth,u:R.tide.low.ukc}))}

/* ---------- Open-Meteo : unités, sens des directions, heures, valeurs manquantes (réponses au format de https://open-meteo.com/en/docs et /en/docs/marine-weather-api) ---------- */
{const R=await p.evaluate(()=>{const T0=1797724800,H=k=>({time:[T0,T0+3600,T0+7200],...k});
  const a=WXSRC.parseAtm({latitude:51,longitude:3,utc_offset_seconds:0,hourly_units:{wind_speed_10m:'km/h',wind_gusts_10m:'m/s',wind_direction_10m:'°',pressure_msl:'hPa'},hourly:H({wind_speed_10m:[18.52,null,37.04],wind_gusts_10m:[10,5,null],wind_direction_10m:[270,0,90],pressure_msl:[1013.25,null,1000]})});
  const s=WXSRC.parseSea({hourly_units:{ocean_current_velocity:'km/h'},hourly:H({wave_height:[2,null,1],wave_direction:[270,270,270],ocean_current_velocity:[3.704,1.852,null],ocean_current_direction:[90,180,null]})});
  const loc=WXSRC.parseAtm({utc_offset_seconds:3600,hourly_units:{wind_speed_10m:'kn'},hourly:{time:['2026-12-20T01:00'],wind_speed_10m:[8]}});
  const N={ts:a.ts,v:Object.assign({},a.v,{temp:[10,10,10],rain:[0,0,0],cloud:[0,0,0],rh:[0,0,0],vis:null,wh:s.v.wh,wvd:s.v.wvd,wp:[null,null,null],wwh:null,wwd:null,wwp:null,sh:null,sd:null,sp:null}),at:Date.now(),asked:'auto',model:'auto',days:7,fb:'',m2:'',cmp:null,lat:51,lon:3,stepH:1};
  const w=WXSRC.toWx(N,{lat:51,lon:3});
  return{a,s,loc,step:typeof wxStep==='function'?wxStep({ts:a.ts}):null,w:{wind:w.S.wind,dir:w.S.dir,pres:w.S.pres,wh:w.S.wh}}});
 const nr=(x,y,e)=>x!=null&&Math.abs(x-y)<=e;
 T('météo','Open-Meteo : vent 18,52 km/h → 10,00 nds ; 37,04 km/h → 20,00 nds (÷ 1,852) ; manquant reste null',nr(R.a.v.ws[0],10,1e-9)&&nr(R.a.v.ws[2],20,1e-9)&&R.a.v.ws[1]===null,R.a.v.ws.join(' / '));
 T('météo','Open-Meteo : rafale 10 m/s → 19,44 nds ; manquant reste null (jamais 0)',nr(R.a.v.gust[0],19.43844,1e-6)&&R.a.v.gust[2]===null,R.a.v.gust.join(' / '));
 T('météo','Open-Meteo : direction du vent conservée « d\'où il vient » (270, 0, 90)',R.a.v.wdir.join()==='270,0,90',R.a.v.wdir.join());
 T('météo','Open-Meteo : temps unixtime (s) → ms UTC, pas d\'une heure ; heure locale ISO + décalage 3600 s → UTC',R.a.ts[1]-R.a.ts[0]===3600e3&&R.a.ts[0]===1797724800e3&&R.loc.ts[0]===Date.UTC(2026,11,20,0,0),R.a.ts.join()+' / '+R.loc.ts[0]);
 T('météo','Open-Meteo : courant 3,704 km/h → 2,00 nds (÷ 1,852), direction « vers où il porte » 90° inchangée, manquant null',nr(R.s.v.cv[0],2,1e-9)&&R.s.v.cd[0]===90&&R.s.v.cv[2]===null&&R.s.v.cd[2]===null,R.s.v.cv.join(' / '));
 T('météo','Open-Meteo : vagues null conservées jusqu\'à l\'écran (pas de 0 inventé), vent et pression identiques',R.w.wh[1]===null&&nr(R.w.wind[0],10,1e-9)&&R.w.pres[1]===null&&R.w.dir.join()==='270,0,90',JSON.stringify(R.w));
 T('météo','Open-Meteo : pas de temps détecté = 1 h (les durées se comptent en heures, pas en pas)',R.step===1,'pas = '+R.step+' h')}

};
