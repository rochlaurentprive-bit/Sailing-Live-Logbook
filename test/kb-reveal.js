const {chromium}=require('playwright');(async()=>{const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});let bad=0;
for(const [w,h] of [[1472,920],[390,844],[1280,800]]){const c=await b.newContext({viewport:{width:w,height:h},hasTouch:true});
await c.addInitScript(()=>{localStorage.setItem('cfg',JSON.stringify({src:'demo',demoSpeed:1,lang:'fr'}));localStorage.setItem('ackResp','1');localStorage.setItem('piInit','1')});
const p=await c.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));await p.goto('file://'+require('path').join(__dirname,'..','www','index.html'));await p.waitForTimeout(2500);
await p.evaluate(()=>{go('set');document.querySelector('#identBox').open=true});await p.waitForTimeout(600);
for(const k of ['port','hull','shoreTel','flag']){const sel='#id_'+k;
 await p.evaluate(sel=>{document.querySelector(sel).scrollIntoView({block:'end'})},sel);await p.waitForTimeout(250);
 const pos=()=>p.evaluate(sel=>Math.round(document.querySelector(sel).getBoundingClientRect().top),sel);
 await p.focus(sel);await p.waitForTimeout(1000);const t0=await pos();const seq=[];
 for(const ch of 'Nieuwpoort'){await p.keyboard.type(ch);await p.waitForTimeout(90);seq.push(await pos())}await p.waitForTimeout(600);seq.push(await pos());
 const moved=seq.some(v=>Math.abs(v-seq[seq.length-1])>1);const vis=await p.evaluate(sel=>{const r=document.querySelector(sel).getBoundingClientRect();return r.bottom<=innerHeight*0.58-24+2&&r.top>=22},sel);
 if(moved||!vis)bad++;console.log(w+'x'+h,k,'après focus',t0,'pendant la frappe',[...new Set(seq)].join(','),moved?'✗ BOUGE':'✓ stable',vis?'✓ visible au-dessus du clavier supposé':'✗ pas visible')}
console.log('errs',errs.length);await c.close()}await b.close();console.log(bad?'ÉCHEC '+bad:'OK')})()
