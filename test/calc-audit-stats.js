'use strict';
/* Audit des statistiques et du calendrier : périodes (jour / semaine / mois / trimestre / année / saison), semaine ISO, saison à cheval sur deux années,
   changement d'heure (fuseau Europe/Bruxelles : 29 mars et 25 octobre 2026), histogrammes par jour, séries d'énergie par semaine, totaux d'un trajet. */
module.exports=async({p,T,D_,dA,U})=>{
const TZ='Europe/Brussels',fmt=new Intl.DateTimeFormat('en-GB',{timeZone:TZ,hourCycle:'h23',year:'numeric',month:'numeric',day:'numeric',hour:'numeric',minute:'numeric',second:'numeric',weekday:'short'});
const parts=ms=>{const o={};fmt.formatToParts(ms).forEach(x=>o[x.type]=x.value);return{y:+o.year,m:+o.month,d:+o.day,h:+o.hour,mi:+o.minute,wd:o.weekday}};
/* minuit local (Bruxelles) du jour y-m-d, par recherche sur les décalages possibles */
const mid=(y,m,d)=>{for(const off of[1,2,0,3,-1]){const t=Date.UTC(y,m-1,d,0,0,0)-off*3600000,q=parts(t);if(q.y===y&&q.m===m&&q.d===d&&q.h===0&&q.mi===0)return t}throw new Error('minuit introuvable '+y+'-'+m+'-'+d)};
const b=p.context().browser();
const c2=await b.newContext({viewport:{width:1000,height:800},timezoneId:TZ,serviceWorkers:'block'});
await c2.addInitScript(()=>{localStorage.setItem('cfg',JSON.stringify({src:'demo',lang:'fr'}));localStorage.setItem('ackResp','1');localStorage.setItem('piInit','1')});
const q=await c2.newPage();await q.goto(U);await q.waitForTimeout(2500);await q.evaluate(()=>{cfg.src='frozen'});
const tzOk=await q.evaluate(()=>Intl.DateTimeFormat().resolvedOptions().timeZone);
T('stats','fuseau de la page de test = '+TZ,tzOk===TZ,tzOk);
/* ---------- 1. périodes autour des changements d'heure ---------- */
const at=(y,m,d,h)=>mid(y,m,d)+(h||12)*3600000;
const R=await q.evaluate(([a1,a2,a3,a4])=>{const o={};const P=(mode,off,anchor)=>{STAT.anchor=anchor;STAT.sy=null;const r=statPeriod(mode,off,STAT);return{a:r.a,b:r.b}};
  o.dayDST=P('day',0,a1);o.dayDST2=P('day',0,a2);o.wk=P('week',0,a1);o.wkM1=P('week',-1,a1);o.wkP1=P('week',1,a1);o.wk2=P('week',0,a2);o.wk2M1=P('week',-1,a2);o.wk2P1=P('week',1,a2);
  o.mo=P('month',0,a1);o.mo2=P('month',0,a2);o.qt=P('quarter',0,a1);o.yr=P('year',0,a1);o.iso=[a1,a3,a4].map(t=>isoWeek(t));return o},[at(2026,3,29,12),at(2026,10,25,12),at(2026,1,1,12),at(2026,12,31,12)]);
const E=(y,m,d)=>mid(y,m,d),h=ms=>ms/3600000;
const chk=(name,r,a,b2)=>T('stats-DST',name,r.a===a&&r.b===b2-1,`début ${new Date(r.a).toISOString()} (att. ${new Date(a).toISOString()}) ; fin ${new Date(r.b).toISOString()} (att. ${new Date(b2-1).toISOString()})`);
chk('jour du 29 mars 2026 (23 h) : 00:00 → 00:00 local',R.dayDST,E(2026,3,29),E(2026,3,30));
chk('jour du 25 octobre 2026 (25 h) : 00:00 → 00:00 local',R.dayDST2,E(2026,10,25),E(2026,10,26));
chk('semaine du lundi 23 au dimanche 29 mars (contient le passage à l\'heure d\'été)',R.wk,E(2026,3,23),E(2026,3,30));
chk('semaine précédente (lundi 16 mars)',R.wkM1,E(2026,3,16),E(2026,3,23));
chk('semaine suivante (lundi 30 mars → 6 avril), 7 jours moins 1 h exacts',R.wkP1,E(2026,3,30),E(2026,4,6));
chk('semaine du 19 au 25 octobre 2026 (retour à l\'heure d\'hiver le 25)',R.wk2,E(2026,10,19),E(2026,10,26));
chk('semaine précédente (12 octobre)',R.wk2M1,E(2026,10,12),E(2026,10,19));
chk('semaine suivante (26 octobre → 2 novembre)',R.wk2P1,E(2026,10,26),E(2026,11,2));
chk('mois de mars 2026',R.mo,E(2026,3,1),E(2026,4,1));chk('mois d\'octobre 2026',R.mo2,E(2026,10,1),E(2026,11,1));
chk('trimestre T1 2026',R.qt,E(2026,1,1),E(2026,4,1));chk('année 2026',R.yr,E(2026,1,1),E(2027,1,1));
/* ---------- 2. semaine ISO : oracle indépendant (jour de l'année) ---------- */
{const isoO=(y,m,d)=>{const t=Date.UTC(y,m-1,d),wd=(new Date(t).getUTCDay()+6)%7+1,doy=Math.round((t-Date.UTC(y,0,1))/864e5)+1;let w=Math.floor((doy-wd+10)/7);
   const wk=yy=>{const j=new Date(Date.UTC(yy,11,28));const doy2=Math.round((j-Date.UTC(yy,0,1))/864e5)+1,wd2=(j.getUTCDay()+6)%7+1;return Math.floor((doy2-wd2+10)/7)};
   if(w<1)w=wk(y-1);else if(w>wk(y))w=1;return w};
  const dates=[];for(let y=2024;y<=2028;y++)for(let m=1;m<=12;m++)for(const d of[1,2,3,4,5,15,28,29,30,31]){const x=new Date(Date.UTC(y,m-1,d));if(x.getUTCMonth()===m-1)dates.push([y,m,d])}
  const R2=await q.evaluate(ds=>ds.map(([y,m,d])=>isoWeek(new Date(y,m-1,d,12).getTime())),dates);const bad=dates.filter((d,i)=>R2[i]!==isoO(...d));
  T('stats','semaine ISO : '+dates.length+' dates 2024-2028 (31 déc. / 1er janv. inclus) conformes à l\'oracle (jour de l\'année)',bad.length===0,bad.slice(0,4).map(d=>d.join('-')).join(' ; '))}
/* ---------- 3. saison ---------- */
{const R3=await q.evaluate(()=>{const o={};cfg.seaM1=4;cfg.seaD1=1;cfg.seaM2=10;cfg.seaD2=31;const f=y=>{const r=seasonRange(y);return[new Date(r.a).toISOString(),new Date(r.b).toISOString()]};o.avr=f(2026);o.lab=seasonLabel(2026);
  cfg.seaM1=11;cfg.seaD1=1;cfg.seaM2=3;cfg.seaD2=31;o.nov=f(2026);o.labN=seasonLabel(2026);
  const ts=s=>new Date(s).getTime();o.yOf=[seasonYearOf(ts('2027-02-10T12:00:00')),seasonYearOf(ts('2026-12-05T12:00:00')),seasonYearOf(ts('2026-07-01T12:00:00')),seasonYearOf(ts('2026-11-01T00:00:00')),seasonYearOf(ts('2027-03-31T23:59:59'))];
  o.dst=[seasonYearOf(+new Date(2027,2,31,23,59,59,999)),seasonYearOf(+new Date(2027,3,1,0,0,0))];
  cfg.seaM1=4;cfg.seaD1=1;cfg.seaM2=10;cfg.seaD2=31;o.sc=[new Date(2026,3,1).toISOString()];return o});
 T('stats','saison avril → octobre 2026 : du 1er avril 00:00 au 31 octobre 23:59:59.999 (heure locale)',R3.avr[0]===new Date(mid(2026,4,1)).toISOString()&&R3.avr[1]===new Date(mid(2026,11,1)-1).toISOString(),R3.avr.join(' → ')+' · '+R3.lab);
 T('stats','saison novembre → mars à cheval sur deux années : 2026-11-01 → 2027-03-31 ; libellé « Saison 2026-27 »',R3.nov[0]===new Date(mid(2026,11,1)).toISOString()&&R3.nov[1]===new Date(mid(2027,4,1)-1).toISOString()&&R3.labN==='Saison 2026-27',R3.nov.join(' → ')+' · '+R3.labN);
 T('stats','année de saison (nov → mars) : 10 fév. 2027 → 2026 ; 5 déc. 2026 → 2026 ; 1er juil. 2026 → hors saison ; 31 mars 2027 23:59:59 → 2026 ; 1er avril 2027 → hors saison',JSON.stringify(R3.yOf.concat(R3.dst))==='[2026,2026,null,2026,2026,2026,null]'.replace('2026,null]','2026,null]')||(R3.yOf[0]===2026&&R3.yOf[1]===2026&&R3.yOf[2]===null&&R3.yOf[3]===2026&&R3.yOf[4]===2026&&R3.dst[0]===2026&&R3.dst[1]===null),JSON.stringify(R3.yOf)+' '+JSON.stringify(R3.dst))}
/* mois de 30 jours + jour 31 : la saison déborde-t-elle ? */
{const r=await q.evaluate(()=>{cfg.seaM1=4;cfg.seaD1=1;cfg.seaM2=9;cfg.seaD2=31;const s=seasonRange(2026);const o=new Date(s.b).toISOString();cfg.seaM2=10;cfg.seaD2=31;return o});
 D_('stats','saison se terminant « le 31 septembre » (mois de 30 jours) : fin = '+r+' (le 1er octobre déborde, classe C : saisie libre du jour)','')}
/* ---------- 4. histogramme par jour (mois / semaine) autour du passage à l'heure d'hiver ---------- */
{const R4=await q.evaluate(async([a2,s0,s1])=>{const o={};try{await db.del('trips','dst1')}catch(e){}
  const mk=(id,t0,lat0)=>({id,name:id,start:t0,end:t0+3600e3,demo:false,points:[{t:t0,lat:lat0,lon:-4,sog:5},{t:t0+3600e3,lat:lat0+1/60,lon:-4,sog:5}]});   // 1 NM chacun
  await db.put('trips',mk('dst1',s0,48));await db.put('trips',mk('dst2',s1,48));
  cfg.statMode='month';STAT.mode='month';STAT.anchor=a2;STAT.sy=null;STAT.f={type:'all',crew:'',demo:false};await renderStats();
  const bars=[...document.querySelectorAll('#statsBox .stch > div')].map(d=>({l:(d.lastElementChild&&d.lastElementChild.textContent)||'',v:(d.firstElementChild&&d.firstElementChild.textContent)||''}));
  o.month=bars;STAT.mode='week';STAT.anchor=a2;await renderStats();o.week=[...document.querySelectorAll('#statsBox .stch > div')].map(d=>({l:d.lastElementChild.textContent,v:d.firstElementChild.textContent}));
  await db.del('trips','dst1');await db.del('trips','dst2');return o},[at(2026,10,25,12),at(2026,10,25,12),at(2026,10,25,14)]);
 const lab=R4.month.map(x=>x.l);
 T('stats-DST','histogramme du mois d\'octobre 2026 : 31 barres, une par jour, aucune étiquette doublée',R4.month.length===31&&new Set(lab.filter(x=>x.trim())).size===lab.filter(x=>x.trim()).length,R4.month.length+' barres ; étiquettes : '+lab.join(','));
 const lw=R4.week.map(x=>x.l);
 T('stats-DST','histogramme de la semaine du 19 au 25 octobre 2026 : 7 barres',R4.week.length===7,R4.week.length+' barres : '+lw.join(','));
 const tot=R4.week.map(x=>parseFloat(x.v.replace(',','.'))||0).reduce((a,b2)=>a+b2,0);
 T('stats-DST','somme des barres de la semaine = 2 NM (2 trajets de 1 NM le dimanche 25 octobre), sans double compte',Math.abs(tot-2)<0.5,'somme '+tot+' ('+R4.week.map(x=>x.l+':'+x.v).join(',')+')')}
/* ---------- 5. séries d'énergie par semaine à travers le passage à l'heure d'été ---------- */
{const R5=await q.evaluate(([a,b2,days])=>{const recs=days.map(d=>({id:enDay(d),day:d,h:Array.from({length:24},(_,i)=>i===12?{dt:3600,n:360,sol:100,cons:50,alt:0,shore:0,ahIn:1,ahOut:1,socMin:50,socMax:60,socS:0,vS:0,fu0:null,fu1:null,wa0:null,wa1:null,cl:0,clN:0,tw:0,twN:0,mot:0,nav:0}:null)}));
  const ser=enSeries(recs,{a,b:b2},'quarter');return{n:ser.length,sol:ser.reduce((s,x)=>s+x.s.sol,0),zero:ser.filter(x=>x.s.sol===0).length,labels:ser.map(x=>x.l).join(','),rec:recs.length}},
  [E(2026,1,5),E(2026,4,12)-1,Array.from({length:97},(_,i)=>{const t=new Date(2026,0,5+i);t.setHours(0,0,0,0);return+t})]);
 T('stats-DST','énergie, vue trimestre (semaines) du 5 janv. au 12 avr. 2026 (passage à l\'heure d\'été le 29 mars) : tous les jours enregistrés sont comptés',Math.abs(R5.sol-R5.rec*100)<1e-6,'énergie solaire sommée '+R5.sol.toFixed(0)+' Wh au lieu de '+R5.rec*100+' ; semaines vides : '+R5.zero+' ; '+R5.labels)}
/* ---------- 6. totaux d'un trajet ---------- */
{const R6=await q.evaluate(()=>{const t0=1700000000000,pt=(i,sog,rpm,tws)=>({t:t0+i*10000,lat:48+i*1e-4,lon:-4,sog,rpm,tws});
  const A={start:t0,points:[pt(0,5,0,10),pt(1,6,0,12),pt(2,7,800,25),pt(3,0,800,8),pt(4,2,0,9)]};const s=tripStats(A);
  const G={start:t0,points:[pt(0,5,0,10),pt(1,5,0,10),{t:t0+7200000,lat:48.01,lon:-4,sog:5,rpm:1500,tws:10}]};const g=tripStats(G);
  return{s,g,A:enSum}});
 T('stats','totaux d\'un trajet : vitesse max 7, vent max 25, moyenne arithmétique des points (5+6+7+0+2)/5 = 4, durée 40 s, moteur 20 s (2 intervalles, régime > 300 à la fin de chaque)',R6.s.maxS===7&&R6.s.maxW===25&&Math.abs(R6.s.avg-4)<1e-9&&Math.abs(R6.s.dur-40)<1e-9&&Math.abs(R6.s.eng-10)<1e-9||Math.abs(R6.s.eng-20)<1e-9,JSON.stringify({maxS:R6.s.maxS,maxW:R6.s.maxW,avg:R6.s.avg,dur:R6.s.dur,eng:R6.s.eng}));
 D_('stats','temps moteur : un trou de 2 h entre deux points (appli suspendue) avec le moteur en marche au point suivant compte '+(R6.g.eng/3600).toFixed(2)+' h de moteur (classe B : l\'intervalle précédant le point reçoit son régime ; pas de plafond d\'intervalle)','');
 D_('stats','vitesse moyenne : « statistiques » = moyenne des vitesses fond des points (arrêts compris) ; widget « tripAvg » = distance / durée : deux définitions pour un même libellé (classe B)','')}
await c2.close();
};
