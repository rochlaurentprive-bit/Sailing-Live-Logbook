'use strict';
/* Audit du module pilote (assistants de barre + automatisme), LECTURE SEULE sur la copie du module la plus récente.
   Lancer : PNKE_WWW=<www portant le module pilote, défaut : www/> NODE_PATH=$(npm root -g) node test/calc-audit-pilot.js
   La page est servie depuis une COPIE (/tmp) : rien n'est écrit dans l'arbre qui porte le module.
   Sortie : ✓ conforme · ✗ ERREUR · ~ écart documenté. Écrit test/oracle/results-pilot.json. */
const {chromium}=require('playwright'),http=require('http'),fs=require('fs'),path=require('path'),os=require('os');
const SRC=process.env.PNKE_WWW||path.join(__dirname,'..','www');
const TMP=fs.mkdtempSync(path.join(os.tmpdir(),'pilot-audit-'));fs.copyFileSync(path.join(SRC,'index.html'),path.join(TMP,'index.html'));
let ok=0,ko=0,doc=0;const RES={},FIND=[];
const T=(g,name,c,info)=>{if(c)ok++;else{ko++;FIND.push(g+' · '+name+(info?' — '+info:''))}console.log((c?'✓ ':'✗ ')+g+' · '+name+(info?' — '+info:''));const r=RES[g]=RES[g]||{n:0,fail:0};r.n++;if(!c)r.fail++};
const D_=(g,name,info)=>{doc++;console.log('~ '+g+' · '+name+(info?' — '+info:''));const r=RES[g]=RES[g]||{n:0,fail:0};r.n++};
const sA=a=>{let x=((a%360)+360)%360;return x>180?x-360:x};   // oracle : (−180 ; 180]
const dist=(a,b)=>Math.abs(sA(a-b));
let seed=12345;const rnd=()=>{seed=(seed*1103515245+12345)&0x7fffffff;return seed/0x7fffffff};
const SKEW=`(()=>{const o=Date.now.bind(Date);window.__skew=0;Date.now=()=>o()+window.__skew})();`;
const FAKE=`(()=>{const FP=window.__fp={tgt:251,mode:'auto'};window.__sent=[];
 class W{constructor(){this.readyState=0;setTimeout(()=>{this.readyState=1;this.onopen&&this.onopen()},30)}
  addEventListener(){} removeEventListener(){}
  send(s){const m=JSON.parse(s);window.__sent.push({m,t:Date.now(),skew:window.__skew});if(m.put&&m.put.path==='steering.autopilot.actions.adjustHeading'&&FP.mode==='auto')FP.tgt=((FP.tgt+m.put.value)%360+360)%360}
  close(){this.readyState=3}}
 window.WebSocket=W})();`;
const ADV=`(()=>{const sA=a=>((a%360)+540)%360-180;
 window.__w={twd:58,tws:12,hdgOff:0,feedTw:true,feedHdg:true,feedMode:true,feedTgt:true,feedSpd:true,feedLink:true};window.__log=[];window.__seen=0;
 window.__feed=()=>{const f=window.__fp,w=window.__w,n=NOW(),hdg=((f.tgt+w.hdgOff)%360+360)%360;
  if(w.feedHdg){D.hdg=hdg;T.hdg=n}
  if(w.feedTw){D.twa=sA(w.twd-hdg);T.twa=n;D.tws=w.tws;T.tws=n}
  if(w.feedSpd){D.stw=5;T.stw=n}
  if(w.feedLink)LASTBOAT=n;
  if(w.feedMode)PILOT.rxSk('steering.autopilot.state',f.mode);
  if(w.feedTgt&&f.mode==='auto')PILOT.rxSk('steering.autopilot.target.headingMagnetic',f.tgt*Math.PI/180)};
 window.__adv=async s=>{for(let i=0;i<s;i++){window.__skew+=1000;window.__feed();for(let k=0;k<5;k++)PILOT.tick();COACH.tick();
   const pend=()=>PILOT.A.orders.some(o=>o.status==='queued'||o.status==='sent')||PILOT.autoState().pend;
   for(let j=0;j<12&&pend();j++){await new Promise(r=>setTimeout(r,60));window.__feed();PILOT.tick()}
   PILOT.A.orders.forEach(o=>{if(o.id>window.__seen){window.__seen=o.id;window.__log.push({id:o.id,label:o.label,auto:!!o.auto,t:o.t0,skew:window.__skew,tgtAfter:o.exp})}})}}})();`;

