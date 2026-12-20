'use strict';
/* Audit des calculs : appelle les VRAIES fonctions de l'appli et compare à l'oracle indépendant (test/oracle/oracle.py → expected.json).
   Lancer : python3 test/oracle/oracle.py && NODE_PATH=$(npm root -g) node test/calc-audit.js
   Sortie : ✓ conforme · ✗ ERREUR (échoue) · ~ écart documenté (convention B / approximation C : mesuré, ne fait pas échouer). Écrit test/oracle/results.json. */
const {chromium}=require('playwright'),http=require('http'),fs=require('fs'),path=require('path');
const WWW=path.join(__dirname,'..','www'),EXP=JSON.parse(fs.readFileSync(path.join(__dirname,'oracle','expected.json'),'utf8'));
let ok=0,ko=0,doc=0;const RES={};
const T=(g,name,c,info,max)=>{if(c)ok++;else ko++;console.log((c?'✓ ':'✗ ')+g+' · '+name+(info?' — '+info:''));const r=RES[g]=RES[g]||{n:0,fail:0,max:0};r.n++;if(!c)r.fail++;if(max!=null&&isFinite(max))r.max=Math.max(r.max,max)};
const D_=(g,name,info,max)=>{doc++;console.log('~ '+g+' · '+name+(info?' — '+info:''));const r=RES[g]=RES[g]||{n:0,fail:0,max:0};r.n++;if(max!=null&&isFinite(max))r.max=Math.max(r.max,max)};
const dA=(a,b)=>((a-b+540)%360)-180;
const SRC_TXT=fs.readFileSync(path.join(WWW,'index.html'),'utf8').split('\n');
/* extrait des lignes réelles du code de l'appli (fonctions internes à un module) : de la ligne commençant par a jusqu'à celle commençant par b (incluse) */
const lines=(a,b)=>{const i=SRC_TXT.findIndex(l=>l.startsWith(a));if(i<0)throw new Error('ancre introuvable : '+a);let j=i;if(b){j=SRC_TXT.findIndex((l,k)=>k>=i&&l.startsWith(b));if(j<0)throw new Error('ancre introuvable : '+b)}return SRC_TXT.slice(i,j+1).join('\n')};
(async()=>{
const srv=http.createServer((q,r)=>{const f=path.join(WWW,q.url==='/'?'index.html':q.url.split('?')[0]);if(!fs.existsSync(f)){r.statusCode=404;return r.end()}r.end(fs.readFileSync(f))});
await new Promise(r=>srv.listen(0,'127.0.0.1',r));const U='http://127.0.0.1:'+srv.address().port+'/';
const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});
const c=await b.newContext({viewport:{width:1000,height:800},serviceWorkers:'block'});
await c.addInitScript(()=>{localStorage.setItem('cfg',JSON.stringify({src:'demo',lang:'fr',noGo:40}));localStorage.setItem('ackResp','1');localStorage.setItem('piInit','1')});
const p=await c.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.goto(U);await p.waitForTimeout(2500);
await p.evaluate(()=>{cfg.src='frozen'});   // plus de simulation : les valeurs posées ne sont pas écrasées

/* ---------- 1. vent vrai ---------- */
{const R=await p.evaluate(cases=>cases.map(k=>{
  Object.keys(T).forEach(x=>delete T[x]);delete SRC.tws;delete SRC.twa;delete D.tws;delete D.twa;delete D.twRef;
  cfg.windRef=k.in.ref;const now=NOW();
  D.aws=k.in.aws;T.aws=now;D.awa=k.in.awa;T.awa=now;if(k.in.stw!=null){D.stw=k.in.stw;T.stw=now}if(k.in.sog!=null){D.sog=k.in.sog;T.sog=now}
  computeTrueWind();return{tws:T.tws?D.tws:null,twa:T.twa?D.twa:null,ref:D.twRef||null}}),EXP.truewind);
 let mx=0;EXP.truewind.forEach((k,i)=>{const r=R[i],e=k.exp,nm=`aws ${k.in.aws} awa ${k.in.awa} stw ${k.in.stw} sog ${k.in.sog} réf ${k.in.ref}`;
  if(e==null){T('truewind','sans vitesse utilisable : pas de vent vrai ('+nm+')',r.tws==null,'obtenu tws='+(r.tws&&r.tws.toFixed(2))+' réf '+r.ref);return}
  const dt=Math.abs(r.tws-e.tws),da=Math.abs(dA(r.twa,e.twa));mx=Math.max(mx,dt,da/10);
  T('truewind',nm,dt<1e-3&&da<1e-2&&r.ref===e.ref,`tws ${r.tws&&r.tws.toFixed(3)} (att. ${e.tws.toFixed(3)}) twa ${r.twa&&r.twa.toFixed(2)} (att. ${e.twa.toFixed(2)}) réf ${r.ref}`,Math.max(dt,da))})}

