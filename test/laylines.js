// Laylines : calcul (cas chiffrés), prochain point de route, lissage, bascules, réglages, dessin
const {chromium}=require('playwright');(async()=>{const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});let ok=0,ko=0;const T=(n,c)=>{c?ok++:ko++;console.log((c?'✓ ':'✗ ')+n)};
const p=await b.newPage({viewport:{width:1440,height:900}});const errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.addInitScript(()=>{localStorage.setItem('ackResp','1');localStorage.setItem('piInit','1');localStorage.setItem('cfg',JSON.stringify({src:'demo',lang:'fr'}))});
await p.goto('file://'+__dirname+'/../www/index.html');await p.waitForTimeout(2000);
const near=(a,b,e)=>Math.abs(a-b)<=e;
const r=await p.evaluate(()=>{const O={mode:'manual',up:45,dn:150,f:0,cur:true,lee:0,lim:10},pos={lat:0,lon:0},N={lat:1/60,lon:0},out={};
  const v=sailSpeed(cfg.cruise||6,10,45);out.v=v;
  let R=layCalc({twd:0,tws:10,twa:45},null,pos,N,O,null);out.c1={bs:R.mk.s.brg,bp:R.mk.p.brg,a:R.sol.a,b:R.sol.b,st:R.sol.state,t1:R.sol.t1,t2:R.sol.t2,tk:R.sol.tack,up:R.mkUp};
  R=layCalc({twd:0,tws:10,twa:45},null,pos,N,{...O,lee:5},null);out.c2={bs:R.mk.s.brg,bp:R.mk.p.brg};
  R=layCalc({twd:0,tws:10,twa:45},{x:1,y:0},pos,N,O,null);out.c3={bs:R.mk.s.brg,bp:R.mk.p.brg,ss:R.mk.s.sp,sp:R.mk.p.sp,a:R.sol.a,b:R.sol.b};
  R=layCalc({twd:0,tws:10,twa:45},{x:1,y:0},pos,N,{...O,cur:false},null);out.c3b={bs:R.mk.s.brg};
  const at=(brg,d)=>({lat:d*Math.cos(brg*Math.PI/180)/60,lon:d*Math.sin(brg*Math.PI/180)/60});
  R=layCalc({twd:0,tws:10,twa:45},null,pos,at(315,1),O,null);out.c4=R.sol.state;
  R=layCalc({twd:0,tws:10,twa:45},null,pos,at(45,1),O,null);out.c5=R.sol.state;
  R=layCalc({twd:0,tws:10,twa:150},null,pos,at(180,1),O,null);out.c6={up:R.mkUp,bs:R.mk.s.brg,bp:R.mk.p.brg,st:R.sol.state,ownUp:R.ownUp,ownAng:R.ownAng};
  R=layCalc({twd:0,tws:10,twa:38},null,pos,N,{...O,mode:'actual'},null);out.c7=R.up;
  R=layCalc({twd:0,tws:10,twa:45},null,pos,N,{...O,mode:'polar'},null);out.c8={up:R.up,best:bestAngles(10).up};
  R=layCalc({twd:0,tws:10,twa:45},null,pos,N,O,[-8,12]);out.c9=R.lim?{s0:Math.atan2(R.lim.s[0].x,R.lim.s[0].y)*180/Math.PI,s1:Math.atan2(R.lim.s[1].x,R.lim.s[1].y)*180/Math.PI}:null;
  R=layCalc({twd:0,tws:10,twa:45},null,pos,null,O,null);out.c10={T:R.T,own:R.own.s.brg};
  // prochain point de route
  const W0=JSON.stringify(WP);WP.length=0;WP.push({lat:0,lon:0},{lat:0,lon:0.1},{lat:0.1,lon:0.1});
  out.t1=layTarget({lat:0.001,lon:0.03}).i;out.t2=layTarget({lat:0.03,lon:0.1005}).i;out.t3=layTarget({lat:0.0002,lon:0.0998}).i;WP.length=0;JSON.parse(W0).forEach(x=>WP.push(x));
  return out});