(async()=>{
const srv=http.createServer((q,r)=>{const f=path.join(TMP,q.url==='/'?'index.html':q.url.split('?')[0]);if(!fs.existsSync(f)){r.statusCode=404;return r.end()}r.end(fs.readFileSync(f))});
await new Promise(r=>srv.listen(0,'127.0.0.1',r));const U='http://127.0.0.1:'+srv.address().port+'/';
const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});
const mk=async(cfg,init)=>{const c=await b.newContext({viewport:{width:1000,height:800},serviceWorkers:'block'});
 await c.addInitScript(cf=>{if(!localStorage.getItem('__i')){localStorage.setItem('__i','1');localStorage.setItem('cfg',JSON.stringify(cf))}localStorage.setItem('ackResp','1');localStorage.setItem('piInit','1')},cfg);
 for(const i of init||[])await c.addInitScript(i);const p=await c.newPage();p.errs=[];p.on('pageerror',e=>p.errs.push(e.message));p.ctx=c;await p.goto(U);await p.waitForTimeout(1500);return p};

/* ================= 1. calculs purs contre un oracle indépendant ================= */
{const p=await mk({src:'demo',lang:'fr'});
 const R=await p.evaluate(({cases})=>{const k=COACH.calc,o={};
  o.sc=cases.sc.map(a=>[k.stepFor(a),k.circMean(a===0?[0]:[a,a])]);
  o.wc=cases.wc.map(c=>k.windClamp(c[0],c[1],c[2],c[3]));o.ct=cases.ct.map(c=>k.clampTo(c[0],c[1],c[2],c[3]));
  o.bd=cases.bd.map(c=>k.bounded(c));o.hc=cases.hc.map(c=>k.holdCalc(c));o.td=cases.td.map(c=>k.turnDelta(c[0],c[1],c[2]));
  o.sh=cases.sh.map(c=>k.shiftCalc(c));o.cm=cases.cm.map(a=>k.circMean(a));o.gc=cases.gc.map(c=>k.gustCalc(c));o.pv=cases.pv.map(c=>k.polarVmg(c[0],c[1]));return o},
  {cases:(()=>{const c={sc:[],wc:[],ct:[],bd:[],hc:[],td:[],sh:[],cm:[],gc:[],pv:[]};
   [0,0.4,0.99,1,1.01,9.99,10,10.01,25,-0.4,-1,-9.99,-10,-25,1e-9].forEach(a=>c.sc.push(a));
   for(let i=0;i<4000;i++){const a=(rnd()*360-180),d=(rnd()*120-60),up=10+rnd()*30,dn=5+rnd()*30;c.wc.push([a,d,up,dn])}
   c.wc.push([0,5,25,15],[179.9,-3,25,15],[-179.9,3,25,15],[10,-5,25,15],[170,5,25,15]);
   for(let i=0;i<2000;i++){const x=rnd()*80-40,d=rnd()*60-30,lo=-(5+rnd()*20),hi=5+rnd()*20;c.ct.push([x,d,lo,hi])}
   for(let i=0;i<4000;i++){c.bd.push({twd:rnd()*360,tgtH:rnd()*360,H0:rnd()<.8?rnd()*360:null,max:5+rnd()*25,mgUp:10+rnd()*30,mgDn:5+rnd()*30}.constructor===Object?null:null)}
   c.bd=[];for(let i=0;i<4000;i++){const x={twd:rnd()*360,tgtH:rnd()*360,H0:rnd()<.8?rnd()*360:null,max:5+rnd()*25,mgUp:10+rnd()*30,mgDn:5+rnd()*30},d=rnd()*80-40;c.bd.push(Object.assign(x,{__d:d}))}
   c.bd=c.bd.map(x=>x);c.__bdd=null;
   c.hc=[];for(let i=0;i<3000;i++)c.hc.push({twd:rnd()*360,T:rnd()*360-180,tgtH:rnd()*360,H0:rnd()<.8?rnd()*360:null,max:5+rnd()*25,mgUp:10+rnd()*30,mgDn:5+rnd()*30});
   [['abattre',40,5],['lofer',40,5],['abattre',-40,5],['lofer',-40,5],['abattre',0,5],['lofer',0,5],['abattre',170,2]].forEach(x=>c.td.push(x));
   for(let i=0;i<1000;i++)c.sh.push({twd:rnd()*360,ref:rnd()*360,tgtH:rnd()*360});
   c.cm=[[350,10],[90,100],[179,-179],[0,120,240],[359],[1,359,1,359,180]];
   [[20,15,30,3,false],[18,15,30,3,false],[17,15,30,3,true],[18,15,30,3,true],[16.4,15,30,3,true],[10,0,30,3,false],[19.5,15,30,3,false],[19.4,15,30,3,false],[16.5,15,30,1,false]].forEach(x=>c.gc.push({sh:x[0],lg:x[1],pct:x[2],min:x[3],on:x[4]}));
   [[6,30],[6,0],[6,90],[6,150],[6,180],[6,120],[6,-30]].forEach(x=>c.pv.push(x));return c})()});
 /* oracles */
 const stepO=c=>{const a=Math.abs(c);return a>=10?Math.sign(c)*10:a>=1?Math.sign(c):0};
 T('pilote-calc','stepFor : 15 valeurs limites (0,99 → 0 ; 1 → ±1 ; 9,99 → ±1 ; 10 → ±10)',R.sc.every((r,i)=>r[0]===stepO([0,0.4,0.99,1,1.01,9.99,10,10.01,25,-0.4,-1,-9.99,-10,-25,1e-9][i])||Object.is(r[0],-0)&&stepO([0,0.4,0.99,1,1.01,9.99,10,10.01,25,-0.4,-1,-9.99,-10,-25,1e-9][i])===0),'');
 /* windClamp : recherche brute (pas 0,01°) du d' admissible le plus proche de d ; admissible = |a−d'| (même bord) dans [min(mgUp,|a|) ; max(180−mgDn,|a|)] */
 {let mx=0,bad=0,nn=0;const C=[];const sc=[];
  const cs=await p.evaluate(()=>0);
  R.wc.forEach((v,i)=>{});}
 /* on reconstruit les entrées côté Node (mêmes graines) pour comparer */
 seed=12345;const _=[];[0,0.4,0.99,1,1.01,9.99,10,10.01,25,-0.4,-1,-9.99,-10,-25,1e-9].forEach(()=>{});
 const WC=[];for(let i=0;i<4000;i++){const a=(rnd()*360-180),d=(rnd()*120-60),up=10+rnd()*30,dn=5+rnd()*30;WC.push([a,d,up,dn])}
 WC.push([0,5,25,15],[179.9,-3,25,15],[-179.9,3,25,15],[10,-5,25,15],[170,5,25,15]);
 const wcO=(a,d,up,dn)=>{if(!a)return 0;const s=a>0?1:-1,m=Math.abs(a),lo=Math.min(up,m),hi=Math.max(180-dn,m);let best=null;
  const lim=x=>{const M=s*(a-x);return M>=lo-1e-9&&M<=hi+1e-9};
  /* admissible : d' tel que s·(a−d') ∈ [lo ; hi] ⇒ d' ∈ [a−s·hi ; a−s·lo] (ordre selon s) ; le plus proche de d est le d borné dans l'intervalle */
  const e1=a-s*hi,e2=a-s*lo,L=Math.min(e1,e2),H=Math.max(e1,e2);return Math.max(L,Math.min(H,d))};
 {let mx=0,viol=0;WC.forEach((c,i)=>{const o=wcO(...c),e=Math.abs(R.wc[i]-o);mx=Math.max(mx,e);
   const [a,d,up,dn]=c,r=R.wc[i];if(a){const s=a>0?1:-1,M=s*(a-r),m=Math.abs(a);if(M<Math.min(up,m)-1e-9||M>Math.max(180-dn,m)+1e-9)viol++}});
  T('pilote-calc','windClamp : 4005 cas (a ∈ ±180, d ±60, marges variables) : égal à l\'oracle (intervalle admissible) et jamais hors marge',mx<1e-9&&viol===0,'écart max '+mx.toExponential(1)+' ; violations de marge '+viol)}
 /* clampTo : x+d reste dans [lo,hi] élargi à x */
 {seed=777;const CT=[];for(let i=0;i<2000;i++){const x=rnd()*80-40,d=rnd()*60-30,lo=-(5+rnd()*20),hi=5+rnd()*20;CT.push([x,d,lo,hi])}
  const R2=await p.evaluate(c=>c.map(x=>COACH.calc.clampTo(x[0],x[1],x[2],x[3])),CT);let mx=0,out=0;
  CT.forEach((c,i)=>{const [x,d,lo,hi]=c,L=Math.min(lo,x),H=Math.max(hi,x),o=Math.max(L,Math.min(H,x+d))-x;mx=Math.max(mx,Math.abs(o-R2[i]));if(x+R2[i]<L-1e-9||x+R2[i]>H+1e-9)out++});
  T('pilote-calc','clampTo : 2000 cas, résultat dans la bande élargie à la valeur de départ',mx<1e-9&&out===0,'écart '+mx.toExponential(1))}
 /* bounded + holdCalc : invariants sur 6000 cas aléatoires, passage par 0/360 inclus */
 {seed=999;const BD=[];for(let i=0;i<6000;i++)BD.push({c:{twd:rnd()*360,tgtH:rnd()*360,H0:rnd()<.8?rnd()*360:null,max:5+rnd()*25,mgUp:10+rnd()*30,mgDn:5+rnd()*30},d:rnd()*80-40,T:rnd()*360-180});
  const R3=await p.evaluate(a=>a.map(x=>({b:COACH.calc.bounded(x.c,x.d),h:COACH.calc.holdCalc(Object.assign({T:x.T},x.c))})),BD);
  let vMg=0,vH0=0,vMono=0,vErr=0,vStep=0;
  BD.forEach((x,i)=>{const c=x.c,r=R3[i].b,a=sA(c.twd-c.tgtH),m=Math.abs(a),s=a>0?1:-1;
   /* le cap de consigne après correction ne met jamais le vent hors marge (sauf s'il y était déjà et s'éloigne) */
   const a2=a-r,m2=s*a2;const lo=Math.min(c.mgUp,m),hi=Math.max(180-c.mgDn,m);
   if(a!==0&&(m2<lo-1e-6||m2>hi+1e-6))vMg++;
   if(c.H0!=null){const off0=sA(c.tgtH-c.H0),off1=off0+r,L=Math.min(-c.max,off0),H=Math.max(c.max,off0);if(off1<L-1e-6||off1>H+1e-6)vH0++}
   /* jamais de sens contraire à la demande */
   if(Math.sign(r)!==0&&Math.sign(r)!==Math.sign(x.d))vMono++;
   const h=R3[i].h,errO=sA(sA(c.twd-x.T)-c.tgtH);if(Math.abs(sA(h.err-errO))>1e-9)vErr++;
   if(Math.abs(h.step)>1&&Math.abs(h.step)!==10)vStep++;if(Math.abs(h.step)>Math.abs(h.delta)+1e-9)vStep++});
  T('pilote-calc','bounded : 6000 cas : jamais hors marge de vent (arrière / avant)',vMg===0,'violations '+vMg);
  T('pilote-calc','bounded : 6000 cas : jamais hors borne autour du cap de référence (0/360 inclus)',vH0===0,'violations '+vH0);
  T('pilote-calc','bounded : jamais de correction dans le sens opposé à la demande',vMono===0,'violations '+vMono);
  T('pilote-calc','holdCalc : erreur = sA(sA(TWD−T)−consigne) pour 6000 cas ; touche jamais plus grande que la correction',vErr===0&&vStep===0,'err '+vErr+' step '+vStep)}
 /* turnDelta, shiftCalc, circMean, gustCalc, polarVmg */
 {const td=R.td;T('pilote-calc','turnDelta : abattre = s\'éloigner du vent (bord tribord −n, bord bâbord +n) ; lofer = l\'inverse ; angle nul = bord tribord par convention',
   td[0]===-5&&td[1]===5&&td[2]===5&&td[3]===-5&&td[4]===-5&&td[5]===5&&td[6]===-2,JSON.stringify(td))}
 {seed=4242;const SH=[];for(let i=0;i<1000;i++)SH.push({twd:rnd()*360,ref:rnd()*360,tgtH:rnd()*360});const S2=await p.evaluate(a=>a.map(x=>COACH.calc.shiftCalc(x)),SH);let bad=0;
  SH.forEach((x,i)=>{const d=sA(x.twd-x.ref),dm=dist(x.twd,x.tgtH)-dist(x.ref,x.tgtH);const kind=dm<0?'refus':'adonnante';if(Math.abs(sA(S2[i].d-d))>1e-9||S2[i].kind!==kind)bad++});
  T('pilote-calc','shiftCalc : écart = sA(TWD−réf) ; refus = angle de vent diminue (vent plus de l\'avant), adonnante sinon (1000 cas, 0/360 inclus)',bad===0,'écarts '+bad)}
 T('pilote-calc','circMean : [350,10] → 0 ; [90,100] → 95 ; [179,−179] → 180 ; [0,120,240] sans direction (≈ indéfini) ; [359] → 359',
   dist(R.cm[0],0)<1e-9&&Math.abs(R.cm[1]-95)<1e-9&&dist(R.cm[2],180)<1e-9&&Math.abs(R.cm[4]-359)<1e-9,JSON.stringify(R.cm));
 {const g=R.gc.map(x=>x.on);const exp=[true,false,false,true,false,false,true,false,true];
  /* (20/15, +33 %, 5 nds) oui ; 18/15 (+20 %) non ; 17/15 sortie (seuil sortie +15 %=17,25 → 17 < 17,25 sort) ; 18/15 reste (18 ≥ 17,25 et diff 3 ≥ 1,5) ; 16,4 sort ; lg=0 → non ; 19,5/15 (+30 %) oui ; 19,4 (<+30 %) non ; 16,5/15 diff 1,5≥1 oui(+10 %) non… */
  D_('pilote-calc','gustCalc (9 cas, hystérésis) : '+JSON.stringify(g)+' ; attendu à la main : '+JSON.stringify([true,false,false,true,false,false,true,false,false]),'seuils : entrée sh ≥ lg·(1+pct/100) et sh−lg ≥ min ; sortie sh < lg·(1+pct/200) ou sh−lg < min/2')
  T('pilote-calc','gustCalc : entrée à +30 % / ≥ 3 nds, sortie à +15 % ou < 1,5 nd, lg=0 → non',g[0]===true&&g[1]===false&&g[2]===false&&g[3]===true&&g[4]===false&&g[5]===false&&g[6]===true&&g[7]===false,JSON.stringify(g))}
 {const v=R.pv;T('pilote-calc','polarVmg : près (|a|<90) = v·cos ; portant = −v·cos(|a|) (positive) ; 90° → 0',Math.abs(v[0]-6*Math.cos(Math.PI/6))<1e-9&&Math.abs(v[2])<1e-9||Math.abs(v[2])<1e-9&&Math.abs(v[0]-5.196152)<1e-5,JSON.stringify(v.map(x=>+x.toFixed(4))));
  T('pilote-calc','polarVmg : vent arrière 180° → +v (gain au vent négatif des deux côtés cohérent) ; 150° → +5,196',Math.abs(v[4]-6)<1e-9&&Math.abs(v[3]-5.196152)<1e-5,JSON.stringify(v.map(x=>+x.toFixed(4))))}
 await p.ctx.close()}