/* ---------- 2. géodésie ---------- */
{const R=await p.evaluate(cs=>cs.map(k=>({h:hav({lat:k.a[0],lon:k.a[1]},{lat:k.b[0],lon:k.b[1]}),b:bearing({lat:k.a[0],lon:k.a[1]},{lat:k.b[0],lon:k.b[1]})})),EXP.geo);
 let mh=0,mb=0,mv=0;EXP.geo.forEach((k,i)=>{const r=R[i],dh=Math.abs(r.h-k.hav),db=k.brg==null?0:Math.abs(dA(r.b,k.brg));mh=Math.max(mh,dh);mb=Math.max(mb,db);
  if(k.vinc>1)mv=Math.max(mv,Math.abs(r.h-k.vinc)/k.vinc);
  T('geo',`${k.a}→${k.b}`,dh<1e-6&&db<1e-4,`hav ${r.h.toFixed(4)} NM (att. ${k.hav.toFixed(4)}) relèvement ${r.b.toFixed(3)}° (att. ${k.brg&&k.brg.toFixed(3)})`,dh)});
 D_('geo','sphère (R = 3440,065 NM) contre ellipsoïde WGS84 (Vincenty) : écart relatif maximal '+(mv*100).toFixed(2)+' % (C : attendu ≤ 0,5 %)',null,mv*100)}

/* ---------- 3. écart de route ---------- */
{const R=await p.evaluate(cs=>cs.map(k=>crossTrack({lat:k.A[0],lon:k.A[1]},{lat:k.B[0],lon:k.B[1]},{lat:k.P[0],lon:k.P[1]})),EXP.xte);
 EXP.xte.forEach((k,i)=>{const e=Math.abs(R[i]-k.exp);const tol=0.01+0.005*k.leg;T('xte',`${k.A}→${k.B} pt ${k.P}`,e<tol&&(Math.abs(k.exp)<0.1||Math.sign(R[i])===Math.sign(k.exp)),`${R[i].toFixed(4)} NM (att. ${k.exp.toFixed(4)}, + = à droite)`,e)})}

/* ---------- 4. CPA / TCPA ---------- */
{const R=await p.evaluate(cs=>cs.map(k=>{Object.keys(T).forEach(x=>delete T[x]);const n=NOW();
  D.lat=k.own[0];D.lon=k.own[1];D.sog=k.own[2];D.cog=k.own[3];['lat','lon','sog','cog'].forEach(x=>T[x]=n);
  const a={mmsi:'1',lat:k.tgt[0],lon:k.tgt[1],sog:k.tgt[2],cog:k.tgt[3],seen:n};return aisCalc(a)}),EXP.ais);
 EXP.ais.forEach((k,i)=>{const r=R[i],par=k.rel<0.1;
  const dOk=Math.abs(r.dist-k.dist)<0.01&&Math.abs(dA(r.brg,k.brg))<0.2;
  let cOk,info;
  if(par||k.tcpa<=0.01&&k.cpa>=k.dist-1e-6){cOk=r.tcpa==null;info='pas de rapprochement : app tcpa='+(r.tcpa==null?'null':r.tcpa.toFixed(2))}
  else{cOk=r.tcpa!=null&&Math.abs(r.cpa-k.cpa)<0.01&&Math.abs(r.tcpa-k.tcpa)<0.1;info=`CPA ${r.cpa.toFixed(3)} (att. ${k.cpa.toFixed(3)}) TCPA ${r.tcpa==null?'null':r.tcpa.toFixed(2)} (att. ${k.tcpa.toFixed(2)})`}
  T('ais',k.name,dOk&&cOk,info,r.tcpa!=null?Math.abs(r.cpa-k.cpa):0)});
 // cible dont la route est inconnue (COG « non disponible » = null) mais qui avance : le CPA ne doit pas être calculé comme si elle allait plein nord
 const U1=await p.evaluate(()=>{Object.keys(T).forEach(x=>delete T[x]);const n=NOW();D.lat=48;D.lon=-5;D.sog=6;D.cog=90;['lat','lon','sog','cog'].forEach(x=>T[x]=n);
  return aisCalc({mmsi:'2',lat:47.95,lon:-4.9,sog:10,cog:null,seen:n})});
 T('ais','cible en mouvement sans route (COG indisponible) : pas de CPA inventé',U1.tcpa==null&&!U1.danger,'obtenu cpa='+U1.cpa.toFixed(2)+' tcpa='+(U1.tcpa==null?'null':U1.tcpa.toFixed(1)))}