T('sans courant ni dérive, angles manuels 45° : laylines 315° / 045° '+r.c1.bs.toFixed(1)+' / '+r.c1.bp.toFixed(1),near(r.c1.bs,315,.01)&&near(r.c1.bp,45,.01));
T('marque 1 NM au vent : 0,707 NM sur chaque bord, virement à faire ('+r.c1.a.toFixed(3)+', '+r.c1.b.toFixed(3)+')',near(r.c1.a,.7071,.001)&&near(r.c1.b,.7071,.001)&&r.c1.st==='tack'&&r.c1.up);
T('temps = distance ÷ vitesse polaire ('+r.c1.t1.toFixed(2)+' min)',near(r.c1.t1,.7071/r.v*60,.01)&&near(r.c1.t2,r.c1.t1,.01));
T('point de virement au nord-ouest du bateau (tribord amures)',near(r.c1.tk.lat,.5/60,1e-5)&&near(r.c1.tk.lon,-.5/60,1e-5));
T('dérive 5° : laylines 310° / 050° '+r.c2.bs.toFixed(1)+' / '+r.c2.bp.toFixed(1),near(r.c2.bs,310,.01)&&near(r.c2.bp,50,.01));
{const v=r.v,ex=(a)=>((Math.atan2(v*Math.sin(a*Math.PI/180)+1,v*Math.cos(a*Math.PI/180))*180/Math.PI)+360)%360;
T('courant 1 nd portant à l\'est : routes fond '+r.c3.bs.toFixed(1)+'° / '+r.c3.bp.toFixed(1)+'° (attendu '+ex(-45).toFixed(1)+' / '+ex(45).toFixed(1)+')',near(r.c3.bs,ex(-45),.01)&&near(r.c3.bp,ex(45),.01)&&r.c3.a>r.c3.b);
T('vitesse fond plus forte sur le bord poussé par le courant',r.c3.sp>r.c3.ss)}
T('correction de courant coupée : retour à 315°',near(r.c3b.bs,315,.01));
T('marque dans l\'axe du bord en cours : « marque sur ce bord » ('+r.c4+')',r.c4==='fetch');
T('marque dans l\'axe de l\'autre bord : « layline atteinte » ('+r.c5+')',r.c5==='now');
T('marque sous le vent : angles de portant 150°, laylines 210° / 150° ('+r.c6.bs.toFixed(0)+' / '+r.c6.bp.toFixed(0)+')',!r.c6.up&&near(r.c6.bs,210,.01)&&near(r.c6.bp,150,.01)&&!r.c6.ownUp&&r.c6.ownAng===150);
T('mode « angle réel » : 38° repris du bord en cours',r.c7===38);
T('mode « polaire » : angle = meilleur gain au vent ('+r.c8.up+'°)',r.c8.up===r.c8.best);
T('zone des bascules −8° / +12° : bords tribord à '+(r.c9?r.c9.s0.toFixed(0)+'° et '+r.c9.s1.toFixed(0)+'°':'—'),r.c9&&near(r.c9.s0,-53,.01)&&near(r.c9.s1,-33,.01));
T('sans marque : laylines du bateau seulement',r.c10.T===null&&near(r.c10.own,315,.01));
T('prochain point de route : 2e point sur le 1er segment, 3e ensuite, et passage au suivant quand on y est ('+[r.t1,r.t2,r.t3]+')',r.t1===1&&r.t2===2&&r.t3===2);
// lissage et bascules à partir du tampon
const f=await p.evaluate(()=>{const t=NOW();LAY.buf.length=0;const mk=(dt,twd,cx)=>({t:t-dt*1000,x:Math.sin(twd*Math.PI/180),y:Math.cos(twd*Math.PI/180),s:12,twa:40,cx:cx?1:null,cy:cx?0:null,nohdg:false});
  for(let i=600;i>=0;i--){const twd=i>300?(i>450?352:8):(i%2?355:5);LAY.buf.push(mk(i,i===0?20:twd,true))}
  set('lat',51.6);set('lon',3.9);const o={};
  cfg.layF=30;cfg.layLim=10;let R=layNow();o.sm=R.twd;o.dev=R.dev;o.cur=R.cur;cfg.layF=0;R=layNow();o.raw=R.twd;cfg.layLim=0;R=layNow();o.nolim=R.dev;cfg.layF=30;cfg.layLim=10;return o});