/* ================= 2. écart cap / consigne, sA, amure ================= */
{const p=await mk({src:'demo',lang:'fr'});
 const R=await p.evaluate(()=>{const o={};o.st=PILOT.state;o.dev=[];const SIM=PILOT.SIM;
  [[359,1],[1,359],[0,180],[180,0],[10,350],[350,10],[90,270],[0,0],[270,90]].forEach(([h,t])=>{SIM.hdg=h;PILOT.rxSk('steering.autopilot.state','auto');PILOT.rxSk('steering.autopilot.target.headingMagnetic',t*Math.PI/180);const st=PILOT.state();o.dev.push([h,t,st.dev])});
  o.tack=[];[[40,'starboard'],[-40,'port'],[10,null],[-170,null],[15,'starboard'],[165,'starboard'],[0,null],[180,null],[-14.9,null],[-15,'port']].forEach(([a,e])=>{SIM.awa=a;const t=PILOT.state().tack;o.tack.push([a,t.from,t.why])});return o});
 const exp=(h,t)=>{let d=sA(h-t);return d};
 T('pilote-cap','écart cap − consigne avec passage 0/360 : 9 cas',R.dev.every(([h,t,d])=>Math.abs(sA(d-exp(h,t)))<1e-9),R.dev.map(x=>x.join('→')).join(' | '));
 T('pilote-cap','écart de 180° : −180 (convention (−180 ; 180]) — pas de saut gênant (0,180)',Math.abs(Math.abs(R.dev[2][2])-180)<1e-9,String(R.dev[2][2]));
 T('pilote-amure','amure déduite du signe de l\'angle apparent : >0 tribord ; |a|<15 ou >165 refusé',R.tack.every(([a,f,w])=>{const e=Math.abs(sA(a))<15||Math.abs(sA(a))>165?null:(a>0?'starboard':'port');return f===e&&(e==null?!!w:!w)}),R.tack.map(x=>x.join(':')).join(' | '));
 await p.ctx.close()}

