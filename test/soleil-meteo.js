'use strict';
/* Météo du soleil : rayonnement prévu (réponses Open-Meteo simulées), repli en ciel clair, rendement mesuré avec la météo observée. */
const T=require('./_dh');
let ko=0,ok=0;const v=(n,c,d)=>{if(c){ok++;console.log('✓ '+n)}else{ko++;console.log('✗ '+n+(d!==undefined?' → '+JSON.stringify(d):''))}};
(async()=>{
  const x=await T.start({vp:{width:390,height:844},cfg:{src:'sk'}}),P=x.P;
  const urls=[];
  await P.route(/api\.open-meteo\.com/,r=>{const u=r.request().url();urls.push(u);
    if(/models=knmi/.test(u)&&global.sansKnmi)return r.fulfill({status:400,contentType:'application/json',body:'{"error":true,"reason":"x"}'});
    const t0=Math.floor(Date.now()/86400e3)*86400-14*86400,time=Array.from({length:21*24},(_,i)=>t0+i*3600),col=a=>time.map((t,i)=>{const h=i%24;return h>=8&&h<=16?a:0});
    r.fulfill({contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify({hourly:{time,shortwave_radiation:col(50),direct_normal_irradiance:col(10),diffuse_radiation:col(45),cloud_cover:col(95)}})})});
  const r=await P.evaluate(async()=>{
    const d=PNX.data();const pos=(a,o)=>{D.lat=a;D.lon=o;T.lat=T.lon=Date.now()+36e5};pos(51.6,3.7);d.panels=[PNX.newPanel(1,'ab',110),PNX.newPanel(2,'at',110)];d.panels.forEach(p=>p.kind='flat');
    const noon=new Date();noon.setUTCHours(11,45,0,0);const t=noon.getTime();
    const avant=PNX.calc(t,null,null,{met:true}),clair=PNX.calc(t,null,null);
    const charge=await PNX.metRefresh();
    const apres=PNX.calc(t,null,null,{met:true}),m=PNX.metAt(t);
    return{avant:avant.w,clair:clair.w,sansCiel:avant.ciel,charge,apres:apres.w,m,hors:PNX.metAt(t+40*86400e3),mod:JSON.parse(localStorage.getItem('pnxMet')).mod};
  });
  v('sans météo, le calcul reste en ciel clair',r.avant===r.clair&&!r.sansCiel,r);
  v('la météo se charge',r.charge===true,r.charge);
  v('ciel couvert : la puissance calculée baisse nettement',r.apres>0&&r.apres<r.clair*0.5,[r.apres,r.clair]);
  v('rayonnement lu à l’heure voulue',r.m&&r.m.ghi===50&&r.m.dni===10&&r.m.dhi===45,r.m);
  v('hors de la période chargée : pas de valeur inventée',r.hors===null,r.hors);
  v('modèle fin choisi pour la Zélande',r.mod==='knmi'&&urls.some(u=>/models=knmi_seamless/.test(u)&&/past_days=14/.test(u)&&/shortwave_radiation/.test(u)),urls);
  const n=urls.length;await P.evaluate(()=>PNX.metRefresh());
  v('pas de nouvel appel dans l’heure',urls.length===n,urls.length-n);
  global.sansKnmi=true;
  const r2=await P.evaluate(async()=>{D.lat=53;D.lon=5;T.lat=T.lon=Date.now()+36e5;await PNX.metRefresh();return JSON.parse(localStorage.getItem('pnxMet')||'null')});
  v('modèle fin en échec : repli automatique',r2&&r2.mod==='auto',r2&&r2.mod);
  global.sansKnmi=false;await P.evaluate(()=>localStorage.removeItem('pnxMet'));await P.reload();await x.pause(2500);
  await P.evaluate(async()=>{PNX.UI.det=true;PNX.UI.ouvert.mes=true;go('energy');EN.sub='pan';renderEnergy()});await x.pause(3000);
  const txt=await P.evaluate(()=>$('#enBox').innerText);
  v('l’écran montre la prévision, le modèle et le rendement retenu',/Production prévue avec la météo/.test(txt)&&/Open-Meteo, modèle/.test(txt)&&/Rendement retenu/.test(txt)&&/Attendu avec la météo du moment/.test(txt),txt.slice(-900));
  await P.locator('#pnxMes').screenshot({path:'/tmp/ux/met.png'});
  v('aucune erreur dans la page',!x.errs.length,x.errs.slice(0,3));
  await x.stop();console.log(ok+' ✓, '+ko+' ✗');process.exit(ko?1:0);
})().catch(e=>{console.error(e);process.exit(1)});
