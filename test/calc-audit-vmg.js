'use strict';
/* Lot « VMG » : VMG au vent = vitesse surface × cos(TWA) (oracle indépendant), repli explicite « VMG (fond) », speedo à vérifier,
   rendement polaire sur la vitesse surface, VMG vers la marque inchangé (vitesse fond), étiquettes en 5 langues. */
module.exports=async({p,c,U,T,D_,EXP,RES,fs,path,dA})=>{
const V=EXP.vmg,near=(a,b,e)=>a!=null&&b!=null&&Math.abs(a-b)<=e;
const T0=Date.UTC(2026,5,15,12);
const setup=()=>p.evaluate(T0=>{CLK.v=T0;CLK.base=Date.now();CLK.k=0;cfg.src='frozen';Object.keys(T).forEach(x=>delete T[x]);SPEEDO.reset();return true},T0);
await setup();

/* ---------- grille de cas contre l'oracle ---------- */
const R=await p.evaluate(g=>g.map(k=>{Object.keys(T).forEach(x=>delete T[x]);set('twa',k.twa);set('stw',k.stw);set('sog',k.sog);
  const w=vmgW(),m=BOARDS.MEAS.vmg.get(),ts=TILES.find(t=>t[0]==='vmg'),old=k.sog*Math.cos(k.twa*Math.PI/180);
  return{v:w&&w.v,k:w&&w.k,m,tile:ts[3](),sub:ts[4](),old}}),V.grid);
let bad=[],mx=0;V.grid.forEach((k,i)=>{const r=R[i],d=Math.abs(r.v-k.vmg_stw);mx=Math.max(mx,d);
  if(d>1e-9||r.k!=='stw'||Math.abs(r.m-Math.abs(k.vmg_stw))>1e-9||r.tile!==(Math.abs(k.vmg_stw)).toFixed(1)||!r.sub.startsWith(k.up?'↑ au près':'↓ portant')||!r.sub.includes('vitesse surface'))bad.push(`twa ${k.twa} stw ${k.stw}: ${r.v}`)});
T('vmg',`${V.grid.length} cas (15 angles × 5 couples vitesse surface / vitesse fond) : VMG = STW × cos(TWA), mesure du tableau de bord = valeur absolue, tuile sur une décimale, sens « au près / portant » et mention « vitesse surface »`,bad.length===0,bad.slice(0,3).join(' ; ')||`écart max ${mx.toExponential(1)} nd`,mx);
{const diff=V.grid.filter((k,i)=>Math.abs(k.stw-k.sog)>0.5&&Math.abs(Math.cos(k.twa*Math.PI/180))>0.5&&Math.abs(R[i].v-R[i].old)>0.1).length,tot=V.grid.filter(k=>Math.abs(k.stw-k.sog)>0.5&&Math.abs(Math.cos(k.twa*Math.PI/180))>0.5).length;
 T('vmg','l\'ancien calcul (vitesse fond) donnait une autre valeur dès que courant ≠ 0 : le changement est bien visible',diff===tot&&tot>20,`${diff}/${tot} cas diffèrent de plus de 0,1 nd`)}
{const r=R.find((k,i)=>V.grid[i].twa===45&&V.grid[i].stw===6&&V.grid[i].sog===7.5);T('vmg','exemple : 6 nd surface, 7,5 nd fond (courant porteur), TWA 45° : VMG 4,24 nd (et non 5,30 nd)',near(r.v,6*Math.SQRT1_2,1e-9)&&near(r.old,7.5*Math.SQRT1_2,1e-9),`app ${r.v.toFixed(3)} · ancien ${r.old.toFixed(3)}`)}

/* ---------- replis explicites ---------- */
const F=await p.evaluate(T0=>{const out={};const reset=()=>{CLK.v=T0;Object.keys(T).forEach(x=>delete T[x]);SPEEDO.reset()};
  reset();set('twa',45);set('sog',6);out.abs={w:vmgW(),lbl:vmgLbl(vmgW()),ufb:vmgUfb(),sub:TILES.find(t=>t[0]==='vmg')[4](),dash:DASH.KEYS.vmg.f(),note:BOARDS.MEAS.vmg.note()};
  reset();set('twa',45);set('sog',6);set('stw',5);CLK.v=T0+30000;set('twa',45);set('sog',6);out.stale={w:vmgW(),lbl:vmgLbl(vmgW())};
  reset();set('twa',45);set('stw',5);out.nosog={w:vmgW()};
  reset();set('sog',6);set('stw',5);out.notwa={w:vmgW(),m:BOARDS.MEAS.vmg.get()};
  reset();set('twa',45);set('sog',6);set('stw',5);out.ok={w:vmgW(),lbl:vmgLbl(vmgW()),ufb:vmgUfb(),dash:DASH.KEYS.vmg.f(),note:BOARDS.MEAS.vmg.note()};
  return out},T0);
T('vmg-repli','vitesse surface absente : repli sur la vitesse fond, valeur 6 cos 45°, étiquette « VMG (fond) · pas de vitesse surface », unité marquée « (fond) » (jamais en silence)',F.abs.w&&F.abs.w.k==='sog'&&near(F.abs.w.v,6*Math.SQRT1_2,1e-9)&&F.abs.lbl==='VMG (fond) · pas de vitesse surface'&&F.abs.ufb===' (fond)'&&F.abs.sub.includes('VMG (fond)')&&F.abs.dash[1]==='nds (fond)'&&F.abs.note.lbl===F.abs.lbl,JSON.stringify(F.abs));
T('vmg-repli','vitesse surface périmée (> 15 s) : même repli explicite',F.stale.w&&F.stale.w.k==='sog'&&F.stale.lbl.includes('VMG (fond)'),JSON.stringify(F.stale));
T('vmg-repli','vitesse fond absente mais vitesse surface valide : la VMG se calcule sur la vitesse surface ; sans angle du vent : pas de valeur (« -- »)',F.nosog.w&&F.nosog.w.k==='stw'&&near(F.nosog.w.v,5*Math.SQRT1_2,1e-9)&&F.notwa.w===null&&F.notwa.m===null,JSON.stringify([F.nosog,F.notwa]));
T('vmg-repli','vitesse surface valide : aucune étiquette de repli ni suffixe « (fond) »',F.ok.w.k==='stw'&&F.ok.lbl===''&&F.ok.ufb===''&&F.ok.dash[1]==='nds'&&F.ok.note.lbl==='',JSON.stringify(F.ok));

/* ---------- speedo à vérifier ---------- */
const S=await p.evaluate(T0=>{const out=[];const st=(t,o)=>{CLK.v=T0+t*1000;for(const[k,v]of Object.entries(o))set(k,v);SPEEDO.upd();const w=vmgW();return{t,bad:SPEEDO.bad(),k:w&&w.k,why:w&&w.why,lbl:vmgLbl(w)}};
  Object.keys(T).forEach(x=>delete T[x]);SPEEDO.reset();
  const base={twa:45,stw:0.1,sog:3.0,tws:12};
  out.push(st(0,base));out.push(st(30,base));out.push(st(59,base));out.push(st(61,base));out.push(st(90,Object.assign({},base,{stw:2.9})));
  // à la dérive dans un courant sans vent ni moteur : n'est pas signalé
  Object.keys(T).forEach(x=>delete T[x]);SPEEDO.reset();const dr={twa:45,stw:0.1,sog:2.0,tws:2};out.push(st(200,dr));out.push(st(300,dr));
  // à l'arrêt complet
  Object.keys(T).forEach(x=>delete T[x]);SPEEDO.reset();const st0={twa:45,stw:0,sog:0.2,tws:15};out.push(st(400,st0));out.push(st(500,st0));
  // moteur en marche, loch bloqué
  Object.keys(T).forEach(x=>delete T[x]);SPEEDO.reset();const mo={twa:45,stw:0,sog:5,tws:3,rpm:2200};out.push(st(600,mo));out.push(st(700,mo));
  return out},T0);
T('speedo','vitesse surface ≈ 0 alors que le bateau avance à 3 nd avec 12 nd de vent : pas signalé avant 60 s (0 s, 30 s, 59 s)',!S[0].bad&&!S[1].bad&&!S[2].bad&&S[2].k==='stw',JSON.stringify(S.slice(0,3)));
T('speedo','au bout de 61 s : « speedo à vérifier », VMG repliée sur la vitesse fond avec l\'étiquette « VMG (fond) · speedo à vérifier »',S[3].bad&&S[3].k==='sog'&&S[3].why==='sus'&&S[3].lbl==='VMG (fond) · speedo à vérifier',JSON.stringify(S[3]));
T('speedo','la vitesse surface redevient plausible (2,9 nd) : le drapeau tombe et la VMG repasse en surface',!S[4].bad&&S[4].k==='stw',JSON.stringify(S[4]));
T('speedo','à la dérive dans un courant sans vent ni moteur : pas de fausse alerte ; à l\'arrêt : pas d\'alerte',!S[5].bad&&!S[6].bad&&!S[7].bad&&!S[8].bad,JSON.stringify(S.slice(5,9)));
T('speedo','moteur en marche (2200 tr/min) et loch bloqué à 0 : signalé après 60 s',!S[9].bad&&S[10].bad,JSON.stringify(S.slice(9)));

/* ---------- VMG vers la marque : reste sur la vitesse fond ---------- */
{const R2=await p.evaluate(T0=>{CLK.v=T0;Object.keys(T).forEach(x=>delete T[x]);SPEEDO.reset();WP=[{lat:48,lon:-4.5},{lat:48.1,lon:-4.5}];set('lat',48);set('lon',-4.5);set('cog',20);set('sog',6);set('stw',4.5);set('twa',45);
  return{m:BOARDS.MEAS.vmgMark.get()}},T0);
 T('vmg','VMG vers la marque : reste calculée sur la vitesse fond (6 nd × cos 20° = 5,64), indépendante de la vitesse surface',near(R2.m,6*Math.cos(20*Math.PI/180),0.01),`app ${R2.m&&R2.m.toFixed(3)}`)}

/* ---------- rendement polaire sur la vitesse surface ---------- */
{const P=V.polar,Q=await p.evaluate(async([P,cases,T0])=>{setPolar({name:'test',tws:P.tws,twa:P.twa,bs:P.bs});cfg.polarOn=true;POLAR_ON=true;const out=[];
  const run=o=>{CLK.v=T0;Object.keys(T).forEach(x=>delete T[x]);SPEEDO.reset();delete D.rpm;set('tws',10);set('twa',90);for(const[k,v]of Object.entries(o))set(k,v);return{pct:POLAR_LEARN.pct(),tgt:POLAR_LEARN.target(),k:POLAR_LEARN.k(),lbl:POLAR_LEARN.lbl(),m:BOARDS.MEAS.polarPct.get(),ufb:BOARDS.MEAS.polarPct.ufb(),dash:DASH.KEYS.plPct.f()}};
  cases.forEach(c=>{out.push(run({stw:c.stw,sog:c.sog}))});out.push(run({sog:7}));out.push(run({stw:0.1,sog:4,rpm:0}));
  const s=run({stw:0.1,sog:5});out.push(s);return out},[P,V.pct,T0]);
 V.pct.forEach((c,i)=>T('polaire',`rendement polaire : STW ${c.stw} nd, SOG ${c.sog} nd, cible 7,5 nd : ${c.exp_stw} % (et non ${c.exp_sog} % sur la vitesse fond)`,Q[i].pct===c.exp_stw&&near(Q[i].tgt,P.target,1e-9)&&Q[i].k==='stw'&&Q[i].lbl===''&&Q[i].ufb===''&&Q[i].dash[1]==='%',JSON.stringify(Q[i])));
 T('polaire','vitesse surface absente : le rendement repasse sur la vitesse fond (93 %), étiqueté « rendement sur vitesse fond · pas de vitesse surface », unité « % (fond) »',Q[2].pct===93&&Q[2].k==='sog'&&Q[2].lbl==='rendement sur vitesse fond · pas de vitesse surface'&&Q[2].ufb===' (fond)'&&Q[2].dash[1]==='% (fond)',JSON.stringify(Q[2]))}
{// la bascule du loch suspect après 60 s
 const Q=await p.evaluate(T0=>{Object.keys(T).forEach(x=>delete T[x]);SPEEDO.reset();const o={tws:10,twa:90,stw:0.1,sog:5};const st=t=>{CLK.v=T0+t*1000;for(const[k,v]of Object.entries(o))set(k,v);SPEEDO.upd();return{pct:POLAR_LEARN.pct(),k:POLAR_LEARN.k(),lbl:POLAR_LEARN.lbl()}};return[st(0),st(30),st(61)]},T0);
 T('polaire','loch suspect : 1 % avant 60 s, puis 67 % sur la vitesse fond « speedo à vérifier »',Q[0].k==='stw'&&Q[1].k==='stw'&&Q[2].k==='sog'&&Q[2].pct===67&&Q[2].lbl==='rendement sur vitesse fond · speedo à vérifier',JSON.stringify(Q))}

/* ---------- 5 langues ---------- */
{const keys=['VMG (fond)','(fond)','speedo à vérifier','pas de vitesse surface','rendement sur vitesse fond'];
 const R3=await p.evaluate(keys=>{const out={};for(const l of ['nl','en','de','es']){I18N.setLang(l);out[l]=keys.map(k=>tr(k))}I18N.setLang('fr');return out},keys);
 T('vmg','étiquettes de repli traduites en NL, EN, DE, ES et distinctes de « VMG vers la marque »',Object.values(R3).every(a=>a.every((t,i)=>t&&t!==keys[i]))&&Object.values(R3).every(a=>a[0]!==''),Object.entries(R3).map(([l,a])=>l+': '+a[0]).join(' · '))}
};