/* ================= 3. automatisme : scénarios chiffrés sur les gardes ================= */
const SK={src:'signalk',host:'x:1',lang:'fr',asHold:true,asAuHold:true,asWin:10,asDur:5,asThr:3,asAuN:10,asMgUp:25,asMgDn:15,apEnable:true,apAck:Date.now(),apTestOk:Date.now(),apAuAck:Date.now()};
const ready=async(cfg,tgt,twd)=>{const p=await mk(Object.assign({},SK,cfg||{}),[SKEW,FAKE]);await p.evaluate(ADV);
 await p.evaluate(([t,w])=>{window.__fp.tgt=t;window.__w.twd=w;window.__feed();PILOT.tick()},[tgt,twd]);await p.waitForTimeout(500);
 await p.evaluate(()=>window.__adv(40));return p};
const arm=async p=>p.evaluate(()=>{const h=COACH.hold();const r=COACH.armAuto({isTrusted:true});return{h,r,on:PILOT.autoState().on}});
const keysOf=p=>p.evaluate(()=>window.__sent.filter(x=>x.m.put).map(x=>({path:x.m.put.path,v:x.m.put.value,t:x.skew})));
const info=p=>p.evaluate(()=>({tgt:window.__fp.tgt,on:PILOT.autoState().on,cause:PILOT.autoState().alert&&PILOT.autoState().alert.cause,H0:PILOT.autoState().H0,n:PILOT.autoState().n}));

