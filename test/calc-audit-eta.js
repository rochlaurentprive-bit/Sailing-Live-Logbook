'use strict';
/* Lot « heure d'arrivée » : VMC instantanée / SOG / VMC lissée / d'après le routage, contre l'oracle indépendant (près avec virements, éloignement, arrêt, routage),
   états « -- » avec message, réglages, mesures du tableau de bord, MOB, 5 langues. */
module.exports=async({p,c,U,T,D_,EXP,RES,fs,path,dA})=>{
const E=EXP.eta,near=(a,b,e)=>a!=null&&b!=null&&Math.abs(a-b)<=e;
const T0=Date.UTC(2026,5,15,12);

/* ---------- calcul pur contre l'oracle ---------- */
for(const k of E.cases){
 const R=await p.evaluate(([k,T0])=>{const S=k.series.map(x=>({t:T0+x.t*1000,v:x.sog*Math.cos(x.cog*Math.PI/180),s:x.sog})),l=k.series[k.series.length-1],ls=S[S.length-1];
  const base={dist:10,win:k.W,sog:l.sog,vmc:ls.v,B:S,rem:null};
  return{vmc:ETA.calc(Object.assign({mode:'vmc'},base)),sog:ETA.calc(Object.assign({mode:'sog'},base)),avg:ETA.calc(Object.assign({mode:'avg'},base)),mean:ETA.meanW(S,k.W*60000)}},[k,T0]);
 const x=k.exp,chk=(r,e)=>e==null?r.min==null:near(r.min,e,1e-6);
 T('eta',`${k.name} : VMC instantanée ${x.vmc_inst.toFixed(3)} nd, temps restant ${x.ttg_vmc==null?'--':x.ttg_vmc.toFixed(2)+' min'}`,chk(R.vmc,x.ttg_vmc)&&near(R.vmc.v,x.vmc_inst,1e-9),`app ${R.vmc.min==null?'--':R.vmc.min.toFixed(3)} (${R.vmc.st}) att. ${x.ttg_vmc==null?'--':x.ttg_vmc.toFixed(3)}`);
 T('eta',`${k.name} : vitesse fond ${x.sog} nd, temps restant ${x.ttg_sog==null?'--':x.ttg_sog.toFixed(2)+' min'}`,chk(R.sog,x.ttg_sog),`app ${R.sog.min==null?'--':R.sog.min.toFixed(3)} att. ${x.ttg_sog==null?'--':x.ttg_sog.toFixed(3)}`);
 T('eta',`${k.name} : VMC lissée ${x.vmc_mean.toFixed(4)} nd sur ${(x.cover_s/60).toFixed(1)} min, temps restant ${x.ttg_avg==null?'--':x.ttg_avg.toFixed(2)+' min'}`,
   near(R.mean.mean,x.vmc_mean,1e-9)&&near(R.mean.cover/1000,x.cover_s,1e-6)&&chk(R.avg,x.ttg_avg),`app moyenne ${R.mean.mean&&R.mean.mean.toFixed(5)} couverture ${R.mean.cover/1000} s, temps ${R.avg.min==null?'--':R.avg.min.toFixed(3)} att. ${x.ttg_avg==null?'--':x.ttg_avg.toFixed(3)}`);
 const st=k.name.includes('éloigne')?'away':k.name.includes('perpendiculaire')?'weak':k.name.includes('arrêt')?'stop':null;
 if(st)T('eta',`${k.name} : état « ${st} » en VMC instantanée et lissée (« -- » avec message, jamais un temps négatif ou infini)`,R.vmc.st===st&&R.avg.st===st&&R.vmc.min==null&&R.avg.min==null,`vmc ${R.vmc.st} lissée ${R.avg.st}`);
}
{// au près : la différence entre méthodes est celle qu'on veut montrer
 const k=E.cases[0].exp;
 T('eta','au près (bords à 45°, virements de 60 s) : SOG optimiste de 47 %, VMC instantanée optimiste, VMC lissée la plus réaliste',k.ttg_sog<k.ttg_vmc&&k.ttg_vmc<k.ttg_avg,`SOG ${k.ttg_sog.toFixed(0)} min < VMC ${k.ttg_vmc.toFixed(0)} min < lissée ${k.ttg_avg.toFixed(0)} min`)}
{// fenêtre : 5 min contre 10 min sur la même série (les virements ne s'équilibrent pas pareil) ; la valeur reste bornée par l'instantané des deux bords
 const a=E.cases[0].exp,b=E.cases[1].exp;T('eta','fenêtre 5 min et 10 min donnent chacune la valeur de l\'oracle (elles diffèrent : la fenêtre compte)',a.vmc_mean!==b.vmc_mean,`10 min ${a.vmc_mean.toFixed(4)} · 5 min ${b.vmc_mean.toFixed(4)}`)}
{// fenêtre trop courte en données : moins de 60 s de couverture, retour explicite sur la VMC instantanée
 const R=await p.evaluate(T0=>{const S=[0,5,10,15].map(i=>({t:T0+i*1000,v:5,s:5}));return[ETA.calc({mode:'avg',dist:10,win:10,sog:5,vmc:5,B:S,rem:null}),ETA.calc({mode:'avg',dist:10,win:10,sog:5,vmc:5,B:[],rem:null})]},T0);
 T('eta','moins d\'une minute d\'historique : bascule explicite sur la VMC instantanée (« lissage en cours »), pas de moyenne trompeuse',R[0].mode==='vmc'&&R[0].fb==='warm'&&near(R[0].min,120,1e-9)&&R[1].fb==='warm',JSON.stringify(R[0]))}
{// lacune dans les données : une pause de 10 min n'est pas comptée comme 10 min de la dernière valeur
 const R=await p.evaluate(T0=>{const S=[];for(let i=0;i<24;i++)S.push({t:T0+i*5000,v:6,s:6});S.push({t:T0+120000+600000,v:2,s:2});S.push({t:T0+120000+605000,v:2,s:2});return ETA.meanW(S,1800000)},T0);
 T('eta','lacune de 10 min sans données : pondération plafonnée à 30 s par échantillon (moyenne entre 2 et 6 nd, dominée par les données réelles)',R.mean>4&&R.mean<6,`moyenne ${R.mean&&R.mean.toFixed(3)} couverture ${R.cover/1000} s`)}

/* ---------- d'après le routage ---------- */
{const nodes=E.route.nodes;
 const R=await p.evaluate(([nodes,cases,T0])=>{const r=nodes.map(([la,t])=>({la,lo:-4.5,t:T0+t*1000}));return cases.map(c=>({rem:ETA.routeRem(r,{lat:c.lat,lon:-4.5}),far:ETA.routeRem(r,{lat:c.lat,lon:-4.0}),calc:ETA.calc({mode:'route',dist:5,win:10,sog:5,vmc:5,B:[],rem:ETA.routeRem(r,{lat:c.lat,lon:-4.5})})}))},[nodes,E.route.cases,T0]);
 E.route.cases.forEach((c,i)=>T('eta',`routage : bateau à ${c.lat}°N, temps restant planifié ${c.rem_s} s`,near(R[i].rem,c.rem_s,1e-6)&&near(R[i].calc.min,c.rem_s/60,1e-9)&&R[i].calc.mode==='route',`app ${R[i].rem} s att. ${c.rem_s} s`));
 T('eta','routage : bateau à plus de 3 NM de la route : pas de temps restant du routage',R.every(x=>x.far==null),'');
 const F=await p.evaluate(()=>ETA.calc({mode:'route',dist:5,win:10,sog:5,vmc:4,B:[],rem:null}));
 T('eta','routage indisponible : bascule explicite sur la VMC lissée (étiquette « routage indisponible »)',F.fb==='noroute'&&F.mode==='vmc'&&F.want==='route',JSON.stringify(F))}

/* ---------- dans l'appli : tampon, réglages, mesures, étiquettes ---------- */
const lat0=48.0,lon0=-4.5,dl=10/60;
async function drive(k,W,mode,extra){return p.evaluate(([k,W,mode,T0,lat0,lon0,dl,extra])=>{
  CLK.v=T0;CLK.base=Date.now();CLK.k=0;cfg.src='frozen';cfg.etaMode=mode;cfg.etaWin=W;ETA.reset();
  WP=[{lat:lat0,lon:lon0},{lat:lat0+dl,lon:lon0}];Object.keys(T).forEach(x=>delete T[x]);
  const feed=(x,t)=>{CLK.v=T0+t*1000;set('lat',lat0);set('lon',lon0);set('sog',x.sog);set('cog',x.cog);ETA.feed(CLK.v)};
  k.series.forEach(x=>feed(x,x.t));
  const R=ETA.now(),nt=ETA.note();return{st:R.st,min:R.min,mode:R.mode,fb:R.fb,v:R.v,lbl:nt.lbl,msg:nt.msg,ttg:BOARDS.MEAS.ttg.get(),eta:BOARDS.MEAS.eta.get(),now:NOW(),dist:R.dist,n:ETA.buf.length}},[k,W,mode,T0,lat0,lon0,dl,extra]);}
for(const idx of [0,1]){const k=E.cases[idx],x=k.exp;
 const A=await drive(k,k.W,'avg'),V=await drive(k,k.W,'vmc'),S=await drive(k,k.W,'sog');
 T('eta',`appli, ${k.name} : méthode VMC lissée, temps restant (tampon alimenté chaque 5 s, distance mesurée par l'appli)`,A.st==='ok'&&near(A.dist,10,0.01)&&near(A.min,x.ttg_avg,0.01*x.ttg_avg/10+0.05),`app ${A.min&&A.min.toFixed(2)} min, distance ${A.dist&&A.dist.toFixed(3)} NM, att. ${x.ttg_avg.toFixed(2)} min`);
 T('eta',`appli, ${k.name} : VMC instantanée et vitesse fond`,near(V.min,x.ttg_vmc,0.1)&&near(S.min,x.ttg_sog,0.1),`VMC ${V.min&&V.min.toFixed(2)} att. ${x.ttg_vmc.toFixed(2)} · SOG ${S.min&&S.min.toFixed(2)} att. ${x.ttg_sog.toFixed(2)}`);
 T('eta',`appli, ${k.name} : mesures du tableau de bord (temps restant, heure d'arrivée) suivent la méthode`,near(A.ttg,A.min,1e-9)&&near(A.eta,A.now+A.min*60000,1),`ttg ${A.ttg} eta-now ${(A.eta-A.now)/60000}`);
 T('eta',`appli, ${k.name} : l'étiquette indique la méthode`,/VMC lissée \d+ min/.test(A.lbl)&&A.lbl.includes(String(k.W))&&V.lbl==='VMC instantanée'&&S.lbl==='vitesse fond (SOG)',`« ${A.lbl} » / « ${V.lbl} » / « ${S.lbl} »`)}
for(const nm of ['éloigne','perpendiculaire','arrêt']){const k=E.cases.find(c=>c.name.includes(nm)),A=await drive(k,10,'avg');
 const want=nm==='éloigne'?'tu t’éloignes du point':nm==='arrêt'?'à l’arrêt':'progression trop faible vers le point';
 T('eta',`appli, ${k.name} : tuile « -- » (ttg et heure nulles) avec le message « ${want} »`,A.ttg==null&&A.eta==null&&A.msg===want,`ttg ${A.ttg} message « ${A.msg} »`)}
{// pas de point visé
 const R=await p.evaluate(()=>{WP=[];const keep=plan;plan=null;ETA.reset();const r=ETA.now(),n=ETA.note();plan=keep;return{st:r.st,msg:n.msg,ttg:BOARDS.MEAS.ttg.get()}});
 T('eta','aucun point visé : « -- » et « aucun point de route visé »',R.st==='notarget'&&R.ttg==null&&R.msg==='aucun point de route visé',JSON.stringify(R))}
{// changement de point visé : l'historique est repartie (la VMC vers l'ancien point ne dit rien du nouveau)
 const R=await p.evaluate(([T0,lat0,lon0,dl])=>{CLK.v=T0;CLK.base=Date.now();CLK.k=0;WP=[{lat:lat0,lon:lon0},{lat:lat0+dl,lon:lon0}];ETA.reset();set('lat',lat0);set('lon',lon0);set('sog',5);set('cog',0);
   for(let i=0;i<10;i++){CLK.v=T0+i*5000;set('lat',lat0);set('lon',lon0);set('sog',5);set('cog',0);ETA.feed(CLK.v)}const n1=ETA.buf.length;
   WP=[{lat:lat0,lon:lon0},{lat:lat0+dl,lon:lon0+0.05}];CLK.v+=5000;set('lat',lat0);set('lon',lon0);set('sog',5);set('cog',0);ETA.feed(CLK.v);return[n1,ETA.buf.length]},[T0,lat0,lon0,dl]);
 T('eta','changement de point visé : le tampon de VMC est vidé puis recommence',R[0]===10&&R[1]===1,JSON.stringify(R))}
{// réglages : persistance, fenêtre, masquage du champ fenêtre, texte d'aide
 const R=await p.evaluate(()=>{go('set');const a=$('#sEtaMode'),w=$('#sEtaWin'),out={};cfg.etaMode='avg';cfg.etaWin=10;ETAUI.sync();out.def=[a.value,w.value,$('#etaWinBox').classList.contains('hide')];
  a.value='sog';a.dispatchEvent(new Event('change'));out.sog=[cfg.etaMode,$('#etaWinBox').classList.contains('hide'),$('#etaHelp').textContent.length>20,JSON.parse(localStorage.getItem('cfg')||'{}').etaMode];
  a.value='avg';a.dispatchEvent(new Event('change'));w.value='20';w.dispatchEvent(new Event('change'));out.w=[cfg.etaWin,ETA.win()];
  cfg.etaWin=99;out.clamp=ETA.win();cfg.etaWin=1;out.clamp2=ETA.win();cfg.etaMode='x';out.bad=ETA.mode();cfg.etaMode='avg';cfg.etaWin=10;
  const h=[a,w].map(e=>Math.round(e.getBoundingClientRect().height));out.h=h;return out});
 T('eta','réglage : défaut VMC lissée / 10 min, champ fenêtre visible',R.def[0]==='avg'&&R.def[1]==='10'&&R.def[2]===false,JSON.stringify(R.def));
 T('eta','réglage : « Vitesse fond » masque la fenêtre, s\'enregistre et affiche l\'aide',R.sog[0]==='sog'&&R.sog[1]&&R.sog[2]&&R.sog[3]==='sog',JSON.stringify(R.sog));
 T('eta','réglage : fenêtre 20 min prise en compte ; bornes 5–30 min ; valeur inconnue ramenée au défaut',R.w[0]===20&&R.w[1]===20&&R.clamp===30&&R.clamp2===5&&R.bad==='avg',JSON.stringify([R.w,R.clamp,R.clamp2,R.bad]))}
{// MOB : suit l'option (SOG, sinon VMC instantanée), sans historique
 const R=await p.evaluate(([T0,lat0,lon0,dl])=>{CLK.v=T0;CLK.base=Date.now();CLK.k=0;set('lat',lat0);set('lon',lon0);set('sog',6);set('cog',45);const out={};
  cfg.etaMode='sog';out.sog=ETA.toward({lat:lat0,lon:lon0},{lat:lat0+dl,lon:lon0});cfg.etaMode='vmc';out.vmc=ETA.toward({lat:lat0,lon:lon0},{lat:lat0+dl,lon:lon0});cfg.etaMode='avg';out.avg=ETA.toward({lat:lat0,lon:lon0},{lat:lat0+dl,lon:lon0});
  set('cog',180);out.away=ETA.toward({lat:lat0,lon:lon0},{lat:lat0+dl,lon:lon0});cfg.etaMode='avg';return out},[T0,lat0,lon0,dl]);
 T('eta','MOB : méthode SOG = 10 NM / 6 nd = 100 min ; méthodes VMC = 10 / (6 cos 45°) ; en s\'éloignant : pas de temps',near(R.sog,100,0.2)&&near(R.vmc,10/(6*Math.cos(Math.PI/4))*60,0.4)&&near(R.avg,R.vmc,1e-9)&&R.away==null,JSON.stringify(R))}
/* ---------- 5 langues ---------- */
{const keys=['VMC lissée','vitesse fond (SOG)','d’après le routage','VMC instantanée (lissage en cours)','routage indisponible','tu t’éloignes du point','progression trop faible vers le point','à l’arrêt','aucun point de route visé','Heure d\'arrivée','Calcul de l\'heure d\'arrivée et du temps restant','D\'après le routage'];
 const R=await p.evaluate(async keys=>{const out={};for(const l of ['nl','en','de','es']){I18N.setLang(l);out[l]=keys.map(k=>tr(k))}I18N.setLang('fr');return out},keys);
 const ok=Object.values(R).every(a=>a.every((t,i)=>t&&t!==keys[i]));T('eta','étiquettes, messages et réglages traduits en NL, EN, DE, ES (aucune clé restée en français)',ok,Object.entries(R).map(([l,a])=>l+':'+a.filter((t,i)=>t===keys[i]).length).join(' '))}
};
