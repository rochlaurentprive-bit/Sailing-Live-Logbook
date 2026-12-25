/* The energy flow diagram of the NOROHE app, taken from its source. DO NOT EDIT BY HAND.
   Source: www/index.html (enSchemaBuild, enSchemaUpd), build 40.2-p, commit 19f6421. GPL-3.0, like the app and this site.
   Regenerate: sitetools/v2/energy-flow-build.js (only change to the drawing code: style="" attributes are applied by script, for the CSP). */
(function () {
'use strict';
const DICT={"en":{"Panneaux":"Panels","MPPT":"MPPT","Quai 230 V":"Shore 230 V","Chargeur":"Charger","Alternateur":"Alternator","Autonomie":"Range","Conso 12 V":"12 V loads","Conso 230 V":"230 V loads","Batteries":"Batteries","Production":"Production","Consommation":"Consumption","vers la batterie":"to the battery","tirés de la batterie":"drawn from the battery","Bilan équilibré":"Balanced","Solaire":"Solar","Quai":"Shore","en charge":"charging","en décharge":"discharging","j":"d","Shunt Σ":"Shunt Σ","Schéma des flux d'énergie":"Energy flow diagram"},"nl":{"Panneaux":"Panelen","MPPT":"MPPT","Quai 230 V":"Walstroom 230 V","Chargeur":"Lader","Alternateur":"Dynamo","Autonomie":"Autonomie","Conso 12 V":"Verbruik 12 V","Conso 230 V":"Verbruik 230 V","Batteries":"Accu's","Production":"Productie","Consommation":"Verbruik","vers la batterie":"naar de accu","tirés de la batterie":"uit de accu gehaald","Bilan équilibré":"Evenwicht","Solaire":"Zonne-energie","Quai":"Walstroom","en charge":"laadt op","en décharge":"wordt ontladen","j":"d","Shunt Σ":"Shunt Σ","Schéma des flux d'énergie":"Energiestroomschema"},"de":{"Panneaux":"Solarmodule","MPPT":"MPPT","Quai 230 V":"Landstrom 230 V","Chargeur":"Ladegerät","Alternateur":"Lichtmaschine","Autonomie":"Reichweite","Conso 12 V":"12-V-Verbraucher","Conso 230 V":"230-V-Verbraucher","Batteries":"Batterien","Production":"Erzeugung","Consommation":"Verbrauch","vers la batterie":"in die Batterie","tirés de la batterie":"aus der Batterie entnommen","Bilan équilibré":"Ausgeglichen","Solaire":"Solar","Quai":"Landstrom","en charge":"lädt","en décharge":"entlädt","j":"T","Shunt Σ":"Shunt Σ","Schéma des flux d'énergie":"Energieflussdiagramm"},"es":{"Panneaux":"Paneles","MPPT":"MPPT","Quai 230 V":"Pantalán 230 V","Chargeur":"Cargador","Alternateur":"Alternador","Autonomie":"Autonomía","Conso 12 V":"Consumo 12 V","Conso 230 V":"Consumo 230 V","Batteries":"Baterías","Production":"Producción","Consommation":"Consumo","vers la batterie":"hacia la batería","tirés de la batterie":"tomados de la batería","Bilan équilibré":"Equilibrado","Solaire":"Solar","Quai":"Pantalán","en charge":"cargando","en décharge":"descargando","j":"d","Shunt Σ":"Shunt Σ","Schéma des flux d'énergie":"Esquema de flujos de energía"},"da":{"Panneaux":"Paneler","MPPT":"MPPT","Quai 230 V":"Landstrøm 230 V","Chargeur":"Lader","Alternateur":"Generator","Autonomie":"Rækkevidde","Conso 12 V":"Forbrug 12 V","Conso 230 V":"Forbrug 230 V","Batteries":"Batterier","Production":"Produktion","Consommation":"Forbrug","vers la batterie":"til batteriet","tirés de la batterie":"trukket fra batteriet","Bilan équilibré":"I balance","Solaire":"Sol","Quai":"Land","en charge":"oplader","en décharge":"aflader","j":"d","Shunt Σ":"Shunt Σ","Schéma des flux d'énergie":"Diagram over energistrømme"},"sv":{"Panneaux":"Paneler","MPPT":"MPPT","Quai 230 V":"Landström 230 V","Chargeur":"Laddare","Alternateur":"Generator","Autonomie":"Räckvidd","Conso 12 V":"Förbrukning 12 V","Conso 230 V":"Förbrukning 230 V","Batteries":"Batterier","Production":"Produktion","Consommation":"Förbrukning","vers la batterie":"till batteriet","tirés de la batterie":"taget ur batteriet","Bilan équilibré":"I balans","Solaire":"Sol","Quai":"Land","en charge":"laddar","en décharge":"laddar ur","j":"d","Shunt Σ":"Shunt Σ","Schéma des flux d'énergie":"Schema över energiflöden"},"nb":{"Panneaux":"Paneler","MPPT":"MPPT","Quai 230 V":"Landstrøm 230 V","Chargeur":"Lader","Alternateur":"Dynamo","Autonomie":"Rekkevidde","Conso 12 V":"Forbruk 12 V","Conso 230 V":"Forbruk 230 V","Batteries":"Batterier","Production":"Produksjon","Consommation":"Forbruk","vers la batterie":"til batteriet","tirés de la batterie":"trukket fra batteriet","Bilan équilibré":"I balanse","Solaire":"Sol","Quai":"Land","en charge":"lader","en décharge":"utlades","j":"d","Shunt Σ":"Shunt Σ","Schéma des flux d'énergie":"Skjema over energiflyten"},"fi":{"Panneaux":"Paneelit","MPPT":"MPPT","Quai 230 V":"Maasähkö 230 V","Chargeur":"Laturi","Alternateur":"Vaihtovirtalaturi","Autonomie":"Toimintamatka","Conso 12 V":"Kulutus 12 V","Conso 230 V":"Kulutus 230 V","Batteries":"Akut","Production":"Tuotanto","Consommation":"Kulutus","vers la batterie":"akkuun","tirés de la batterie":"akusta","Bilan équilibré":"Tasapainossa","Solaire":"Aurinko","Quai":"Maasähkö","en charge":"latautuu","en décharge":"purkautuu","j":"pv","Shunt Σ":"Shunt Σ","Schéma des flux d'énergie":"Energiavirtojen kaavio"},"it":{"Panneaux":"Pannelli","MPPT":"MPPT","Quai 230 V":"Banchina 230 V","Chargeur":"Caricabatterie","Alternateur":"Alternatore","Autonomie":"Autonomia","Conso 12 V":"Utenze 12 V","Conso 230 V":"Utenze 230 V","Batteries":"Batterie","Production":"Produzione","Consommation":"Consumo","vers la batterie":"verso la batteria","tirés de la batterie":"prelevati dalla batteria","Bilan équilibré":"In equilibrio","Solaire":"Solare","Quai":"Banchina","en charge":"in carica","en décharge":"in scarica","j":"g","Shunt Σ":"Shunt Σ","Schéma des flux d'énergie":"Schema dei flussi di energia"},"el":{"Panneaux":"Πάνελ","MPPT":"MPPT","Quai 230 V":"Ρεύμα ξηράς 230 V","Chargeur":"Φορτιστής","Alternateur":"Εναλλάκτης","Autonomie":"Αυτονομία","Conso 12 V":"Κατανάλωση 12 V","Conso 230 V":"Κατανάλωση 230 V","Batteries":"Μπαταρίες","Production":"Παραγωγή","Consommation":"Κατανάλωση","vers la batterie":"προς την μπαταρία","tirés de la batterie":"από την μπαταρία","Bilan équilibré":"Σε ισορροπία","Solaire":"Ηλιακά","Quai":"Ξηρά","en charge":"φορτίζει","en décharge":"εκφορτίζει","j":"ημ","Shunt Σ":"Shunt Σ","Schéma des flux d'énergie":"Διάγραμμα ροής ενέργειας"},"pt":{"Panneaux":"Painéis","MPPT":"MPPT","Quai 230 V":"Cais 230 V","Chargeur":"Carregador","Alternateur":"Alternador","Autonomie":"Autonomia","Conso 12 V":"Consumo 12 V","Conso 230 V":"Consumo 230 V","Batteries":"Baterias","Production":"Produção","Consommation":"Consumo","vers la batterie":"para a bateria","tirés de la batterie":"retirados da bateria","Bilan équilibré":"Equilibrado","Solaire":"Solar","Quai":"Cais","en charge":"a carregar","en décharge":"a descarregar","j":"d","Shunt Σ":"Shunt Σ","Schéma des flux d'énergie":"Esquema dos fluxos de energia"}};
const lang=()=>(document.documentElement.lang||'en').slice(0,2);
const tr=s=>(DICT[lang()]&&DICT[lang()][s])||s;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const $=s=>document.querySelector(s);
/* the app's settings, reduced to what the diagram reads */
const cfg={batAh:300,reserve:30,solWc:400},EN={introDone:false};
function applySt(r){for(const e of r.querySelectorAll('[data-st]')){e.style.cssText=e.getAttribute('data-st');e.removeAttribute('data-st')}}
const enRM=()=>{try{return matchMedia('(prefers-reduced-motion:reduce)').matches}catch(e){return false}};
const enSimple=()=>enRM()||cfg.fluid==='eco';
const enFmtW=v=>{v=Math.max(0,v);return v>=1000?[(v<9950?(v/1000).toFixed(1):Math.round(v/1000)),' kW']:[String(Math.round(v)),' W']};
/* interpolation courte des valeurs : une seule boucle requestAnimationFrame, active seulement pendant un changement */
const ENT={m:new Map(),raf:0};
function enTw(key,to,write,instant){
  let o=ENT.m.get(key);if(!o){o={cur:null,to:null,from:null,t0:0};ENT.m.set(key,o)}
  o.write=write;
  if(to==null||instant||o.cur==null||document.hidden){o.cur=o.to=to;write(to);return}
  if(o.to===to&&o.cur===to)return;
  o.from=o.cur;o.to=to;o.t0=performance.now();enTwRun();
}
function enTwRun(){
  if(ENT.raf)return;
  ENT.raf=requestAnimationFrame(function f(t){
    ENT.raf=0;let live=false;
    ENT.m.forEach(o=>{if(o.to==null||o.cur===o.to)return;const k=Math.max(0,Math.min(1,(t-o.t0)/550));o.cur=k>=1?o.to:o.from+(o.to-o.from)*(1-Math.pow(1-k,3));o.write(o.cur);if(k<1)live=true});
    if(live&&!document.hidden)ENT.raf=requestAnimationFrame(f);
  });
}
/* autonomie : mêmes règles que le cadran « Autonomie » (jamais inventée) */
function enAuto(b){
  if(!b)return null;
  if(b.i!=null&&b.i<-.3&&cfg.batAh&&b.soc!=null)return cfg.batAh*Math.max(0,b.soc-(cfg.reserve||30))/100/-b.i;
  if(b.tr!=null&&b.tr>0)return b.tr;return null;
}
const EN_IC={
  sol:'<path d="M4 17.5L7.4 6.5H20L16.6 17.5Z"/><path d="M5.8 12H18.4M11.2 6.5L9.9 17.5M15.8 6.5L13.6 17.5"/><path d="M12 17.5V21M8.5 21H15.5"/>',
  mppt:'<rect x="3.5" y="5.5" width="17" height="13" rx="3"/><path d="M6.5 10.2q1.3-2.4 2.6 0t2.6 0"/><path d="M14.4 8.6H17.6M14.4 11.2H17.6"/><path d="M7 15.2H16M14 13.2L16 15.2 14 17.2"/>',
  shore:'<path d="M8.5 3.5V8M15.5 3.5V8"/><path d="M6 8H18V11.5a6 6 0 0 1-12 0Z"/><path d="M12 17.5V21"/>',
  chg:'<rect x="3.5" y="6" width="17" height="12" rx="3"/><path d="M13 8.6L9.6 12.5H12.4L11 15.6L14.6 11.5H11.8Z"/>',
  alt:'<circle cx="12" cy="12" r="8.2"/><circle cx="12" cy="12" r="2.6"/><path d="M12 3.8V9.4M12 14.6V20.2M3.8 12H9.4M14.6 12H20.2" opacity=".55"/>',
  l12:'<path d="M12 3.5a6 6 0 0 0-3.7 10.7c.7.6 1.2 1.3 1.2 2.3h5c0-1 .5-1.7 1.2-2.3A6 6 0 0 0 12 3.5Z"/><path d="M9.2 18.6h5.6M10.4 21h3.2"/>',
  l230:'<rect x="4" y="4" width="16" height="16" rx="5.5"/><path d="M9 9V12M15 9V12"/><path d="M9.4 15.3a3.2 3.2 0 0 0 5.2 0"/>',
  aut:'<circle cx="12" cy="12" r="8.2"/><path d="M12 7V12L15.4 14"/>'
};
function enSchemaBuild(){
  const intro=!EN.introDone&&!enSimple();EN.introDone=true;
  if(intro)setTimeout(()=>{const f=$('#enFl');if(f)f.classList.remove('intro')},2300);
  const node=(id,x,y,w,h,col,lab,d,ic)=>{const cx=x+w/2,L=esc(lab);return `<g class="enN off" id="n_${id}" data-l="${L}" tabindex="0" role="img" aria-label="${L}" data-st="--c:${col==='ok'?'var(--ok)':'var(--c-'+col+')'};--d:${d}s"><rect class="nsh" x="${x}" y="${y+4}" width="${w}" height="${h}" rx="15"/><rect class="nhalo" x="${x}" y="${y}" width="${w}" height="${h}" rx="15"/><rect class="enb" x="${x}" y="${y}" width="${w}" height="${h}" rx="15"/><rect class="ned" x="${x+1.5}" y="${y+1.5}" width="${w-3}" height="${h-3}" rx="13.5"/><rect class="nring" x="${x}" y="${y}" width="${w}" height="${h}" rx="15"/><circle class="pb" cx="${cx}" cy="${y+24}" r="16"/><circle class="pg" cx="${cx}" cy="${y+24}" r="16"/><circle class="pr" cx="${cx}" cy="${y+24}" r="16"/><g class="ic" transform="translate(${cx-12} ${y+12})">${EN_IC[ic||id]}</g><text class="lab" x="${cx}" y="${y+h-8}" text-anchor="middle">${L}</text><text class="val" id="v_${id}" x="${cx}" y="${y-6}" text-anchor="middle"><tspan class="n"></tspan><tspan class="u" dx="2"></tspan></text></g>`};
  const wire=(id,d,col,dl)=>`<g class="enw" id="w_${id}" data-st="--c:var(--c-${col});--d:${dl}s"><path class="p1" d="${d}"/><path class="p2" d="${d}"/><path class="pl" d="${d}"/><path class="pa" d="${d}"/><path class="ph" d="${d}"/><g class="enCh"></g></g>`;
  const wv=(wl,amp)=>{let s='M0 0Q'+(wl/4)+' '+(-amp*2)+' '+(wl/2)+' 0';for(let x=wl;x<212+wl/2;x+=wl/2)s+='T'+x.toFixed(2)+' 0';return s+'V200H0Z'};
  const tk=[.25,.5,.75].map(p=>`<path class="tk" d="M277 ${(244-180*p).toFixed(1)}H285"/>`).join('');
  const chv=[40,100,160,220,280].map(y=>`<path d="M-9 ${y+5}L0 ${y-3}L9 ${y+5}"/>`).join('');
  return `<div class="enFl${intro?' intro':''}" id="enFl"><svg id="enSvg" viewBox="0 0 400 284" width="100%" role="img" aria-label="Schéma des flux d'énergie">
  <defs>
   <linearGradient id="enNb" x1="0" y1="0" x2="0" y2="1"><stop offset="0" data-st="stop-color:var(--rl-hi,var(--card))"/><stop offset="1" data-st="stop-color:var(--rl-lo,var(--surf2))"/></linearGradient>
   <linearGradient id="enPh" x1="0" y1="0" x2="0" y2="1"><stop offset="0" data-st="stop-color:var(--en-hl,#fff);stop-opacity:.85"/><stop offset=".55" data-st="stop-color:var(--en-hl,#fff);stop-opacity:0"/></linearGradient>
   <linearGradient id="enBz" x1="0" y1="0" x2="1" y2="0"><stop offset="0" data-st="stop-color:var(--dl-bz0,#7f9bb0)"/><stop offset=".5" data-st="stop-color:var(--dl-bz1,#3c5f78)"/><stop offset="1" data-st="stop-color:var(--dl-bz3,#5E8199)"/></linearGradient>
   <linearGradient id="enGl" x1="0" y1="0" x2="1" y2="0"><stop offset="0" data-st="stop-color:var(--en-hl,#fff);stop-opacity:.34"/><stop offset="1" data-st="stop-color:var(--en-hl,#fff);stop-opacity:0"/></linearGradient>
   <linearGradient id="enGok" x1="0" y1="0" x2="0" y2="1"><stop offset="0" data-st="stop-color:var(--gx-ok0,#B5F5DA)"/><stop offset=".3" data-st="stop-color:var(--gx-ok1,#3DDC97)"/><stop offset="1" data-st="stop-color:var(--gx-ok2,#14704A)"/></linearGradient>
   <linearGradient id="enGwn" x1="0" y1="0" x2="0" y2="1"><stop offset="0" data-st="stop-color:var(--gx-wn0,#FFE0A8)"/><stop offset=".3" data-st="stop-color:var(--gx-wn1,#FFAE45)"/><stop offset="1" data-st="stop-color:var(--gx-wn2,#A95A0C)"/></linearGradient>
   <linearGradient id="enGbd" x1="0" y1="0" x2="0" y2="1"><stop offset="0" data-st="stop-color:var(--gx-bd0,#FFB3A8)"/><stop offset=".3" data-st="stop-color:var(--gx-bd1,#FF5A4D)"/><stop offset="1" data-st="stop-color:var(--gx-bd2,#962018)"/></linearGradient>
   <pattern id="enDots" width="14" height="14" patternUnits="userSpaceOnUse"><circle cx="7" cy="7" r=".9" data-st="fill:var(--dl-tk,var(--mut))"/></pattern>
   ${[['ok','ok1','#3DDC97'],['wn','wn1','#FFAE45'],['bd','bd1','#FF5A4D']].map(a=>`<radialGradient id="enAu${a[0]}"><stop offset="0" data-st="stop-color:var(--gx-${a[1]},${a[2]});stop-opacity:.4"/><stop offset="1" data-st="stop-color:var(--gx-${a[1]},${a[2]});stop-opacity:0"/></radialGradient>`).join('')}
   <clipPath id="enBc"><rect x="215" y="64" width="70" height="180" rx="11"/></clipPath>
  </defs>
  <rect x="0" y="0" width="400" height="284" fill="url(#enDots)" opacity=".24"/><ellipse class="baura" cx="250" cy="154" rx="96" ry="120"/>
  ${wire('sm','M90 52H112','sol',.35)}${wire('mb','M188 52H194Q200 52 200 58V74Q200 80 206 80H208','sol',.4)}
  ${wire('sc','M90 140H112','qua',.45)}${wire('cb','M188 140H208','qua',.5)}
  ${wire('ab','M90 228H192Q200 228 200 220V208Q200 200 208 200','alt',.55)}
  ${wire('bl','M292 140H312','con',.6)}${wire('bi','M292 200H298Q304 200 304 206V222Q304 228 310 228H312','con',.65)}
  ${node('sol',4,21,86,62,'sol','Panneaux',.05)}${node('mppt',112,21,76,62,'sol','MPPT',.15)}
  ${node('shore',4,109,86,62,'qua','Quai 230 V',.2)}${node('chg',112,109,76,62,'qua','Chargeur',.3)}
  ${node('alt',4,197,86,62,'alt','Alternateur',.35)}
  ${node('aut',312,21,84,62,'ok','Autonomie',.7)}
  ${node('l12',312,109,84,62,'con','Conso 12 V',.6)}${node('l230',312,197,84,62,'con','Conso 230 V',.65)}
  <g id="n_bat" class="enB nd" tabindex="0" role="img" aria-label="Batteries" data-st="--d:.45s">
   <ellipse cx="250" cy="262" rx="46" ry="5" class="nsh"/>
   <rect class="bt" x="226" y="47" width="16" height="12" rx="3.5"/><rect class="bt" x="258" y="47" width="16" height="12" rx="3.5"/>
   <rect class="bpulse" x="208" y="56" width="84" height="196" rx="17"/>
   <rect class="bz" x="208" y="56" width="84" height="196" rx="17"/><rect class="ned" x="209.5" y="57.5" width="81" height="193" rx="15.5"/>
   <rect class="well" x="215" y="64" width="70" height="180" rx="11"/>
   <g clip-path="url(#enBc)"><g id="enLv" class="enlv" data-st="transform:translateY(252px)"><g transform="translate(215 0)"><path class="lvf wv2" d="${wv(70/3,3.2)}"/><path class="lvf wv1" d="${wv(35,2.4)}"/></g></g>
    <g class="bch"><g transform="translate(250 0)" fill="none">${chv}</g></g></g>
   <g>${tk}</g><rect x="219" y="69" width="9" height="170" rx="4.5" fill="url(#enGl)"/>
   <rect class="bpl" x="220" y="100" width="60" height="96" rx="10"/>
   <text class="bpc" id="v_soc" x="250" y="132" text-anchor="middle"><tspan class="n">--</tspan><tspan class="u" dx="1"></tspan></text>
   <text class="bsm" id="v_bv" x="250" y="157" text-anchor="middle">-- V</text>
   <g id="enBA" transform="translate(228 172)"><path class="ba" d="M-4.5 2.5L0 -2.5L4.5 2.5"/></g>
   <text class="bsm" id="v_bi" x="254" y="177" text-anchor="middle">-- A</text>
   <text class="bnm" x="250" y="278" text-anchor="middle">Batteries</text>
  </g>
  <g class="enS" id="n_shunt" tabindex="0" role="img" aria-label="Shunt Σ"><circle class="sh0" cx="294" cy="96" r="26"/><circle class="sh1" cx="294" cy="96" r="13"/><text x="294" y="101.5" text-anchor="middle">Σ</text></g>
  </svg>
  <div class="enBil" id="enBil" data-st="--d:.85s">
   <div class="enNet" id="enNet"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6"/></svg><b id="bN">--</b><span id="bNc"></span></div>
   <div class="enBr"><span>Production</span><b id="bP">--</b></div><div class="enBar"><i class="sol" id="bs_sol"></i><i class="qua" id="bs_qua"></i><i class="alt" id="bs_alt"></i></div>
   <div class="enBr"><span>Consommation</span><b id="bC">--</b></div><div class="enBar"><i class="con" id="bs_con"></i></div>
   <div class="enLeg" id="enLeg"></div></div></div>`;
}
function enSchemaUpd(e){
  const root=$('#enSvg');if(!root)return;const q=s=>root.querySelector(s),fl=$('#enFl')||root.parentNode;
  const rm=enRM(),simple=enSimple();
  fl.classList.toggle('st',rm);fl.classList.toggle('eco',cfg.fluid==='eco'&&!rm);fl.classList.toggle('pz',!!document.hidden);
  if(!root._ch){root._ch=1;try{   // repères directionnels (mouvement réduit) : calculés une fois d'après la géométrie des conduites
    root.querySelectorAll('.enw').forEach(g=>{const p=g.querySelector('.p2'),Lg=p.getTotalLength(),n=Lg<40?1:Lg<140?2:3;let s='';
      for(let k=1;k<=n;k++){const l=Lg*k/(n+1),a=p.getPointAtLength(l),b=p.getPointAtLength(l+1),ang=Math.atan2(b.y-a.y,b.x-a.x)*180/Math.PI;s+=`<path d="M-3.5 -4.2L1.8 0L-3.5 4.2" transform="translate(${a.x.toFixed(1)} ${a.y.toFixed(1)}) rotate(${ang.toFixed(0)})"/>`}
      g.querySelector('.enCh').innerHTML=s})}catch(x){}}
  const setT=(el,t)=>{if(el&&el.textContent!==t)el.textContent=t},setA=(el,k,v)=>{if(el&&el.getAttribute(k)!==v)el.setAttribute(k,v)};
  const sw=e.solW,sh=e.shore,al=e.alt,cn=e.cons,ac=e.ac,b=e.b;
  const fw=(id,w,max)=>{const g=q('#w_'+id);if(!g)return;const on=w!=null&&w>3,f=on?Math.min(1,w/max):0,k=on?f.toFixed(2):'';if(g._k===k)return;g._k=k;g.classList.toggle('on',on);
    if(on){g.style.setProperty('--dur',(1.8-1.3*f).toFixed(2)+'s');g.style.setProperty('--wa',(2.4+2.2*f).toFixed(1));g.style.setProperty('--wh',(4.4+2.6*f).toFixed(1));g.style.setProperty('--wl',(5.5+2.5*f).toFixed(1))}};
  const nd=(id,v,show)=>{const g=q('#n_'+id);if(!g)return;const on=v!=null&&v>3;g.classList.toggle('on',on);g.classList.toggle('off',!on);g.classList.toggle('na',v==null);
    const vv=q('#v_'+id);
    if(show&&vv)enTw('v_'+id,v==null?null:v,x=>{if(x==null){setT(vv.firstChild,'--');setT(vv.lastChild,'')}else{const s=enFmtW(x);setT(vv.firstChild,s[0]);setT(vv.lastChild,s[1])}},simple);
    const L=tr(g.dataset.l);setA(g,'aria-label',show?L+' : '+(v==null?'--':enFmtW(v).join('')):L)};
  const sMax=Math.max(200,cfg.solWc||500);
  fw('sm',sw,sMax);fw('mb',sw,sMax);fw('sc',sh,1500);fw('cb',sh,1500);fw('ab',al,800);fw('bl',cn,400);fw('bi',ac,1500);
  nd('sol',sw,1);nd('mppt',sw,0);nd('shore',sh,1);nd('chg',sh,0);nd('alt',al,1);nd('l12',cn,1);nd('l230',ac,1);
  /* batterie : niveau, couleur d'alerte aux seuils des jauges (20 % / 50 %), sens du courant */
  const soc=b&&b.soc!=null?b.soc:null,bg=q('#n_bat'),cur=b&&b.i!=null?b.i:null;
  const cls=(soc==null?'nd':soc<20?'bd':soc<50?'wn':'ok')+(cur!=null&&cur>.3?' chg':cur!=null&&cur<-.3?' dis':'');
  if(bg._s!==cls){bg._s=cls;bg.setAttribute('class','enB '+cls);q('.baura').setAttribute('class','baura '+cls.split(' ')[0])}
  if(cur!=null&&Math.abs(cur)>.3)bg.style.setProperty('--cd',Math.max(1,3.2-Math.min(2.2,Math.abs(cur)/25*2.2)).toFixed(2)+'s');
  const lv=q('#enLv');if(lv){const y=soc!=null&&soc>0?244-180*Math.min(100,soc)/100:252;if(!lv._i&&!simple&&$('#enFl.intro')){void lv.getBoundingClientRect()}lv._i=1;lv.style.transform='translateY('+y.toFixed(1)+'px)'}
  const vs=q('#v_soc');
  enTw('soc',soc,x=>{if(x==null){setT(vs.firstChild,'--');setT(vs.lastChild,'')}else{setT(vs.firstChild,String(Math.round(x)));setT(vs.lastChild,'%')}},simple);
  setT(q('#v_bv'),b&&b.v!=null?b.v.toFixed(2)+' V':'-- V');
  {const vi=q('#v_bi'),t=cur!=null?(cur>0?'+':'')+(Math.abs(cur)>=100?cur.toFixed(0):cur.toFixed(1))+' A':'-- A';
   if(vi.textContent!==t){vi.textContent=t;try{q('#enBA').setAttribute('transform','translate('+(254-vi.getComputedTextLength()/2-9).toFixed(1)+' 172)')}catch(x){}}}
  root.querySelectorAll('.enN .lab').forEach(el=>{const t=el.textContent;if(el._t===t)return;el._t=t;el.removeAttribute('textLength');try{const mw=+el.parentNode.querySelector('.enb').getAttribute('width')-10;if(el.getComputedTextLength()>mw){el.setAttribute('textLength',mw);el.setAttribute('lengthAdjust','spacingAndGlyphs')}}catch(x){}});
  setA(bg,'aria-label',tr('Batteries')+' : '+(soc!=null?Math.round(soc)+' %':'--')+(b&&b.v!=null?', '+b.v.toFixed(2)+' V':'')+(cur!=null?', '+cur.toFixed(1)+' A'+(cur>.3?' ('+tr('en charge')+')':cur<-.3?' ('+tr('en décharge')+')':''):''));
  /* autonomie : seulement si l'appli sait la calculer */
  const ag=q('#n_aut'),h=enAuto(b);
  if(ag){ag.classList.toggle('hid',h==null);ag.classList.toggle('on',h!=null);if(h!=null){ag.style.setProperty('--c',h<6?'var(--bad)':h<18?'var(--warn)':'var(--ok)');const vv=q('#v_aut');
    enTw('aut',h,x=>{if(x==null)return;setT(vv.firstChild,x>=48?String(Math.round(x/24)):x.toFixed(x<10?1:0));setT(vv.lastChild,x>=48?tr('j'):'h')},simple);setA(ag,'aria-label',tr('Autonomie')+' : '+(h>=48?Math.round(h/24)+' '+tr('j'):h.toFixed(h<10?1:0)+' h'))}}
  /* bilan : production ↔ consommation, solde net, part de chaque source */
  const kP=sw!=null||al!=null||sh!=null,kC=cn!=null||ac!=null,P=kP?(sw||0)+(al||0)+(sh||0):null,U=kC?(cn||0)+(ac||0):null,mx=Math.max(P||0,U||0,1);
  const wf=x=>{const s=enFmtW(x);return s[0]+s[1]};
  enTw('bP',P,x=>setT($('#bP'),x==null?'--':wf(x)),simple);enTw('bC',U,x=>setT($('#bC'),x==null?'--':wf(x)),simple);
  const seg=(id,w)=>{const i=$('#bs_'+id);if(i)i.style.flexBasis=(kP||id==='con'?Math.max(0,(w||0)/mx*100):0).toFixed(1)+'%'};
  seg('sol',sw>3?sw:0);seg('qua',sh>3?sh:0);seg('alt',al>3?al:0);seg('con',kC?U:0);
  const net=kP&&kC?P-U:null,nb=$('#enNet'),nc=net==null?'':net>=1?'p':net<=-1?'n':'z';
  if(nb._k!==nc){nb._k=nc;nb.className='enNet'+(nc?' '+nc:'')+(nc==='n'&&soc!=null&&soc<20?' bd':'');setT($('#bNc'),net==null?'':nc==='p'?tr('vers la batterie'):nc==='n'?tr('tirés de la batterie'):tr('Bilan équilibré'))}
  enTw('bN',net,x=>setT($('#bN'),x==null?'--':(x>=.5?'+':x<=-.5?'−':'')+wf(Math.abs(x))),simple);
  const lg=[['sol',sw,'Solaire'],['qua',sh,'Quai'],['alt',al,'Alternateur']].filter(s=>s[1]>3&&P>0).map(s=>`<span class="${s[0]}">${esc(tr(s[2]))} ${Math.round(s[1]/P*100)} %</span>`).join(''),lgE=$('#enLeg');
  if(lgE&&lgE._h!==lg){lgE._h=lg;lgE.innerHTML=lg}
}
/* what the app's translator does on its own screens */
function translate(host){const w=document.createTreeWalker(host,NodeFilter.SHOW_TEXT);let n;while((n=w.nextNode())){const t=n.textContent.trim();if(t&&DICT.en[t])n.textContent=tr(t)}
  host.querySelector('#enSvg').setAttribute('aria-label',tr('Schéma des flux d\'énergie'))}
window.NHflow={
  build:'40.2-p',
  /* one diagram per page (the app's ids) */
  create(host){host.innerHTML=enSchemaBuild();applySt(host);translate(host);ENT.m.clear();return e=>enSchemaUpd(e)}
};
})();
