// Carrousel des cadrans : les voisins ne dépassent jamais, même si la zone change de taille après coup
const {chromium}=require('playwright');(async()=>{const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});let ok=0,ko=0;const T=(n,c)=>{c?ok++:ko++;console.log((c?'✓ ':'✗ ')+n)};
const p=await b.newPage({viewport:{width:390,height:844},hasTouch:true});const errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.addInitScript(()=>{localStorage.setItem('ackResp','1');localStorage.setItem('piInit','1');localStorage.setItem('cfg',JSON.stringify({src:'demo',lang:'en'}))});
await p.goto('file://'+__dirname+'/../www/index.html');await p.waitForTimeout(2000);
const peek=()=>p.evaluate(()=>{const s=document.getElementById('dialStage').getBoundingClientRect();let worst=0,cur=0;DS.cards.forEach((c,i)=>{const r=c.getBoundingClientRect(),ov=Math.max(0,Math.min(r.right,s.right)-Math.max(r.left,s.left));if(i===DS.idx)cur=ov/s.width;else worst=Math.max(worst,ov)});return{worst:+worst.toFixed(1),cur:+cur.toFixed(3),w:Math.round(s.width)}});
let r=await peek();T('au départ : un seul cadran visible '+JSON.stringify(r),r.worst<1&&r.cur>.99);
for(const h of [700,844,620,900]){await p.setViewportSize({width:h===620?360:412,height:h});await p.waitForTimeout(450);r=await peek();T('après changement de taille ('+h+') sans nouveau calcul : voisins invisibles '+JSON.stringify(r),r.worst<1&&r.cur>.99)}
await p.evaluate(()=>{startTrip(true)});await p.waitForTimeout(600);r=await peek();T('bandeau « fiche de départ » apparu : voisins invisibles '+JSON.stringify(r),r.worst<1&&r.cur>.99);
await p.setViewportSize({width:390,height:680});await p.waitForTimeout(450);const w1=(await peek()).w;await p.evaluate(()=>{const e=document.getElementById('depWrap')||document.getElementById('demoBar');e.style.display='none'});await p.waitForTimeout(450);r=await peek();T('un bandeau disparaît, la zone grandit ('+w1+' → '+r.w+') : voisins invisibles '+JSON.stringify(r),r.w>w1&&r.worst<1&&r.cur>.99);
for(let i=0;i<4;i++){await p.evaluate(()=>document.querySelectorAll('#dialDots button')[(DS.idx+1)%DS.ids.length].click());await p.waitForTimeout(450)}await p.waitForTimeout(600);
r=await peek();T('après 4 changements de cadran '+JSON.stringify(r),r.worst<1&&r.cur>.99);
const st=await p.evaluate(()=>{const s=document.getElementById('dialStage'),R=s.getBoundingClientRect();const o={x:R.left+R.width*.8,y:R.top+R.height/2};return o});
await p.mouse.move(st.x,st.y);await p.mouse.down();await p.mouse.move(st.x-200,st.y,{steps:6});await p.mouse.up();await p.waitForTimeout(500);r=await peek();T('après un glissement '+JSON.stringify(r),r.worst<1&&r.cur>.99);
const nm=await p.evaluate(()=>{DS.idx=DS.ids.indexOf('speed');layoutStage(0);return document.getElementById('dialName').textContent});T('nom du cadran traduit tout de suite : '+nm,nm==='Speed');
T('aucune erreur JS '+errs,!errs.length);await b.close();console.log(ko?'ECHEC '+ko:ok+' vérifications réussies');process.exit(ko?1:0)})()
