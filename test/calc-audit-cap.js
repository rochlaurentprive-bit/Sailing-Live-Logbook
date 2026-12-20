'use strict';
/* Lot « référence du cap » : WMM2025 (valeurs officielles NOAA + oracle indépendant), décodage PGN 127250 / 127258 octet par octet,
   matrice type de cap reçu × source de déclinaison × affichage (°V / °M), TWD, courant mesuré, laylines, MOB, ancre, cohérence entre écrans, anciens trajets, 5 langues. */
module.exports=async({p,c,U,T,D_,EXP,RES,fs,path,dA})=>{
const CAP=EXP.cap,FIX=path.join(__dirname,'fixtures');
const near=(a,b,e)=>a!=null&&b!=null&&Math.abs(a-b)<=e;

/* ---------- WMM2025 : valeurs de test officielles (NOAA NCEI, WMM2025_TEST_VALUES.txt) ---------- */
{const rows=fs.readFileSync(path.join(FIX,'wmm2025-testvalues.csv'),'utf8').split('\n').filter(l=>l&&l[0]!=='#').map(l=>l.split(',').map(Number));
 const R=await p.evaluate(rows=>rows.map(r=>WMM.field(r[2],r[3],r[1],r[0])),rows);
 let bad=[],mx=0;rows.forEach((r,i)=>{const f=R[i],e=[['X',r[4],0.06],['Y',r[5],0.06],['Z',r[6],0.06],['H',r[7],0.06],['F',r[8],0.06],['I',r[9],0.011],['D',r[10],0.011]];
  e.forEach(([k,v,tol])=>{const d=Math.abs(f[k]-v);mx=Math.max(mx,k==='D'?d:0);if(d>tol)bad.push(`${r[0]} ${r[1]} km ${r[2]},${r[3]} ${k} ${f[k].toFixed(3)} ≠ ${v}`)})});
 T('wmm','12 lignes officielles WMM2025 (2 époques × 2 hauteurs × 3 lieux) : X Y Z H F à 0,06 nT, inclinaison et déclinaison à 0,011° (arrondi du fichier officiel)',bad.length===0,bad.slice(0,3).join(' ; '),mx);
 T('wmm','déclinaison à 0,01° près sur les 12 lignes officielles',rows.every((r,i)=>Math.abs(R[i].D-r[10])<=0.01),'écart max '+mx.toFixed(4)+'°');
 const O=CAP.wmm,R2=await p.evaluate(O=>O.map(o=>WMM.field(o.lat,o.lon,o.h,o.yr)),O);let m2=0;
 O.forEach((o,i)=>{const r=R2[i],dd=Math.abs(r.D-o.D),dx=Math.max(Math.abs(r.X-o.X),Math.abs(r.Y-o.Y),Math.abs(r.Z-o.Z));m2=Math.max(m2,dd);
  T('wmm',`oracle indépendant (potentiel + différences finies) ${o.lat},${o.lon} an ${o.yr.toFixed(2)} : déclinaison ${o.D.toFixed(3)}°`,dd<2e-3&&dx<0.1&&Math.abs(r.I-o.I)<2e-3,`app ${r.D.toFixed(4)}° att. ${o.D.toFixed(4)}° · écart X/Y/Z ${dx.toFixed(3)} nT`,dd)});
 const V=await p.evaluate(()=>[WMM.decl(48.4,-4.5,Date.UTC(2026,5,15,12)),WMM.decl(48.4,-4.5,Date.UTC(2024,5,1)),WMM.decl(48.4,-4.5,Date.UTC(2030,0,1)),WMM.decl(48.4,-4.5,Date.UTC(2031,5,1)),WMM.decl(48.4,-4.5,Date.UTC(2025,0,1))]);
 T('wmm','validité : 2026 valide ; 2024 et 2031 extrapolés ; 1/1/2025 valide ; 1/1/2030 extrapolé (fin exclue)',V[0].valid&&!V[1].valid&&V[1].extrap&&!V[3].valid&&V[4].valid&&V[2].extrap,V.map(v=>v.year.toFixed(2)+':'+(v.valid?'ok':'extrap')).join(' '))}

/* ---------- décodage PGN 127250 « Vessel Heading » octet par octet ---------- */
const SRCN='n2k';
async function rx(pgn,bytes){return p.evaluate(([pgn,b])=>{HR.rx={};HR.raw=null;n2kPgn(pgn,b);const r=HR.rx.n2k||{};return{M:r.M||null,T:r.T||null,U:r.U||null,V:r.V||null,DV:r.DV||null,lbl:HR.lbl}},[pgn,bytes])}
for(const k of CAP.p127250){const r=await rx(127250,k.bytes);
 const got=k.ref===1?r.M:k.ref===0?r.T:r.U,okH=k.hd==null||k.ref===2?(r.M==null&&r.T==null&&r.U==null):(got&&near(got.v,k.hd,1e-9)&&(k.ref===0?!r.M&&!r.U:k.ref===1?!r.T&&!r.U:!r.T&&!r.M)),
  okV=k.var==null?r.V==null:(r.V&&near(r.V.v,k.var,1e-9)),okD=k.dev==null?r.DV==null:(r.DV&&near(r.DV.v,k.dev,1e-9));
 T('pgn127250',`${k.name} — octets ${k.bytes.map(x=>x.toString(16).padStart(2,'0')).join(' ')}`,okH&&okV&&okD&&r.lbl==='sk',`cap ${got?got.v.toFixed(5):(k.ref===2?'ignoré':'null')}° (att. ${k.hd==null?'n/d':k.hd.toFixed(5)}°) variation ${r.V?r.V.v.toFixed(4):'null'} (att. ${k.var==null?'n/d':k.var.toFixed(4)}) déviation ${r.DV?r.DV.v.toFixed(4):'null'} (att. ${k.dev==null?'n/d':k.dev.toFixed(4)})`)}
for(const k of CAP.p127258){const r=await rx(127258,k.bytes);
 T('pgn127258',`${k.name} — octets ${k.bytes.map(x=>x.toString(16).padStart(2,'0')).join(' ')}`,k.var==null?r.V==null:(r.V&&near(r.V.v,k.var,1e-9)&&r.V.ms===k.src&&r.V.age===k.age_days*86400000),`variation ${r.V?r.V.v.toFixed(5):'null'}° (att. ${k.var==null?'n/d':k.var.toFixed(5)}) source « ${r.V&&r.V.ms} » (att. « ${k.src} »)`)}
{// COG : octet 1 bits 0-1 = référence (0 vrai, 1 magnétique, 2 erreur, 3 n/d → vrai) ; trame 129026 : SID, réf, COG u16 1e-4 rad, SOG u16 0,01 m/s
 const cases=[[0,0],[1,1],[2,2],[3,0]],R=await p.evaluate(cs=>cs.map(([ref])=>{Object.keys(T).forEach(x=>delete T[x]);delete D.cog;HR.rx={};cfg.decSrc='man';cfg.decMan=2;cfg.hdgDamp=false;
  const cog=Math.round(1.0*1e4),b=[1,0xFC|ref,cog&255,cog>>8,100,0,255,255];n2kPgn(129026,b);return{cog:T.cog?D.cog:null,sog:T.sog?D.sog:null}}),cases);
 const base=1.0*180/Math.PI;
 [[0,'vrai',base],[1,'magnétique (+2° de déclinaison saisie)',base+2],[2,'erreur : ignoré',null],[3,'non disponible : traité comme vrai',base]].forEach(([ref,nm,ex],i)=>{const r=R[i];
  T('pgn129026',`COG, référence ${ref} ${nm}`,ex==null?r.cog==null:near(r.cog,ex,1e-6),`obtenu ${r.cog==null?'null':r.cog.toFixed(4)}° att. ${ex==null?'ignoré':ex.toFixed(4)}°`);
  T('pgn129026',`SOG décodé quelle que soit la référence (réf ${ref})`,near(r.sog,1*1.943844,1e-6),'obtenu '+(r.sog&&r.sog.toFixed(4)))})}
{// vent 130306 : référence 0 / 1 = direction (vrai / magnétique), 2 apparent, 3 « True (boat referenced) », 4 « True (water referenced) »
 const R=await p.evaluate(()=>{const out=[];cfg.decSrc='man';cfg.decMan=-3;cfg.windRef='auto';
  const mk=ref=>{Object.keys(T).forEach(x=>{if(['tws','twa','awa','aws','twd'].includes(x))delete T[x]});delete D.twRef;const s=Math.round(5.14*100),a=Math.round(1.0*1e4);n2kPgn(130306,[1,s&255,s>>8,a&255,a>>8,0xF8|ref,255,255]);return{tws:T.tws?D.tws:null,twa:T.twa?D.twa:null,twd:T.twd?D.twd:null,aws:T.aws?D.aws:null,awa:T.awa?D.awa:null,ref:D.twRef||null}};
  [0,1,2,3,4].forEach(r=>out.push(mk(r)));return out}),a=1.0*180/Math.PI;
 T('pgn130306','réf 0 (vrai, nord) : direction du vent vrai = angle ; pas d\'angle relatif',near(R[0].twd,a,1e-6)&&R[0].twa==null,JSON.stringify(R[0]));
 T('pgn130306','réf 1 (magnétique) : direction vraie = angle + déclinaison (−3° saisie)',near(R[1].twd,a-3,1e-6)&&R[1].twa==null,JSON.stringify(R[1]));
 T('pgn130306','réf 2 (apparent) : AWS / AWA, pas de vent vrai direct',R[2].awa!=null&&R[2].aws!=null&&R[2].twd==null,JSON.stringify(R[2]));
 T('pgn130306','réf 3 « True (boat referenced) » : angle vrai relatif au bateau (même traitement que la bibliothèque de référence Signal K n2k-signalk 4.7.0) ; réf 4 idem',R[3].twa!=null&&near(R[3].twa,a,1e-6)&&R[4].twa!=null&&near(R[4].twa,a,1e-6),`réf3 ${R[3].twa&&R[3].twa.toFixed(3)} réf4 ${R[4].twa&&R[4].twa.toFixed(3)} (référence « ${R[3].ref} » / « ${R[4].ref} »)`)}

/* ---------- matrice : type de cap reçu × source de déclinaison × affichage ---------- */
{const M=CAP.matrix;
 const R=await p.evaluate(M=>{const out=[];CLK.v=M.t0;CLK.base=Date.now();CLK.k=0;cfg.src='frozen';cfg.hdgDamp=false;
  for(const k of M.cases){
   HR.rx={};HR.raw=null;HR.dk=null;WMC={k:'',r:null};Object.keys(T).forEach(x=>delete T[x]);['hdg','hdgMag','hdgUnc','twd','tws','twa'].forEach(x=>delete D[x]);
   D.lat=48.4;D.lon=-4.5;T.lat=T.lon=NOW();localStorage.setItem('lastPos',JSON.stringify({lat:48.4,lon:-4.5}));
   cfg.hdgType=k.opt;cfg.decSrc=k.ds==='none'?'man':k.ds;cfg.decMan=k.ds==='man'?M.dec.man:'';cfg.dispRef=k.disp;
   skValue('navigation.magneticVariation',M.dec.net*Math.PI/180);
   skValue(k.msg==='T'?'navigation.headingTrue':'navigation.headingMagnetic',k.raw*Math.PI/180);
   D.twa=40;T.twa=NOW();D.tws=12;T.tws=NOW();
   const tw=BOARDS.MEAS.twd.get();
   out.push({hdg:T.hdg?D.hdg:null,unc:!!D.hdgUnc,txt:aT(D.hdg,{hdg:true}),twd:tw,twdTxt:aT(tw,{hdg:true}),head:ANCHOR.headA()})}
  return out},M);
 let bad=[],n=0;M.cases.forEach((k,i)=>{const r=R[i];n++;
  const ok=near(r.hdg,k.tru,1e-6)&&r.unc===k.unc&&r.txt===k.txt&&near(r.twd,k.twd,1e-6)&&r.twdTxt===k.twdTxt&&near(r.head,k.tru,1e-6);
  if(!ok)bad.push(`cap ${k.raw} étiq.${k.msg} opt ${k.opt} déc ${k.ds} aff ${k.disp} : « ${r.txt} » (att. « ${k.txt} »), TWD « ${r.twdTxt} » (att. « ${k.twdTxt} »), cap vrai ${r.hdg&&r.hdg.toFixed(3)} (att. ${k.tru.toFixed(3)})`)});
 T('cap-matrice',`${n} combinaisons (4 caps × étiquette T/M × réglage auto/M/T × déclinaison réseau/modèle/saisie/inconnue × affichage °V/°M) : cap vrai, cap affiché, TWD affichée, cap d'ancrage`,bad.length===0,bad.slice(0,3).join(' | '))}

/* ---------- ordre de priorité Automatique, déclinaison est / ouest, passage 0° / 360° ---------- */
{const R=await p.evaluate(M=>{const o={};CLK.v=M.t0;CLK.base=Date.now();CLK.k=0;cfg.src='frozen';cfg.hdgDamp=false;cfg.decMan=-3.4;cfg.decSrc='auto';cfg.dispRef='V';cfg.hdgType='auto';
  const reset=()=>{HR.rx={};HR.raw=null;HR.dk=null;WMC={k:'',r:null};Object.keys(T).forEach(x=>delete T[x]);D.lat=48.4;D.lon=-4.5;T.lat=T.lon=NOW()};
  reset();o.auto_model=decl();                                    // pas de réseau : modèle
  skValue('navigation.magneticVariation',2.3*Math.PI/180);o.auto_net=decl();   // réseau frais et plausible : prioritaire
  HR.rx.sk.V.t=NOW()-700000;o.net_old=decl();                      // réseau périmé (> 10 min) : retour au modèle
  HR.rx.sk.V.t=NOW();skValue('navigation.magneticVariation',40*Math.PI/180);o.net_bad=decl();   // 40° : écart > 15° avec le modèle : rejetée
  reset();delete localStorage.lastPos;D.lat=null;D.lon=null;delete T.lat;delete T.lon;o.nopos=decl();   // ni position, ni réseau : saisie manuelle
  cfg.decMan='';o.none=decl();
  reset();cfg.decMan=-3.4;cfg.decSrc='net';o.forcedNet=decl();cfg.decSrc='manual';
  // passage 0° / 360° et est / ouest
  reset();cfg.decSrc='man';cfg.hdgType='M';const seq=[];
  for(const [dec,raw] of [[2.3,359],[2.3,357],[-3.4,2],[-3.4,0],[0,0],[-179,10],[12,355]]){cfg.decMan=dec;HR.rx={};HR.raw=null;skValue('navigation.headingMagnetic',raw*Math.PI/180);cfg.dispRef='V';const v=aT(D.hdg,{hdg:true});cfg.dispRef='M';seq.push([dec,raw,D.hdg,v,aT(D.hdg,{hdg:true})])}
  o.seq=seq;cfg.dispRef='V';return o},CAP.matrix);
 T('declinaison','Automatique sans réseau : modèle WMM2025 (position connue)',R.auto_model.src==='model'&&near(R.auto_model.v,CAP.matrix.dec.model,1e-3),`src ${R.auto_model.src} ${R.auto_model.v&&R.auto_model.v.toFixed(3)}° att. ${CAP.matrix.dec.model.toFixed(3)}°`);
 T('declinaison','Automatique avec déclinaison réseau fraîche et plausible : réseau prioritaire (+2,3° E)',R.auto_net.src==='net'&&near(R.auto_net.v,2.3,1e-9),JSON.stringify(R.auto_net));
 T('declinaison','réseau périmé (plus de 10 min) : retour au modèle',R.net_old.src==='model',R.net_old.src);
 T('declinaison','réseau implausible (écart > 15° avec le modèle) : rejeté, modèle utilisé',R.net_bad.src==='model',R.net_bad.src);
 T('declinaison','sans position ni réseau : saisie manuelle (−3,4° W)',R.nopos.src==='man'&&near(R.nopos.v,-3.4,1e-9),JSON.stringify(R.nopos));
 T('declinaison','sans position, réseau ni saisie : inconnue (v = null, motif donné)',R.none.v==null&&R.none.src==null&&!!R.none.why,JSON.stringify(R.none));
 T('declinaison','réglage « Réseau » sans réseau : inconnue, pas de repli silencieux',R.forcedNet.v==null,JSON.stringify(R.forcedNet));
 const exp=[[2.3,359,1.3,'001°V','359°M'],[2.3,357,359.3,'359°V','357°M'],[-3.4,2,358.6,'359°V','002°M'],[-3.4,0,356.6,'357°V','000°M'],[0,0,0,'000°V','000°M'],[-179,10,191,'191°V','010°M'],[12,355,7,'007°V','355°M']];
 exp.forEach((e,i)=>{const r=R.seq[i];T('declinaison',`passage 0°/360° : magnétique ${e[1]}° ${e[0]>=0?'E':'W'}${Math.abs(e[0])}° → vrai ${e[2]}°`,near(r[2],e[2],1e-6)&&r[3]===e[3]&&r[4]===e[4],`vrai ${r[2].toFixed(3)} affiché « ${r[3]} » / « ${r[4]} » (att. « ${e[3]} » / « ${e[4]} »)`)})}

/* ---------- courant mesuré, laylines, MOB : mêmes valeurs quelle que soit la référence d'affichage ---------- */
{const R=await p.evaluate(M=>{const out=[];CLK.v=M.t0;CLK.base=Date.now();CLK.k=0;cfg.src='frozen';cfg.hdgDamp=false;cfg.layLee=0;
  for(const k of [{msg:'M',dec:2.3},{msg:'M',dec:-3.4},{msg:'T',dec:2.3}]){for(const disp of ['V','M']){
   HR.rx={};HR.raw=null;HR.dk=null;WMC={k:'',r:null};Object.keys(T).forEach(x=>delete T[x]);LAY.buf.length=0;
   D.lat=48.4;D.lon=-4.5;T.lat=T.lon=NOW();cfg.decSrc='man';cfg.decMan=k.dec;cfg.hdgType='auto';cfg.dispRef=disp;
   skValue(k.msg==='T'?'navigation.headingTrue':'navigation.headingMagnetic',100*Math.PI/180);
   D.tws=10;D.twa=50;D.cog=105;D.sog=6.5;D.stw=6;['tws','twa','cog','sog','stw'].forEach(x=>T[x]=NOW());layFeed();
   const o=LAY.buf[LAY.buf.length-1],L=layNow();
   // MOB : point à 0,1° N et 0,2° E du bateau
   MOB={active:true,lat:48.5,lon:-4.3,t:NOW()};try{mobUpd()}catch(e){}
   out.push({k,disp,cx:o.cx,cy:o.cy,lay:L?{twd:L.twd,sh:L.own.s.hdg,ph:L.own.p.hdg}:null,mob:document.querySelector('#mobBrg')?document.querySelector('#mobBrg').textContent:null,hdg:D.hdg})}}
  MOB=null;cfg.dispRef='V';return out},CAP.matrix);
 const B=CAP.bearing.brg;
 R.forEach(r=>{const tru=r.k.msg==='T'?100:100+r.k.dec,cx=6.5*Math.sin(105*Math.PI/180)-6*Math.sin(tru*Math.PI/180),cy=6.5*Math.cos(105*Math.PI/180)-6*Math.cos(tru*Math.PI/180),twd=((tru+50)%360+360)%360;
  const nm=`cap reçu ${r.k.msg==='T'?'vrai':'magnétique'} 100°, déclinaison ${r.k.dec}°, affichage °${r.disp}`;
  T('cap-courant',`courant mesuré (vecteur fond − surface) — ${nm}`,near(r.cx,cx,1e-9)&&near(r.cy,cy,1e-9),`(${r.cx.toFixed(4)} ; ${r.cy.toFixed(4)}) att. (${cx.toFixed(4)} ; ${cy.toFixed(4)})`);
  T('cap-laylines',`laylines : TWD vraie et caps des deux bords — ${nm}`,r.lay&&near(Math.abs(dA(r.lay.twd,twd)),0,1e-6),r.lay?`TWD ${r.lay.twd.toFixed(3)}° att. ${twd.toFixed(3)}°`:'pas de layline');
  const expM=r.disp==='M'?(((B-(r.k.dec))%360+360)%360):B,sfx=r.disp==='M'?'°M':'°V';
  T('cap-mob',`relèvement MOB affiché dans la bonne référence — ${nm}`,r.mob&&r.mob.indexOf(String(Math.round(expM)%360).padStart(3,'0')+sfx)>=0,`« ${r.mob} » att. ${String(Math.round(expM)%360).padStart(3,'0')}${sfx}`)})}

/* ---------- cohérence : la même grandeur, même valeur et même suffixe sur tous les écrans ---------- */
{const R=await p.evaluate(M=>{const res=[];CLK.v=M.t0;CLK.base=Date.now();CLK.k=0;cfg.src='frozen';cfg.hdgDamp=false;
  for(const disp of ['V','M']){
   HR.rx={};HR.raw=null;HR.dk=null;WMC={k:'',r:null};Object.keys(T).forEach(x=>delete T[x]);
   D.lat=48.4;D.lon=-4.5;T.lat=T.lon=NOW();cfg.decSrc='man';cfg.decMan=2.3;cfg.hdgType='auto';cfg.dispRef=disp;
   skValue('navigation.headingMagnetic',200*Math.PI/180);D.cog=203;D.sog=5;T.cog=T.sog=NOW();D.twa=-35;D.tws=11;T.twa=T.tws=NOW();
   const root=document.createElement('div');document.body.appendChild(root);const upd=mkCompass(root);upd();
   const dial=root.querySelector('.hd').textContent,dialCog=root.querySelector('.cd').textContent,tip=root.getAttribute('title')||'';
   const dash={hdg:DASH.KEYS.hdg.f().join('')},chip=String(noteChips({hdg:D.hdg,cog:D.cog,twd:BOARDS.MEAS.twd.get(),tws:11,hr:'T',dec:2.3}));
   const logv=logViz('cog',{cog:D.cog,hdg:D.hdg,hr:'T',dec:2.3},{sog:8});
   res.push({disp,dial,dialCog,tip,dash,chip,logv,text:aT(D.hdg),cog:aT(D.cog)});root.remove()}
  return res},CAP.matrix);
 // vrai = magnétique 200° + 2,3° = 202,3° → °V : 202 ; °M : 200 ; COG vrai 203° → °M : 201 (203 − 2,3 = 200,7)
 const e={V:{h:'202°V',c:'203°V'},M:{h:'200°M',c:'201°M'}};
 R.forEach(r=>{const x=e[r.disp];
  T('cap-coherence',`affichage °${r.disp} : cadran compas « ${r.dial} », route fond « ${r.dialCog} »`,r.dial===x.h&&r.dialCog===x.c,`attendu « ${x.h} » et « ${x.c} »`);
  T('cap-coherence',`affichage °${r.disp} : tableau de bord (clé Cap) et note rapportent la même valeur et le même suffixe`,r.dash.hdg===x.h&&r.chip.indexOf(x.h)>=0,`dash « ${r.dash.hdg} » note « ${r.chip.replace(/<[^>]+>/g,'').slice(0,60)} »`);
  T('cap-coherence',`affichage °${r.disp} : journal de bord (carte route fond) même valeur et même suffixe`,r.logv.indexOf(x.c)<0&&r.logv.indexOf(x.c.slice(0,3)+'<i>'+x.c.slice(3)+'</i>')>=0,r.logv.replace(/<[^>]+>/g,'|').slice(0,90));
  T('cap-coherence',`affichage °${r.disp} : l'infobulle du compas donne la déclinaison et sa source`,/2[.,]3° E/.test(r.tip)&&/manuelle|manual/i.test(r.tip),r.tip)})}

/* ---------- déclinaison inconnue : « référence magnétique, non corrigée » ---------- */
{const R=await p.evaluate(M=>{CLK.v=M.t0;CLK.base=Date.now();CLK.k=0;cfg.src='frozen';cfg.hdgDamp=false;HR.rx={};HR.raw=null;HR.dk=null;WMC={k:'',r:null};Object.keys(T).forEach(x=>delete T[x]);localStorage.removeItem('lastPos');
  D.lat=null;D.lon=null;delete T.lat;delete T.lon;cfg.decSrc='auto';cfg.decMan='';cfg.hdgType='auto';cfg.dispRef='V';
  skValue('navigation.headingMagnetic',100*Math.PI/180);D.twa=30;T.twa=NOW();D.tws=9;T.tws=NOW();const o={a:aT(D.hdg,{hdg:true}),unc:D.hdgUnc,twd:aT(BOARDS.MEAS.twd.get(),{hdg:true})};
  cfg.dispRef='M';o.b=aT(D.hdg,{hdg:true});skValue('navigation.headingTrue',100*Math.PI/180);o.t=aT(D.hdg,{hdg:true});o.tUnc=D.hdgUnc;cfg.dispRef='M';o.tM=aT(D.hdg,{hdg:true});cfg.dispRef='V';return o},CAP.matrix);
 T('cap-inconnue','cap magnétique sans aucune déclinaison : « 100°M* » (jamais présenté comme vrai), TWD idem',R.a==='100°M*'&&R.unc===true&&R.twd==='130°M*'&&R.b==='100°M*',JSON.stringify(R));
 T('cap-inconnue','cap vrai reçu : pas de marque ; en affichage °M sans déclinaison, reste en °V (aucune fausse étiquette)',R.t==='100°V'&&R.tUnc===false&&R.tM==='100°V',R.t+' / '+R.tM)}

/* ---------- anciens trajets : lisibles, caps marqués « référence inconnue » ---------- */
{const R=await p.evaluate(()=>{cfg.dispRef='V';const old={id:'o1',kind:'auto',t:Date.now(),d:{cog:123,hdg:130,sog:5,tws:12,twd:200},sail:'',eng:null};
  const w=wlLine(old),v=logViz('cog',old.d,{sog:8}),n=noteChips({hdg:130,cog:123,twd:200,tws:12});
  const nw=wlLine({id:'o2',kind:'auto',t:Date.now(),d:{cog:123,hdg:130,sog:5,tws:12,twd:200,hr:'T',dec:2.3},sail:''});
  return{w:w.replace(/<[^>]+>/g,' '),v:v.replace(/<[^>]+>/g,' '),n:(n.join?n.join(' '):String(n)).replace(/<[^>]+>/g,' '),nw:nw.replace(/<[^>]+>/g,' ')}});
 T('cap-anciens','journal : ancienne entrée (sans « hr ») lisible, le cap compas est marqué « référence inconnue », la route fond (GPS, vraie) reste étiquetée',/130° \(référence inconnue\)/.test(R.w)&&/123°V/.test(R.w),R.w.replace(/\s+/g,' ').slice(0,200));
 T('cap-anciens','carte « route fond » d\'une ancienne entrée : cap marqué « référence inconnue »',/référence inconnue/.test(R.v),R.v.replace(/\s+/g,' ').slice(0,120));
 T('cap-anciens','ancienne note : puce « Cap » sans suffixe inventé',/130°/.test(R.n)&&!/130°[VM]/.test(R.n),R.n.replace(/\s+/g,' ').slice(0,120));
 T('cap-anciens','nouvelle entrée : cap vrai étiqueté °V',/130°V/.test(R.nw),R.nw.replace(/\s+/g,' ').slice(0,200))}

/* ---------- cinq langues : suffixes et textes ---------- */
{const R=await p.evaluate(()=>{const out={};const keys=['°V','°M','Cap et déclinaison','Type de cap reçu du bateau','Vérifier avec mon traceur…','Source de la déclinaison','référence inconnue','Déclinaison'];
  for(const l of ['fr','nl','en','de','es']){I18N.setLang(l);out[l]=keys.map(k=>tr(k))}I18N.setLang('fr');return out});
 const sfx={fr:['°V','°M'],nl:['°W','°M'],en:['°T','°M'],de:['°rw','°mw'],es:['°V','°M']};
 for(const l of Object.keys(sfx))T('cap-langues',`${l} : suffixes ${sfx[l].join(' / ')} et textes traduits (différents du français hors fr)`,R[l][0]===sfx[l][0]&&R[l][1]===sfx[l][1]&&(l==='fr'||R[l].slice(2).every((t,i)=>t&&t!==['Cap et déclinaison','Type de cap reçu du bateau','Vérifier avec mon traceur…','Source de la déclinaison','référence inconnue','Déclinaison'][i])),R[l].join(' | '))}
};