T('lissage 30 s : vent moyen ≈ 000° malgré une saute à 020° ('+f.sm.toFixed(1)+'°), sans lissage : '+f.raw.toFixed(0)+'°',(near(f.sm,0,1.5)||near(f.sm,360,1.5))&&near(f.raw,20,.5));
T('bascules sur 10 min : '+(f.dev?f.dev.map(x=>x.toFixed(0)).join(' / '):'—'),f.dev&&f.dev[0]<-6&&f.dev[0]>-10&&f.dev[1]>6&&f.dev[1]<10&&f.nolim===null);
T('courant moyen repris du tampon : 1,0 nd vers 090°',f.cur&&near(f.cur.kn,1,.01)&&near(f.cur.dir,90,.1));
// dessin et réglages
await p.evaluate(()=>{go('map')});await p.waitForTimeout(2500);
const live=await p.evaluate(()=>({has:!!LAY.last,own:LAY.last&&LAY.last.own.s.brg,buf:LAY.buf.length}));T('carte en démo : laylines calculées, tampon alimenté ('+live.buf+')',live.has&&live.buf>1);
await p.evaluate(()=>{const W0=WP.length;WP.length=0;const la=D.lat,lo=D.lon,twd=LAY.last.twd*Math.PI/180;WP.push({lat:la,lon:lo},{lat:la+3*Math.cos(twd)/60,lon:lo+3*Math.sin(twd)/60/Math.cos(la*Math.PI/180)},{lat:la+6/60,lon:lo+6/60});scheduleDraw()});await p.waitForTimeout(1500);
const sol=await p.evaluate(()=>{const R=LAY.last;return R&&R.sol?{st:R.sol.state,tt:R.sol.txtTack,tm:R.sol.txtMark,i:R.T.i,lim:!!R.lim}:null});
T('marque 3 NM au vent : '+(sol?sol.tt+' | '+sol.tm:'—'),sol&&sol.st==='tack'&&/virer dans/.test(sol.tt)&&/marque dans/.test(sol.tm)&&sol.i===1);
await p.evaluate(()=>{MV.auto=false;for(let i=0;i<3;i++)document.getElementById('mZout').click()});await p.waitForTimeout(900);await p.screenshot({path:'/tmp/lay_map.png'});
await p.evaluate(()=>go('set'));await p.waitForTimeout(500);
const ui=await p.evaluate(()=>{const c=document.getElementById('layCfg');c.closest('details').open=true;c.scrollIntoView({block:'center'});const m=()=>[...c.querySelectorAll('.laym')].every(e=>e.classList.contains('hide'));const a=m();const s=document.getElementById('layMode');s.value='manual';s.dispatchEvent(new Event('change'));const b=m();
  const u=document.getElementById('layUp');u.value=42;u.dispatchEvent(new Event('change'));const o=layCfg();const r=c.getBoundingClientRect();return{a,b,up:o.up,mode:o.mode,fit:r.right<=innerWidth&&[...c.querySelectorAll('select,input')].every(e=>{const q=e.getBoundingClientRect();return q.right<=r.right+1&&(e.type==='checkbox'||q.height>=43)}),sw:document.documentElement.scrollWidth<=innerWidth}});
T('réglages : champs manuels masqués puis affichés, valeur enregistrée, rien ne déborde '+JSON.stringify(ui),ui.a&&!ui.b&&ui.up===42&&ui.mode==='manual'&&ui.fit&&ui.sw);
await p.waitForTimeout(300);await p.screenshot({path:'/tmp/lay_set.png'});
await p.setViewportSize({width:390,height:844});await p.waitForTimeout(600);await p.evaluate(()=>document.getElementById('layCfg').scrollIntoView({block:'center'}));await p.waitForTimeout(300);
T('réglages en 390 px : pas de débordement',await p.evaluate(()=>{const c=document.getElementById('layCfg').getBoundingClientRect();return c.right<=innerWidth+1&&c.left>=0&&document.documentElement.scrollWidth<=innerWidth}));
await p.screenshot({path:'/tmp/lay_set_m.png'});
T('aucune erreur JS '+errs,!errs.length);await b.close();console.log(ko?'ECHEC '+ko:ok+' vérifications réussies');process.exit(ko?1:0)})()
