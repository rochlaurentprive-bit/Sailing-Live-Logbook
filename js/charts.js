(function(){var C=window.CHARTS,U={"fr": {"pick": "Touchez une zone", "pickp": "Les zones lumineuses sont disponibles.", "ok": "J’ai compris : ces cartes ne servent pas à la navigation.", "std": "Style standard", "mod": "Style détaillé « moderne »", "pack": "Carte complète", "layers": "Calques séparés", "profondeurs": "Profondeurs", "profondeurs-NAP": "Profondeurs (NAP)", "balises": "Balisage", "dangers": "Dangers", "zones": "Zones et chenaux", "mb": "Mo"}, "en": {"pick": "Tap an area", "pickp": "The glowing areas are available.", "ok": "I understand: these charts are not for navigation.", "std": "Standard style", "mod": "Detailed “modern” style", "pack": "Complete chart", "layers": "Separate layers", "profondeurs": "Depths", "profondeurs-NAP": "Depths (NAP)", "balises": "Buoyage", "dangers": "Hazards", "zones": "Areas and channels", "mb": "MB"}};
var svg=document.querySelector('.ch-map svg');if(!C||!svg)return;var l=document.documentElement.lang==='fr'?'fr':'en',u=U[l],ns='http://www.w3.org/2000/svg';
var panel=document.querySelector('.ch-panel'),tip=document.querySelector('.ch-tip'),sel=document.querySelector('.ch-sel select'),ok=false,cur=null,still=matchMedia('(prefers-reduced-motion:reduce)').matches;
function S(n,a,p){var e=document.createElementNS(ns,n);for(var k in a)e.setAttribute(k,a[k]);if(p)p.appendChild(e);return e}
function el(n,t,c,p){var e=document.createElement(n);if(t)e.textContent=t;if(c)e.className=c;if(p)p.appendChild(e);return e}
var defs=S('defs',{},svg);defs.innerHTML='<radialGradient id="ch-sea" cx=".45" cy=".55" r=".75"><stop offset="0" stop-color="#16486e"/><stop offset=".6" stop-color="#0b2a45"/><stop offset="1" stop-color="#06182a"/></radialGradient><linearGradient id="ch-land" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#6b6547"/><stop offset="1" stop-color="#3b3d2e"/></linearGradient><linearGradient id="ch-sweep" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#4FB3E8" stop-opacity="0"/><stop offset="1" stop-color="#4FB3E8" stop-opacity=".16"/></linearGradient>';
S('rect',{x:-500,y:-500,width:C.w+1000,height:C.h+1000,fill:'url(#ch-sea)'},svg);
var gr=S('g',{'class':'ch-grat'},svg),i;for(i=0;i<=C.w;i+=200)S('path',{d:'M'+i+' -200V'+(C.h+200)},gr);for(i=0;i<=C.h;i+=160)S('path',{d:'M-200 '+i+'H'+(C.w+200)},gr);
[['ch-iso3',0],['ch-iso2',0],['ch-iso1',0],['ch-land',0]].forEach(function(c){S('path',{d:C.land,'class':c[0]},svg)});
C.soon.forEach(function(r){S('rect',{x:r[0],y:r[1],width:r[2],height:r[3],rx:5,'class':'ch-soon'},svg)});
var zg=S('g',{},svg),Z={};
C.z.slice().sort(function(a,b){return b.r[2]*b.r[3]-a.r[2]*a.r[3]}).forEach(function(z,n){var g=S('g',{'class':'ch-zone',tabindex:0,role:'button','aria-label':z[l]},zg),r=z.r;
 g.style.animationDelay=(n*.05)+'s';var lb=null;S('rect',{x:r[0],y:r[1],width:r[2],height:r[3],rx:6},g);var tx=S('text',{x:r[0]+r[2]/2,y:r[1]+r[3]/2},g);tx.textContent=z[l].split(/,| et | and /)[0];Z[z.id]=g;
 g.onclick=function(){pick(z)};g.onkeydown=function(e){if(e.key==='Enter'||e.key===' '){e.preventDefault();pick(z)}};
 g.onpointermove=function(e){if(e.pointerType==='touch')return;var b=svg.parentNode.getBoundingClientRect();tip.hidden=false;tip.textContent=z[l];tip.style.left=(e.clientX-b.left+14)+'px';tip.style.top=(e.clientY-b.top+10)+'px'};
 g.onpointerleave=function(){tip.hidden=true}});
var sw=S('rect',{x:0,y:-500,width:220,height:C.h+1000,fill:'url(#ch-sweep)','class':'ch-sweep'},svg);
var views=C.views;
var vb=views.all.slice(),raf;
function view(t,fast){cancelAnimationFrame(raf);var f=vb.slice(),t0=performance.now();(function step(now){var k=fast||still?1:Math.min(1,(now-t0)/700),e=1-Math.pow(1-k,3);vb=f.map(function(v,i){return v+(t[i]-v)*e});svg.setAttribute('viewBox',vb.join(' '));var sc=Math.min(vb[2]/(svg.clientWidth||800),vb[3]/(svg.clientHeight||600));svg.style.setProperty('--fs',(12*sc)+'px');if(k<1)raf=requestAnimationFrame(step)})(t0)}
function frame(z){var r=z.r,w=Math.max(r[2]*2.4,360),h=Math.max(r[3]*2,300);return[r[0]+r[2]/2-w/2,r[1]+r[3]/2-h/2,w,h]}
function files(z,style,title){var f=z.st[style];if(!f)return;var box=el('div','','ch-dl',panel);el('h3',title,'',box);
 if(f.pack)link(box,f.pack,u.pack,'ch-main');var keys=['profondeurs','profondeurs-NAP','balises','dangers','zones'].filter(function(k){return f[k]});
 if(keys.length){var d=el('details','','',box);el('summary',u.layers,'',d);keys.forEach(function(k){link(d,f[k],u[k],'')})}}
function link(p,f,t,c){var a=el('a','',c,p);a.setAttribute('data-href',f[0]);a.rel='noopener';el('span',t,'',a);el('small',(f[1]<10?f[1]:Math.round(f[1]))+' '+u.mb,'',a);gate(a)}
function gate(a){if(ok){a.href=a.getAttribute('data-href');a.removeAttribute('aria-disabled')}else{a.removeAttribute('href');a.setAttribute('aria-disabled','true')}}
function pick(z,quiet){cur=z;for(var k in Z)Z[k].classList.toggle('on',k===z.id);Z[z.id].parentNode.appendChild(Z[z.id]);sel.value=z.id;panel.textContent='';
 el('h2',z[l],'',panel);var lab=el('label','','ch-ok',panel),c=el('input','','',lab);c.type='checkbox';c.checked=ok;el('span',u.ok,'',lab);
 c.onchange=function(){ok=c.checked;panel.querySelectorAll('a[data-href]').forEach(gate)};
 files(z,'standard',u.std);files(z,'moderne',u.mod);if(!quiet)view(frame(z))}
el('option','…','',sel).value='';C.z.slice().sort(function(a,b){return a[l].localeCompare(b[l])}).forEach(function(z){el('option',z[l],'',sel).value=z.id});
sel.onchange=function(){C.z.forEach(function(z){if(z.id===sel.value)pick(z)})};
document.querySelectorAll('.ch-views button').forEach(function(b){b.onclick=function(){view(views[b.dataset.v])}});
el('h2',u.pick,'',panel);el('p',u.pickp,'',panel);
svg.setAttribute('preserveAspectRatio','xMidYMid slice');svg.setAttribute('viewBox',vb.join(' '));view(views.north);
})();