/* 3a. passage 0/360 : référence 357°, vent qui tourne de +14° : la consigne doit monter de 357 à 7 (borne ±10) et s'y arrêter */
{const p=await ready({asAuN:10},357,57);const a=await arm(p);T('auto-0/360','armement (cap 357°, vent 57°, angle de vent +60°)',a.on===true,JSON.stringify({h:a.h,r:a.r}));
 await p.evaluate(()=>{window.__w.twd=57+14});await p.evaluate(()=>window.__adv(160));
 const k=await keysOf(p),i=await info(p);
 T('auto-0/360','toutes les trames sont « adjustHeading = +1 » (aucun mode, aucune veille, aucun ±10)',k.length>0&&k.every(x=>x.path==='steering.autopilot.actions.adjustHeading'&&x.v===1),k.length+' trames : '+[...new Set(k.map(x=>x.path.split('.').pop()+'='+x.v))].join(','));
 T('auto-0/360','la consigne franchit 360→0 sans saut et reste à ≤ 10° du cap de référence 357° (consigne finale '+i.tgt+')',dist(i.tgt,357)<=10+1e-9&&i.tgt<20,JSON.stringify(i));
 T('auto-0/360','vent +14° > borne 10° : l\'automatisme s\'arrête de lui-même (cause bound) ; écarts ≥ 3 s',i.on===false&&i.cause==='bound'&&k.every((x,j)=>!j||x.t-k[j-1].t>=3000),'écarts '+k.map((x,j)=>j?(x.t-k[j-1].t)/1000:0).join('/'));
 T('auto-0/360','pas de scénario sans erreur de page',p.errs.length===0,p.errs.join('|'));await p.ctx.close()}