/* ---------- 5. polaire ---------- */
{const R=await p.evaluate(o=>o.cases.map(k=>polarSpeed(o.P,k.tws,k.twa)),EXP.polar);let mx=0;
 EXP.polar.cases.forEach((k,i)=>{const e=Math.abs(R[i]-k.exp);mx=Math.max(mx,e);T('polar',`tws ${k.tws} twa ${k.twa}`,e<1e-9,`${R[i].toFixed(4)} (att. ${k.exp.toFixed(4)})`,e)})}

/* ---------- 6. conversions d'unités ---------- */
{const U=EXP.units,CODE=lines('const DIM={','function cvI')+'\n'+'const BFT=[1,4,7,11,17,22,28,34,41,48,56,64];'+lines('const bftOf');
 await p.evaluate(code=>{window.__U=new Function('fin',code+';return{cv,cvI,bftOf,DIM}')(v=>typeof v==='number'&&isFinite(v))},CODE);
 const R=await p.evaluate(()=>({kmh:__U.cv(1,'speed','km/h'),ms:__U.cv(1,'speed','m/s'),mph:__U.cv(1,'speed','mph'),ft:__U.cv(1,'len','ft'),fm:__U.cv(1,'len','fm'),inhg:__U.cv(1,'press','inHg'),mmhg:__U.cv(1,'press','mmHg'),kpa:__U.cv(1,'press','kPa'),psi:__U.cv(1,'bar','psi'),gal:__U.cv(1,'vol','gal'),mkm:__U.cv(1,'dist','km'),mm:__U.cv(1,'dist','m'),f:__U.cv(100,'temp','°F'),k:__U.cv(0,'temp','K'),ms2kn:MS2KN,back:__U.cvI(__U.cv(7.3,'speed','m/s'),'speed','m/s')}));
 const rel=(a,b)=>Math.abs(a-b)/b;
 [['kn → km/h',R.kmh,U.kn_kmh],['kn → m/s',R.ms,U.kn_ms],['kn → mph',R.mph,U.kn_mph],['m → ft',R.ft,U.m_ft],['m → brasse',R.fm,U.m_fm],['hPa → inHg',R.inhg,U.hPa_inHg],['hPa → mmHg',R.mmhg,U.hPa_mmHg],['hPa → kPa',R.kpa,U.hPa_kPa],['bar → psi',R.psi,U.bar_psi],['L → gal US',R.gal,U.L_gal],['NM → km',R.mkm,1.852],['NM → m',R.mm,1852],['m/s → kn (MS2KN)',R.ms2kn,U.ms_kn]].forEach(([n,a,e])=>T('units',n,rel(a,e)<2e-5,a+' (att. '+e.toFixed(6)+')',rel(a,e)*100));
 T('units','100 °C → °F',Math.abs(R.f-212)<1e-9&&Math.abs(R.k-273.15)<1e-9,'');T('units','aller-retour',Math.abs(R.back-7.3)<1e-9,'')}

/* ---------- 7. point de rosée ---------- */
{const R=await p.evaluate(cs=>cs.map(k=>CLIMAT.dew(k.t,k.rh)),EXP.dew);let mx=0;
 EXP.dew.forEach((k,i)=>{const e=Math.abs(R[i]-k.exp);mx=Math.max(mx,e);T('dew',`T ${k.t} °C HR ${k.rh} %`,e<0.05,`${R[i].toFixed(2)} °C (att. ${k.exp.toFixed(2)})`,e)});
 const r2=await p.evaluate(()=>[CLIMAT.dew(20,50),CLIMAT.dew(25,60),CLIMAT.dew(20,0),CLIMAT.dew(20,101),CLIMAT.dew(null,50)]);
 T('dew','valeurs de table 20 °C/50 % ≈ 9,3 et 25/60 ≈ 16,7',Math.abs(r2[0]-9.3)<0.1&&Math.abs(r2[1]-16.7)<0.1,r2.slice(0,2).map(x=>x.toFixed(2)).join(' / '));
 T('dew','HR 0, HR > 100, valeur absente : null',r2[2]==null&&r2[3]==null&&r2[4]==null,'')}

