const {chromium}=require('playwright');(async()=>{const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});let ok=0,ko=0;const T=(n,c)=>{c?ok++:ko++;console.log((c?'✓ ':'✗ ')+n)};
const p=await b.newPage({viewport:{width:390,height:844},deviceScaleFactor:2});const errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.addInitScript(()=>{localStorage.setItem('ackResp','1');localStorage.setItem('piInit','1');if(!localStorage.getItem('cfg'))localStorage.setItem('cfg',JSON.stringify({src:'demo',lang:'fr'}))});
await p.goto('file:///home/claude/sailing-live-logbook/www/index.html');await p.waitForTimeout(2000);
await p.evaluate(()=>startTrip(true));await p.waitForTimeout(700);
T('bandeau affiché avec la croix',await p.evaluate(()=>{const e=document.getElementById('depBar');return e.offsetHeight>0&&!!e.querySelector('[data-depx]')}));
const fit=await p.evaluate(()=>{const e=document.getElementById('depBar'),r=e.getBoundingClientRect(),x=e.querySelector('[data-depx]').getBoundingClientRect();return {in:x.right<=r.right+1&&x.left>=r.left,w:x.width,h:x.height,bh:Math.round(r.height)}});T('croix dans le bandeau, 44 px '+JSON.stringify(fit),fit.in&&fit.h>=44&&fit.bh<=62);
await p.screenshot({path:'/tmp/dx.png',clip:{x:0,y:90,width:390,height:140}});
await p.click('[data-depx]');await p.waitForTimeout(300);
T('masqué après un appui, fiche toujours incomplète',await p.evaluate(()=>document.getElementById('depBar').offsetHeight===0&&cur.depHide===true&&!depState(cur).ok));
await p.evaluate(()=>go('trips'));await p.waitForTimeout(500);T('masqué aussi dans le Logbook',await p.evaluate(()=>{const e=document.getElementById('depBarLb');return !e||e.offsetHeight===0}));
await p.reload();await p.waitForTimeout(2200);const rl=await p.evaluate(()=>({cur:!!cur,hide:cur&&cur.depHide,h:document.getElementById('depBar').offsetHeight}));T('après rechargement : pas de bandeau '+JSON.stringify(rl),rl.h===0&&(!rl.cur||rl.hide===true));
T('aucune erreur JS '+errs,!errs.length);await b.close();console.log(ko?'ECHEC '+ko:ok+' vérifications réussies')})()
