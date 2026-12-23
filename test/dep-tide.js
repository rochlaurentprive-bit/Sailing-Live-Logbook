const {chromium}=require('playwright');(async()=>{const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});let ok=0,ko=0;const T=(n,c)=>{c?ok++:ko++;console.log((c?'✓ ':'✗ ')+n)};
const mk=async(mode)=>{const p=await b.newPage({viewport:{width:390,height:844}});const errs=[];p.on('pageerror',e=>errs.push(e.message));let calls=0;
 await p.route('**/marine-api.open-meteo.com/**',r=>{calls++;if(mode==='off')return r.abort();const t0=Math.floor(Date.now()/3600e3)*3600-24*3600,time=[],h=[],v=[],d=[];for(let i=0;i<96;i++){time.push(t0+i*3600);h.push(+(1.9*Math.sin(2*Math.PI*i/12.42)).toFixed(2));v.push(2);d.push(70)}
  r.fulfill({contentType:'application/json',body:JSON.stringify({hourly_units:{ocean_current_velocity:'km/h'},hourly:{time,sea_level_height_msl:h,ocean_current_velocity:v,ocean_current_direction:d}})})});
 await p.addInitScript(()=>{localStorage.setItem('ackResp','1');localStorage.setItem('piInit','1');localStorage.setItem('cfg',JSON.stringify({src:'signalk',host:'127.0.0.1:9',lang:'fr'}))});
 await p.goto('file:///home/claude/sailing-live-logbook/www/index.html');await p.waitForTimeout(1800);
 await p.evaluate(()=>{set('lat',51.67);set('lon',3.95)});return [p,errs,()=>calls]};
let [p,errs,n]=await mk('on');
T('marée pas encore chargée avant la fiche',await p.evaluate(()=>!TIDE.next()));
await p.evaluate(()=>document.querySelector('#btnRec').click());await p.waitForTimeout(1500);
let v=await p.evaluate(()=>({pm:document.querySelector('[data-k="tide.pmT"]').value,ph:document.querySelector('[data-k="tide.pmH"]').value,bm:document.querySelector('[data-k="tide.bmT"]').value,bh:document.querySelector('[data-k="tide.bmH"]').value,note:document.querySelector('#dpTideN').textContent,exp:(()=>{const x=TIDE.next();return {ph:Math.round(x.pm.h*10)/10,bh:Math.round(x.bm.h*10)/10}})()}));
T('à l\'ouverture : marée cherchée et remplie toute seule ('+n()+' appel) '+JSON.stringify(v),n()===1&&v.pm&&v.bm&&+v.ph===v.exp.ph&&+v.bh===v.exp.bh&&/modèle/.test(v.note));
await p.fill('[data-k="tide.pmH"]','9.9');await p.evaluate(()=>document.querySelector('[data-act="tideApp"]').click());await p.waitForTimeout(800);
T('bouton « Reprendre la marée de l\'appli » : valeurs de l\'appli remises, sans nouvel appel ('+n()+')',await p.evaluate(()=>+document.querySelector('[data-k="tide.pmH"]').value!==9.9)&&n()===1);
await p.screenshot({path:'/tmp/tide_fiche.png'});await p.evaluate(()=>{const e=document.querySelector('[data-act="tideApp"]');e.scrollIntoView({block:'center'})});await p.waitForTimeout(200);await p.screenshot({path:'/tmp/tide_fiche.png'});
T('aucune erreur JS '+errs,!errs.length);await p.close();
[p,errs,n]=await mk('off');await p.evaluate(()=>document.querySelector('#btnRec').click());await p.waitForTimeout(1500);
T('hors ligne : champs vides, pas de message à l\'ouverture',await p.evaluate(()=>!document.querySelector('[data-k="tide.pmT"]').value&&!document.querySelector('#dpTideN').textContent));
await p.evaluate(()=>document.querySelector('[data-act="tideApp"]').click());await p.waitForTimeout(1500);
T('hors ligne, bouton : message clair, saisie libre',await p.evaluate(()=>/indisponible/.test(document.querySelector('#dpTideN').textContent)&&!document.querySelector('[data-act="tideApp"]').disabled));
T('aucune erreur JS '+errs,!errs.length);await b.close();console.log(ko?'ECHEC '+ko:ok+' vérifications réussies')})()