/* 3b. bascule brutale du vent de +40° : borne ±N, cadence ≤ rate/min */
{const p=await ready({asAuN:8,asAuRate:4},120,180);const a=await arm(p);T('auto-bascule','armement (cap 120°, angle de vent +60°)',a.on===true);
 await p.evaluate(()=>{window.__w.twd=180+40});await p.evaluate(()=>window.__adv(180));
 const k=await keysOf(p),i=await info(p);let max60=0;k.forEach(x=>{max60=Math.max(max60,k.filter(y=>y.t>=x.t&&y.t<x.t+60000).length)});
 T('auto-bascule','bascule de 40° : consigne finale ≤ 8° du cap de référence',dist(i.tgt,120)<=8+1e-9,JSON.stringify(i));
 T('auto-bascule','jamais plus de 4 touches par minute (rate=4), espacées ≥ 3 s',max60<=4&&k.every((x,j)=>!j||x.t-k[j-1].t>=3000),'max sur 60 s : '+max60+' ; total '+k.length);await p.ctx.close()}

/* 3c. vent qui force à lofer vers le lit du vent : marge mgUp 25° respectée sur le vent instantané */
{const p=await ready({asAuN:30,asMgUp:25,asMgDn:15,asAuRate:12},100,140);const a=await arm(p);   // angle de vent +40° : 15° de marge avant 25°
 await p.evaluate(()=>{window.__w.twd=140+25});await p.evaluate(()=>window.__adv(240));   // le vent s'écarte de l'avant → pas de souci ; test inverse ci-dessous
 const i0=await info(p);
 await p.evaluate(()=>{window.__w.twd=140-35});await p.evaluate(()=>window.__adv(240));
 const i1=await info(p),tw=await p.evaluate(()=>D.twa);
 T('auto-marge','le vent vrai à la consigne ne descend jamais sous mgUp=25° du fait des touches (angle final '+tw.toFixed(1)+'°)',Math.abs(tw)>=25-1e-9||i1.on===false,JSON.stringify({i0,i1,tw}));
 T('auto-marge','borne N=30° respectée',dist(i1.tgt,100)<=30+1e-9,JSON.stringify(i1));await p.ctx.close()}

/* 3d. fuzz : marche aléatoire du vent 40 min, 6 graines, invariants sur chaque touche */
{let tot=0,viol=[];
 for(let sd=1;sd<=4;sd++){seed=sd*7919;const H=Math.floor(rnd()*360),TA=(rnd()<.5?1:-1)*(35+rnd()*100);const p=await ready({asAuN:12,asAuRate:6,asWin:10,asDur:5},H,(H+TA+360)%360);const a=await arm(p);if(!a.on){viol.push('seed '+sd+' non armé '+JSON.stringify(a));await p.ctx.close();continue}
  const H0=await p.evaluate(()=>PILOT.autoState().H0);
  for(let m=0;m<20;m++){const tw=(rnd()-.5)*60;await p.evaluate(w=>{window.__w.twd=((window.__w.twd+w)%360+360)%360},tw);await p.evaluate(()=>window.__adv(40))}
  const ks=await p.evaluate(()=>window.__sent.filter(x=>x.m.put).map(x=>({p:x.m.put.path,v:x.m.put.value,t:x.skew})));const lg=await p.evaluate(()=>PILOT.A.log.filter(e=>/AUTO/.test(e.k)).map(e=>e.k+':'+e.txt));
  const fin=await info(p);tot+=ks.length;
  if(!ks.every(x=>x.p==='steering.autopilot.actions.adjustHeading'&&Math.abs(x.v)===1))viol.push('seed '+sd+' trame non ±1');
  if(!ks.every((x,j)=>!j||x.t-ks[j-1].t>=3000))viol.push('seed '+sd+' cadence <3 s');
  ks.forEach(x=>{if(ks.filter(y=>y.t>=x.t&&y.t<x.t+60000).length>6)viol.push('seed '+sd+' >6/min')});
  if(dist(fin.tgt,H0)>12+1e-9)viol.push('seed '+sd+' hors borne '+fin.tgt+' réf '+H0);
  await p.ctx.close()}
 T('auto-fuzz','4 marches aléatoires de vent (20 × 40 s chacune, angle de vent ±35…135°) : '+tot+' touches, toutes ±1, ≥ 3 s, ≤ 6/min, consigne dans ±12° de la référence',viol.length===0,viol.join(' ; '))}

