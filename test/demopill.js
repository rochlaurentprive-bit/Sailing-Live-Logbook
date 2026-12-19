const {chromium}=require('playwright');(async()=>{const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});let ok=0,ko=0;const T=(n,c)=>{c?ok++:ko++;console.log((c?'✓ ':'✗ ')+n)};
const p=await b.newPage({viewport:{width:390,height:844},deviceScaleFactor:2,hasTouch:true});const errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.addInitScript(()=>{localStorage.setItem('ackResp','1');localStorage.setItem('piInit','1');localStorage.setItem('cfg',JSON.stringify({src:'demo',lang:'fr'}))});
await p.goto('file:///home/claude/sailing-live-logbook/www/index.html');await p.waitForTimeout(2000);
T('bandeau démo masqué sur smartphone',await p.evaluate(()=>document.getElementById('demoBar').offsetHeight===0));
T('pastille « DÉMO ×1 » signalée',await p.evaluate(()=>{const e=document.getElementById('src');return e.classList.contains('demo')&&/DÉMO ×1/.test(e.textContent)}));
await p.click('#src');await p.waitForTimeout(300);T('un appui : ×5',await p.evaluate(()=>cfg.demoSpeed===5&&/×5/.test(document.getElementById('src').textContent)&&document.getElementById('src').classList.contains('demo')));
await p.click('#src');await p.click('#src');await p.waitForTimeout(300);T('puis ×20, puis retour ×1',await p.evaluate(()=>cfg.demoSpeed===1));
await p.screenshot({path:'/tmp/dm.png',clip:{x:0,y:0,width:390,height:420}});
await p.setViewportSize({width:1440,height:900});await p.waitForTimeout(400);T('grand écran : bandeau conservé',await p.evaluate(()=>document.getElementById('demoBar').offsetHeight>0));
T('aucune erreur JS '+errs,!errs.length);await b.close();console.log(ko?'ECHEC '+ko:ok+' vérifications réussies')})()
