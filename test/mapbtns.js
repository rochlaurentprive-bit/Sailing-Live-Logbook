const {chromium}=require('playwright');(async()=>{const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});
const mk=async(w,h,look)=>{const p=await b.newPage({viewport:{width:w,height:h},deviceScaleFactor:2,hasTouch:w<1000});const errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.addInitScript(l=>{localStorage.setItem('ackResp','1');localStorage.setItem('piInit','1');localStorage.setItem('cfg',JSON.stringify({src:'demo',look:l,lang:'fr'}))},look);
await p.goto('file:///home/claude/sailing-live-logbook/www/index.html');await p.waitForTimeout(2000);await p.evaluate(()=>go('map'));await p.waitForTimeout(1200);return [p,errs]};
let ok=0,ko=0;const T=(n,c)=>{c?ok++:ko++;console.log((c?'✓ ':'✗ ')+n)};
for(const look of ['relief']){const [p,errs]=await mk(390,844,look);
const vis=await p.evaluate(()=>[...document.querySelectorAll('#mapBtns>.b')].filter(x=>x.offsetWidth).map(x=>x.id));
T(look+' : 3 boutons visibles '+vis,vis.length===3&&vis.includes('mBoat')&&vis.includes('mAnc')&&vis.includes('mMore'));
const bw=await p.evaluate(()=>document.getElementById('mapBtns').getBoundingClientRect().width);T(look+' : largeur '+bw,bw<=40);
await p.screenshot({path:`/tmp/mc_${look}_closed.png`});
await p.click('#mMore');await p.waitForTimeout(300);
const cells=await p.evaluate(()=>[...document.querySelectorAll('#mapMore .mmC')].filter(c=>c.offsetWidth).map(c=>c.firstElementChild.id+':'+c.lastElementChild.textContent));
T(look+' : bandeau '+cells.join(' | '),cells.length>=7&&cells.every(c=>c.split(':')[1].length>1));
const fit=await p.evaluate(()=>{const s=document.getElementById('mapMore').getBoundingClientRect();return s.bottom<=innerHeight+1&&s.left>=0&&s.right<=innerWidth+1&&[...document.querySelectorAll('#mapMore .mmC span')].every(e=>e.scrollWidth<=e.clientWidth+1)&&document.documentElement.scrollWidth<=innerWidth});T(look+' : bandeau dans l\'écran, sans débordement',fit);
await p.screenshot({path:`/tmp/mc_${look}_open.png`});
await p.click('#m3d');await p.waitForTimeout(500);
T(look+' : 3D activée, bandeau refermé, point allumé',await p.evaluate(()=>document.getElementById('m3d').getAttribute('aria-pressed')==='true'&&!document.getElementById('mapMore').classList.contains('open')&&document.getElementById('mMore').classList.contains('mdot')));
await p.click('#mMore');await p.click('#m3d');await p.waitForTimeout(300);
await p.click('#mMore');await p.click('#mWx');await p.waitForTimeout(500);
T(look+' : panneau météo ouvert et visible',await p.evaluate(()=>{const c=document.getElementById('fxCard'),r=c.getBoundingClientRect();return !c.classList.contains('hide')&&r.width>200&&r.right<=innerWidth-40}));
await p.screenshot({path:`/tmp/mc_${look}_wx.png`});
await p.click('#mMore');await p.click('#mWx');
await p.click('#mAnc');await p.waitForTimeout(400);T(look+' : mouillage à un appui',await p.evaluate(()=>{const c=document.querySelector('#ancCard,#mapOv .card:not(.hide)');return !!c}));
await p.click('#mAnc',{timeout:3000}).catch(e=>console.log('  (2e appui mouillage : '+e.message.split('\n')[0]+')'));await p.evaluate(()=>{const x=document.getElementById('ancX');if(x&&x.offsetWidth)x.click()});
await p.waitForTimeout(5300);T(look+' : estompé au repos',await p.evaluate(()=>document.getElementById('mapBtns').classList.contains('idle')));
await p.setViewportSize({width:1440,height:900});await p.waitForTimeout(500);
const d=await p.evaluate(()=>({n:[...document.querySelectorAll('#mapBtns>.b')].filter(x=>x.offsetWidth).map(x=>x.id),sh:document.getElementById('mapMore').children.length}));
T(look+' : retour grand écran, tout revient ('+d.n.length+') '+d.n,d.n.length===12&&d.n[0]==='wpToggle'&&d.n.includes('mZin')&&!d.n.includes('mMore')&&d.sh===0);
T(look+' : aucune erreur JS '+errs,errs.length===0);await p.close()}
await b.close();console.log(ko?`ECHEC ${ko}`:`${ok} vérifications réussies`)})()
;(async()=>{const {chromium}=require('playwright');const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});const p=await b.newPage({viewport:{width:390,height:844}});
await p.addInitScript(()=>{localStorage.setItem('ackResp','1');localStorage.setItem('piInit','1');localStorage.setItem('cfg',JSON.stringify({src:'demo',look:'classic',lang:'fr'}))});
await p.goto('file:///home/claude/sailing-live-logbook/www/index.html');await p.waitForTimeout(2000);await p.evaluate(()=>go('map'));await p.waitForTimeout(800);
const n=await p.evaluate(()=>[...document.querySelectorAll('#mapBtns>.b')].filter(x=>x.offsetWidth).map(x=>x.id));console.log((n.length===12&&!n.includes('mMore')?'✓':'✗')+' classique mobile : inchangé ('+n.length+' boutons)');await b.close()})()