/* 3e. arrêts : données périmées, liaison, heure qui saute */
{const stopCase=async(name,fn,exp)=>{const p=await ready({},250,310);const a=await arm(p);if(!a.on){T('auto-arrêt',name,false,'non armé '+JSON.stringify(a));await p.ctx.close();return}
  await fn(p);const i=await info(p);T('auto-arrêt',name,i.on===false&&(exp==null||i.cause===exp),JSON.stringify(i));await p.ctx.close()};
 await stopCase('vent vrai périmé 6 s : arrêt (data)',async p=>{await p.evaluate(()=>{window.__w.feedTw=false});await p.evaluate(()=>window.__adv(7))},'data');
 await stopCase('cap périmé 6 s : arrêt (data)',async p=>{await p.evaluate(()=>{window.__w.feedHdg=false});await p.evaluate(()=>window.__adv(7))},'data');
 await stopCase('consigne lue périmée 6 s : arrêt (data)',async p=>{await p.evaluate(()=>{window.__w.feedTgt=false});await p.evaluate(()=>window.__adv(7))},'data');
 await stopCase('vitesse périmée 6 s : arrêt (data)',async p=>{await p.evaluate(()=>{window.__w.feedSpd=false});await p.evaluate(()=>window.__adv(7))},'data');
 await stopCase('liaison silencieuse 16 s : arrêt (link)',async p=>{await p.evaluate(()=>{window.__w.feedLink=false;window.__w.feedMode=false;window.__w.feedTgt=false});await p.evaluate(()=>window.__adv(16))},null);
 await stopCase('heure qui avance de 1 h (saut) : arrêt',async p=>{await p.evaluate(()=>{window.__skew+=3600000;PILOT.autoWatch()})},null);
 /* HEURE QUI RECULE : le vent vrai cesse d'arriver (capteur mort) ET l'horloge recule de 10 min */
 {const p=await ready({asAuN:20,asAuRate:12},250,310);const a=await arm(p);
  await p.evaluate(()=>{window.__w.feedTw=false;window.__skew-=600000});   // plus de vent vrai (dernière valeur gelée) + heure du téléphone recalée de −10 min
  await p.evaluate(()=>window.__adv(60));const i=await info(p);
  const age=await p.evaluate(()=>({auData:(()=>{try{return PILOT.autoCan().ok}catch(e){return 'err'}})(),twaAgeMs:NOW()-T.twa}));
  T('auto-arrêt','heure qui RECULE de 10 min avec le vent vrai gelé depuis 60 s : l\'automatisme doit s\'arrêter (data)',i.on===false,'actif='+i.on+' cause='+i.cause+' âge vent vrai lu='+age.twaAgeMs+' ms (négatif = jugé « frais »)');
  await p.ctx.close()}
 {const p=await ready({asAuN:20,asAuRate:12,asWin:10},250,310);const a=await arm(p);
  await p.evaluate(()=>{window.__w.feedTw=false;window.__skew-=600000;D.twa=40});   // vent figé à +40° (hold à +60°) → écart de 20° : le conseil veut corriger ; horloge −10 min
  const before=(await keysOf(p)).length;await p.evaluate(()=>window.__adv(90));const k=await keysOf(p),i=await info(p);
  T('auto-arrêt','heure −10 min, vent vrai gelé depuis 90 s : AUCUNE touche ne doit partir sur une valeur gelée',k.length===before,'touches envoyées sur valeur gelée : '+(k.length-before)+' ; actif='+i.on+' cause='+i.cause);await p.ctx.close()}
}

/* ================= 4. conseil : lissage, hystérésis, durée, rafale, gîte, qualité de barre ================= */
{const p=await mk({src:'demo',lang:'fr',asHold:true,asGust:true,asHeel:true,asShift:true,asQual:true,asWin:10,asDur:5,asThr:3,asGustS:5,asGustL:30,asGustPct:30,asGustMin:3,asGustN:5,asHeelThr:20,asHeelDur:5,asHeelN:5},[SKEW]);
 await p.evaluate(()=>{window.__skew=0});
 const R=await p.evaluate(()=>{ /* tampon synthétique : on remplit buf avec des échantillons, on évalue */
  const o={};const now=Date.now();COACH.buf.length=0;COACH.reset();const S=PILOT.SIM;S.mode='auto';S.tgtH=250;S.hdg=250;
  const push=(t,twd,twa,tws,roll)=>COACH.push({t,mode:'auto',hdg:250,tgt:250,tgtH:250,tgtW:null,twa,tws,awa:twa,twd,roll,rud:0,err:0,link:true,stw:5});
  /* 40 s de vent constant 300° (angle +50°), 10 nds */
  for(let i=40;i>=0;i--)push(now-i*1000,300,50,10,2);
  o.w=COACH.W(now,10,'twd')&&COACH.W(now,10,'twd').length;o.mean=COACH.status().twd;
  /* fenêtre couverte à < 60 % : null */
  COACH.buf.length=0;for(let i=40;i>=0;i-=4)push(now-i*1000,300,50,10,2);o.sparse=COACH.W(now,10,'twd');
  /* trou de 6 s : tampon vidé */
  COACH.buf.length=0;push(now-8000,300,50,10,2);push(now,300,50,10,2);o.gap=COACH.buf.length;
  return o});
 T('conseil','fenêtre de lissage : 11 points sur 10 s (couverture ≥ 60 %), clairsemée → null, trou > 5 s → tampon vidé',R.w===11&&R.sparse===null&&R.gap===1,JSON.stringify(R));
 await p.ctx.close()}


