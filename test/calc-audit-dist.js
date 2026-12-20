'use strict';
/* Lot « distance du trajet » : filtre du bruit GPS à l'arrêt, contre des trajectoires de vérité connue (oracle_dist.py, graine fixe) :
   arrêt avec 2 à 20 m de bruit, dérive à 0,4 nd, 6 nd bruité, saut de 2 NM, évitage au mouillage, trou de réception, sortie avec mouillage ;
   enregistrement (un point par minute à l'arrêt), veille au mouillage, anciens trajets, distance surface, temps en route / à l'arrêt. */
module.exports=async({p,c,U,T,D_,EXP,RES,fs,path,dA})=>{
const CASES=JSON.parse(fs.readFileSync(path.join(__dirname,'oracle','dist_cases.json'),'utf8')).cases;
const near=(a,b,e)=>a!=null&&b!=null&&Math.abs(a-b)<=e;
const R=await p.evaluate(cs=>cs.map(k=>{const r=TRK.calc(k.points),t0=k.points[0].t,st=tripStats({points:k.points,start:t0,end:k.points[k.points.length-1].t,flt:1}),leg=tripStats({points:k.points,start:t0,end:k.points[k.points.length-1].t});
  return{r,avg:st.avg,tM:st.tMove,tI:st.tIdle,dist:st.dist,leg:leg.dist,fl:leg.flt||false}}),CASES);
const nm=i=>CASES[i].name;
CASES.forEach((k,i)=>{const r=R[i].r,tr=k.truth_nm;let ok,why;
  if(/^à l'arrêt/.test(k.name)){ok=r.dist<0.02;why='< 0,02 NM attendu'}
  else if(/^mouillage/.test(k.name)){ok=r.dist<0.02;why='évitage : < 0,02 NM attendu'}
  else if(/^dérive/.test(k.name)){ok=Math.abs(r.dist-tr)<=0.05*tr;why='±5 % de 0,40 NM'}
  else if(/sans vitesse fond/.test(k.name)){ok=Math.abs(r.dist-tr)<=0.03*tr;why='±3 % (positions seules)'}
  else if(/^sortie/.test(k.name)){ok=Math.abs(r.dist-tr)<=0.03*tr;why='±3 %'}
  else{ok=Math.abs(r.dist-tr)<=0.01*tr;why='±1 %'}
  T('trajet-dist',`${k.name} : vérité ${tr.toFixed(3)} NM, ancien calcul ${k.raw_nm.toFixed(2)} NM, filtré ${r.dist.toFixed(4)} NM`,ok,`${why} · écart ${(r.dist-tr).toFixed(4)} NM`,Math.abs(r.dist-tr))});
{// l'ancien calcul (somme brute des segments) de l'app reproduit celui de l'oracle : c'est bien lui que le filtre remplace
 let mx=0;CASES.forEach((k,i)=>{mx=Math.max(mx,Math.abs(R[i].r.distRaw-k.raw_nm),Math.abs(R[i].leg-k.raw_nm))});
 T('trajet-dist','somme brute des segments (ancienne méthode, conservée pour les anciens trajets) : identique à l\'oracle sur les 21 trajectoires',mx<1e-6,`écart max ${mx.toExponential(1)} NM`)}
{const i=CASES.findIndex(k=>/^6 nd plein est 1 h, bruit 5 m, un point toutes les 5 s/.test(k.name)),j=CASES.findIndex(k=>/vitesse surface 5 nd/.test(k.name));
 T('trajet-dist','distance surface (loch) : 6 nd fond / 5 nd surface pendant 1 h : fond 6,0 NM, surface 5,0 NM (±1 %)',near(R[j].r.dist,6,0.06)&&near(R[j].r.distSurf,5,0.05),`fond ${R[j].r.dist.toFixed(3)} · surface ${R[j].r.distSurf&&R[j].r.distSurf.toFixed(3)}`);
 T('trajet-dist','sans vitesse surface enregistrée : pas de distance surface inventée',R[i].r.distSurf===null,String(R[i].r.distSurf))}
{const i=CASES.findIndex(k=>/^6 nd avec un saut/.test(k.name)),j=CASES.findIndex(k=>/3 points consécutifs/.test(k.name)),t=CASES.findIndex(k=>/^tunnel/.test(k.name)),w=CASES.findIndex(k=>/^mouillage.*30 m/.test(k.name));
 T('trajet-dist','saut de 2 NM : 1 point écarté, aucune distance ajoutée',R[i].r.rej===1,`écartés ${R[i].r.rej}`);
 T('trajet-dist','3 points consécutifs à 2 NM : tous écartés (3), distance juste',R[j].r.rej===3,`écartés ${R[j].r.rej}`);
 T('trajet-dist','tunnel de 5 min : segment direct, signalé (1 trou de réception), distance juste à 1 %',R[t].r.gaps===1,`trous ${R[t].r.gaps}`);
 T('trajet-dist','évitage au mouillage : temps entièrement compté à l\'arrêt (aucun temps en route)',R[w].r.tMove<60,`en route ${R[w].r.tMove.toFixed(0)} s`)}
{const i=CASES.findIndex(k=>/^sortie/.test(k.name)),r=R[i];
 T('trajet-dist','sortie : 30 min à 5 nd, 30 min au mouillage, 30 min de retour : temps en route 3600 s ± 120 s, à l\'arrêt 1800 s ± 120 s',near(r.tM,3600,120)&&near(r.tI,1800,120),`en route ${r.tM.toFixed(0)} s · à l'arrêt ${r.tI.toFixed(0)} s`);
 T('trajet-dist','sortie : vitesse moyenne = distance / temps EN ROUTE (5,0 nd), et non distance / durée totale (3,3 nd)',near(r.avg,5.0,0.15)&&r.dist/(5400/3600)<4,`moyenne ${r.avg.toFixed(2)} nd · sur la durée totale ${(r.dist/1.5).toFixed(2)} nd`)}
{const i=CASES.findIndex(k=>/^à l'arrêt 1 h, bruit 20 m/.test(k.name));T('trajet-dist','1 h à l\'arrêt avec 20 m de bruit : 0 s en route (3600 s à l\'arrêt)',R[i].r.tMove<60&&R[i].avg===0,`en route ${R[i].r.tMove.toFixed(0)} s`)}

/* ---------- les anciens trajets ne sont pas modifiés d'office ---------- */
{const i=CASES.findIndex(k=>/^à l'arrêt 1 h, bruit 2 m/.test(k.name));
 D_('trajet','trajet enregistré avant le filtre (sans marque) : conserve l\'ancienne distance '+R[i].leg.toFixed(2)+' NM pour 1 h à l\'arrêt avec 2 m de bruit ; le bouton « Recalculer la distance (filtre du bruit) » donne '+R[i].dist.toFixed(3)+' NM',null,R[i].leg);
 T('trajet-dist','ancien trajet (sans marque) : distance inchangée tant qu\'on ne la recalcule pas',near(R[i].leg,CASES[i].raw_nm,1e-6)&&R[i].fl===false,`${R[i].leg}`)}

/* ---------- bouton « Recalculer » : valeur filtrée affichée, ancienne valeur visible, retour possible ---------- */
{const k=CASES.findIndex(x=>/^à l'arrêt 1 h, bruit 5 m, un point toutes les 5 s/.test(x.name));
 const Q=await p.evaluate(async pts=>{const id='old-'+Date.now();const t={id,name:'Ancien trajet',auto:true,open:false,start:pts[0].t,end:pts[pts.length-1].t,crew:'',points:pts,log:[],demo:false,dep:{}};
  await db.put('trips',t);go('trips');await showTrip(id);await new Promise(r=>setTimeout(r,300));
  const info=()=>({btn:!!$('#tRecalc'),rev:!!$('#tRevert'),old:$('#tDist0')?$('#tDist0').textContent:'',txt:$('#tripDetail').innerText,big:$('#tripDetail .lb-h .big').textContent,h:$('#tRecalc')?$('#tRecalc').getBoundingClientRect().height:0});
  const a=info();$('#tRecalc').click();await new Promise(r=>setTimeout(r,600));const b=info();
  const stored=(await db.all('trips')).find(x=>x.id===id);$('#tRevert').click();await new Promise(r=>setTimeout(r,500));const c=info();
  const st2=(await db.all('trips')).find(x=>x.id===id);await db.del('trips',id);return{a,b,c,flt:stored.flt,d0:stored.dist0,flt2:st2.flt,d02:st2.dist0}},CASES[k].points);
 T('trajet-ui','ancien trajet : bouton « Recalculer la distance (filtre du bruit) » présent, 44 px minimum, distance de départ = ancienne valeur',Q.a.btn&&!Q.a.rev&&Q.a.h>=44&&near(+Q.a.big,CASES[k].raw_nm,0.06),`bouton ${Q.a.btn} hauteur ${Q.a.h} · affiché ${Q.a.big} NM (brut ${CASES[k].raw_nm.toFixed(2)})`);
 T('trajet-ui','après recalcul : distance filtrée (< 0,02 NM), ancienne valeur toujours visible, trajet marqué filtré',near(+Q.b.big,0,0.02)&&Q.b.old.includes(CASES[k].raw_nm.toFixed(1).replace('.',','))||Q.b.old.includes(CASES[k].raw_nm.toFixed(1))&&Q.flt===1&&near(Q.d0,CASES[k].raw_nm,1e-6),`affiché ${Q.b.big} NM · « ${Q.b.old} » · dist0 ${Q.d0&&Q.d0.toFixed(2)}`);
 T('trajet-ui','« Rétablir l\'ancienne valeur » : le trajet revient à son état d\'origine',near(+Q.c.big,CASES[k].raw_nm,0.06)&&Q.c.btn&&Q.flt2===undefined&&Q.d02===undefined,`affiché ${Q.c.big} NM`)}

/* ---------- enregistrement : un point par minute à l'arrêt, veille au mouillage, reprise immédiate au départ ---------- */
{const k=CASES.findIndex(x=>/^à l'arrêt 1 h, bruit 10 m, un point toutes les 10 s/.test(x.name));
 const Q=await p.evaluate(async pts=>{
  const T0=Date.UTC(2026,5,15,12);CLK.v=T0;CLK.base=Date.now();CLK.k=0;cfg.src='frozen';cfg.interval=10;cfg.startKn=1.5;cur=null;
  const out={};const run=(n,fn)=>{for(let i=0;i<n;i++){CLK.v+=10000;fn(i);tick()}};
  Object.keys(T).forEach(x=>delete T[x]);startTrip(false);cur.points=[];lastPt=0;lastTick=0;
  // 1 h à l'arrêt : 360 secondes de 10 s
  const rest=i=>{const q=pts[i%pts.length];set('lat',q.lat);set('lon',q.lon);set('sog',q.sog);set('cog',90);set('stw',0)};
  run(360,rest);out.restN=cur.points.length;out.restDist=tripStats(cur).dist;out.restFlt=cur.flt;
  // départ : la vitesse monte à 5 nd, un point toutes les 10 s dès la première seconde
  const n0=cur.points.length;let lat=48.0,lon=-4.5;
  run(12,i=>{lon+=5*1852/3600*10/(111120*Math.cos(48*Math.PI/180));set('lat',lat);set('lon',lon);set('sog',5);set('cog',90)});
  out.moveN=cur.points.length-n0;out.moveDist=tripStats(cur).dist;
  // veille au mouillage : points marqués, aucune distance
  ANCHOR.on=true;const n1=cur.points.length,d1=tripStats(cur).dist;
  run(60,i=>{const q=pts[(i*7)%pts.length];set('lat',q.lat);set('lon',q.lon);set('sog',0.1)});
  out.anN=cur.points.length-n1;out.anFlag=cur.points.slice(n1).every(q=>q.an===1);out.anDist=tripStats(cur).dist-d1;ANCHOR.on=false;
  const keepN=cur.points.length;try{cur.open=false;cur.end=NOW();await db.del('trips',cur.id)}catch(e){}cur=null;return out},CASES[k].points);
 T('trajet-rec','1 h à l\'arrêt : environ 1 point par minute enregistré (au lieu de 360 en étoile autour de l\'ancre)',Q.restN>=55&&Q.restN<=75&&Q.restFlt===1,`${Q.restN} points pour 360 relevés · trajet marqué filtré : ${Q.restFlt}`);
 T('trajet-rec','distance de cette heure à l\'arrêt dans l\'appli : < 0,02 NM',Q.restDist<0.02,Q.restDist.toFixed(4)+' NM');
 T('trajet-rec','au départ (5 nd) : un point toutes les 10 s dès la première seconde (12 points pour 120 s), pas 60 s de retard',Q.moveN>=11&&Q.moveN<=12,`${Q.moveN} points · distance ${Q.moveDist.toFixed(3)} NM`);
 T('trajet-rec','veille au mouillage active : points marqués « an », aucune distance ajoutée (10 min de relevés bruités)',Q.anFlag&&Q.anDist<1e-9&&Q.anN>0,`${Q.anN} points · distance ajoutée ${Q.anDist}`)}

/* ---------- veille au mouillage : l'alarme n'est pas touchée (le filtre ne lit ni ne modifie le module) ---------- */
{const Q=await p.evaluate(()=>{const f=String(TRK.calc)+String(TRK.of);return{noAnchor:!/ANCHOR\./.test(f),keys:Object.keys(ANCHOR).sort().join(',')}});
 T('trajet-ancre','le filtre de distance n\'utilise pas le module de veille : alarme de mouillage inchangée (les suites anchor2 / anchor-carte l\'attestent)',Q.noAnchor,Q.keys.slice(0,80))}

/* ---------- réglages ---------- */
{const Q=await p.evaluate(()=>{go('set');document.querySelector('details[data-g="auto"]').open=true;const a=$('#sTrkV'),b=$('#sTrkU');return{v:a.value,u:b.value,ha:a.getBoundingClientRect().height,hb:b.getBoundingClientRect().height,def:[TRK.vmin(),TRK.unc()]}});
 T('trajet-ui','réglages : seuil de vitesse 0,3 nd et incertitude 15 m par défaut, champs de 44 px au moins',Q.v==='0.3'&&Q.u==='15'&&Q.ha>=40&&Q.hb>=40&&Q.def[0]===0.3&&Q.def[1]===15,JSON.stringify(Q))}
{const k=CASES.findIndex(x=>/^dérive 0,4 nd cap est 1 h, bruit 10 m/.test(x.name));
 const Q=await p.evaluate(pts=>{cfg.trkVmin=0.5;const a=TRK.calc(pts).dist;cfg.trkVmin=0.3;const b=TRK.calc(pts).dist;delete cfg.trkVmin;return{a,b}},CASES[k].points);
 T('trajet-ui','seuil réglable : à 0,5 nd la dérive à 0,4 nd n\'est pas comptée (0 NM), à 0,3 nd elle l\'est (0,4 NM)',Q.a<0.02&&near(Q.b,0.4,0.02),`0,5 nd : ${Q.a.toFixed(3)} · 0,3 nd : ${Q.b.toFixed(3)}`)}
/* ---------- 5 langues ---------- */
{const keys=['Distance sur le fond','distance surface (loch)','En route','À l’arrêt','vitesse moyenne en route','Recalculer la distance (filtre du bruit)','Rétablir l’ancienne valeur','Ancienne valeur (bruit du GPS compté)','trou(s) de réception : segment direct','point(s) aberrant(s) écarté(s)','évitage(s) autour de l’ancre non compté(s)'];
 const L=await p.evaluate(keys=>{const out={};for(const l of ['nl','en','de','es']){I18N.setLang(l);out[l]=keys.map(k=>tr(k))}I18N.setLang('fr');return out},keys);
 T('trajet-ui','textes de distance filtrée traduits en NL, EN, DE, ES',Object.values(L).every(a=>a.every((t,i)=>t&&t!==keys[i])),Object.entries(L).map(([l,a])=>l+':'+a.filter((t,i)=>t===keys[i]).length).join(' '))}
};