/* ---------- 8. Beaufort et état de la mer ---------- */
{await p.evaluate(code=>{window.__B=new Function(code+';return{bftOf}')()},'const BFT=[1,4,7,11,17,22,28,34,41,48,56,64];'+lines('const bftOf'));
 const R=await p.evaluate(cs=>cs.map(k=>[__B.bftOf(k.k),bft(k.k),wlBft(k.k)]),EXP.bft);
 EXP.bft.forEach((k,i)=>T('bft',`${k.k} nds → force ${k.exp}`,R[i][0]===k.exp&&R[i][1]===k.exp&&R[i][2]===k.exp,'obtenu '+R[i].join('/')));
 const L=await p.evaluate(cs=>cs.map(k=>dgl(k.h)),EXP.douglas);
 EXP.douglas.forEach((k,i)=>T('douglas',`Hs ${k.h} m → code ${k.exp} « ${k.fr} »`,L[i]===k.fr,'obtenu « '+L[i]+' »'))}

/* ---------- 9. formats de position ---------- */
{const R=await p.evaluate(cs=>cs.map(k=>({f:fmtPos(k.lat,k.lon),m:dm(k.lat,'N','S',2)+' | '+dm(k.lon,'E','O',3)})),EXP.pos);
 const fmt=(q,w,dec)=>String(q[0]).padStart(w,'0')+'° '+q[1].toFixed(dec).padStart(dec+3,'0')+"'";
 EXP.pos.forEach((k,i)=>{const r=R[i];
  const lat=(k.lat>=0?'N':'S'),lon=(k.lon>=0?'E':'W');
  const eF=k.la[0]+'° '+k.la[1].toFixed(3)+"' "+lat+'  '+k.lo[0]+'° '+k.lo[1].toFixed(3)+"' "+lon;
  const eM=fmt(k.la,2,3)+' '+lat+' | '+fmt(k.lo,3,3)+' '+(k.lon>=0?'E':'O');
  T('pos',`fmtPos ${k.lat}, ${k.lon}`,r.f===eF,`« ${r.f} » (att. « ${eF} »)`);
  T('pos',`dm (MOB) ${k.lat}, ${k.lon}`,r.m===eM,`« ${r.m} » (att. « ${eM} »)`)})}

/* ---------- 10. courant mesuré (laylines : vecteur fond − vecteur surface) ---------- */
{const R=await p.evaluate(cs=>cs.map(k=>{Object.keys(T).forEach(x=>delete T[x]);LAY.buf.length=0;cfg.layLee=0;const n=NOW();
  Object.assign(D,{tws:10,twa:60,hdg:k.hdg,cog:k.cog,sog:k.sog,stw:k.stw,lat:48,lon:-5});['tws','twa','hdg','cog','sog','stw','lat','lon'].forEach(x=>T[x]=n);layFeed();
  const o=LAY.buf[LAY.buf.length-1];return o?{x:o.cx,y:o.cy}:null}),EXP.current);
 EXP.current.forEach((k,i)=>{const r=R[i],e=r?Math.hypot(r.x-k.cx,r.y-k.cy):9;T('courant',`cog ${k.cog} sog ${k.sog} cap ${k.hdg} stw ${k.stw}`,e<1e-6,r?`(${r.x.toFixed(3)} ; ${r.y.toFixed(3)}) att. (${k.cx.toFixed(3)} ; ${k.cy.toFixed(3)})`:'aucun échantillon',e)})}

if(globalThis.__EXTRA)await globalThis.__EXTRA(p,T,D_,EXP,RES);
const extra=process.env.CALC_EXTRA?require(path.resolve(process.env.CALC_EXTRA)):null;
for(const f of fs.readdirSync(__dirname).filter(x=>/^calc-audit-(?!pilot).*\.js$/.test(x)).sort())await require('./'+f)({p,c,U,T,D_:D_,EXP,RES,fs,path,dA});
T('page','aucune erreur JavaScript',errs.length===0,errs.slice(0,3).join(' | '));
console.log(`\n${ok} conformes · ${ko} en erreur · ${doc} écarts documentés (B/C)`);
fs.writeFileSync(path.join(__dirname,'oracle','results.json'),JSON.stringify({ok,ko,doc,groups:RES},null,1));
await b.close();srv.close();process.exit(ko?1:0)})();