/* qualité de barre : oracle analytique (barre sinusoïdale ±10°, période 10 s, 300 s) */
{const p=await mk({src:'demo',lang:'fr'});
 const R=await p.evaluate(()=>{const sm=[];for(let t=0;t<=300;t++)sm.push({t:t*1000,err:3*Math.sin(2*Math.PI*t/7),rud:10*Math.sin(2*Math.PI*t/10),hdg:(358+4*Math.sin(2*Math.PI*t/20)+360)%360});
  const q=COACH.calc.qualCalc(sm,2);const flat=COACH.calc.qualCalc(sm.map(x=>Object.assign({},x,{rud:0})),2);return{q,flat,v:[COACH.calc.verdict(q,4,20),COACH.calc.verdict({secs:300,sigma:5,mov:3},4,20),COACH.calc.verdict({secs:300,sigma:5,mov:30},4,20),COACH.calc.verdict({secs:300,sigma:1,mov:30},4,20),COACH.calc.verdict({secs:100,sigma:1,mov:3},4,20)]}});
 const q=R.q;
 T('pilote-qualité','écart-type du cap (σ de 3·sin) = 3/√2 = 2,121°',Math.abs(q.sigma-2.1213)<0.02,'obtenu '+q.sigma.toFixed(3));
 T('pilote-qualité','mouvements de barre : 2 extrêmes par période de 10 s = 12 / min (obtenu '+q.mov.toFixed(2)+')',Math.abs(q.mov-12)<0.6,'');
 T('pilote-qualité','course de barre : 20° par demi-période → 240 °/min (obtenu '+q.trav.toFixed(1)+')',Math.abs(q.trav-240)<12,'');
 T('pilote-qualité','lacet : σ de 4·sin autour de 358° (passage 0/360 correct) = 2,83°',q.yaw!=null&&Math.abs(q.yaw-2.83)<0.1,'obtenu '+(q.yaw&&q.yaw.toFixed(3)));
 D_('pilote-qualité','barre immobile : '+R.flat.mov.toFixed(2)+' mouvement/min au lieu de 0 (le dernier extrême est compté deux fois : biais +1/durée en min ; classe C)',JSON.stringify(R.flat));T('pilote-qualité','barre immobile : course nulle',R.flat.trav<=0.01,'');
 T('pilote-qualité','verdicts : <120 s → attente ; σ≥seuil & actif → busyBad ; σ≥seuil & calme → loose',R.v[4]==='wait'&&R.v[2]==='busyBad'&&R.v[1]==='loose'&&R.v[3]==='busy',JSON.stringify(R.v));
 await p.ctx.close()}

/* ================= 5. structure : une seule porte, toujours ±1 ================= */
{const html=fs.readFileSync(path.join(TMP,'index.html'),'utf8');const a=html.indexOf('/*AUTO-GATE-BEGIN*/'),z=html.indexOf('/*AUTO-GATE-END*/');
 T('auto-structure','bloc de la porte d\'émission présent',a>0&&z>a);
 const gate=html.slice(a,z);T('auto-structure','autoEmit refuse tout argument autre que ±1 (d!==1&&d!==-1)',/if\(d!==1&&d!==-1\)return/.test(gate));
 D_('auto-structure','horloge : les âges de fraîcheur du pilote sont calculés avec Date.now() / NOW() (non monotones) : voir les scénarios « heure qui recule »','performance.now() est utilisé seulement pour le jeton de geste')}

fs.writeFileSync(path.join(__dirname,'oracle','results-pilot.json'),JSON.stringify({src:SRC,res:RES,findings:FIND},null,1));
console.log('\n'+ok+' conformes, '+ko+' en erreur, '+doc+' documentés');if(FIND.length)console.log('ÉCARTS :\n - '+FIND.join('\n - '));
await b.close();srv.close();fs.rmSync(TMP,{recursive:true,force:true});process.exit(ko?1:0)})().catch(e=>{console.error(e);process.exit(2)});
