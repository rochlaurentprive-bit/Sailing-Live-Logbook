(function(){var C=window.CHARTS,U={"fr": {"pick": "Touchez une zone", "pickp": "Les zones lumineuses sont disponibles. Un seul fichier par zone.", "also": "Ici aussi", "ok": "J’ai compris : ces cartes ne servent pas à la navigation.", "std": "Style standard", "mod": "Style détaillé « moderne »", "pack": "Télécharger la carte", "layers": "Calques séparés", "profondeurs": "Profondeurs", "profondeurs-NAP": "Profondeurs (NAP)", "balises": "Balisage", "dangers": "Dangers", "zones": "Zones et chenaux", "mb": "Mo"}, "en": {"pick": "Tap an area", "pickp": "The glowing areas are available. One file per area.", "also": "Also here", "ok": "I understand: these charts are not for navigation.", "std": "Standard style", "mod": "Detailed “modern” style", "pack": "Download the chart", "layers": "Separate layers", "profondeurs": "Depths", "profondeurs-NAP": "Depths (NAP)", "balises": "Buoyage", "dangers": "Hazards", "zones": "Areas and channels", "mb": "MB"}};
var svg=document.querySelector('.ch-map svg');if(!C||!svg)return;var l=document.documentElement.lang==='fr'?'fr':'en',u=U[l],ns='http://www.w3.org/2000/svg';
var panel=document.querySelector('.ch-panel'),tip=document.querySelector('.ch-tip'),ok=false,cur=null,still=matchMedia('(prefers-reduced-motion:reduce)').matches;
function S(n,a,p){var e=document.createElementNS(ns,n);for(var k in a)e.setAttribute(k,a[k]);if(p)p.appendChild(e);return e}
function el(n,t,c,p){var e=document.createElement(n);if(t)e.textContent=t;if(c)e.className=c;if(p)p.appendChild(e);return e}
var defs=S('defs',{},svg);defs.innerHTML='<radialGradient id="ch-sea" cx=".45" cy=".55" r=".75"><stop offset="0" stop-color="#16486e"/><stop offset=".6" stop-color="#0b2a45"/><stop offset="1" stop-color="#06182a"/></radialGradient><linearGradient id="ch-land" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#6b6547"/><stop offset="1" stop-color="#3b3d2e"/></linearGradient><linearGradient id="ch-sweep" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#4FB3E8" stop-opacity="0"/><stop offset="1" stop-color="#4FB3E8" stop-opacity=".16"/></linearGradient>';
S('rect',{x:-500,y:-500,width:C.w+1000,height:C.h+1000,fill:'url(#ch-sea)'},svg);
var gr=S('g',{'class':'ch-grat'},svg),i;for(i=0;i<=C.w;i+=200)S('path',{d:'M'+i+' -200V'+(C.h+200)},gr);for(i=0;i<=C.h;i+=160)S('path',{d:'M-200 '+i+'H'+(C.w+200)},gr);
S('path',{d:C.land,'class':'ch-side',transform:'translate(0 5)'},svg);[['ch-iso3',0],['ch-iso2',0],['ch-iso1',0],['ch-land',0]].forEach(function(c){S('path',{d:C.land,'class':c[0]},svg)});
C.soon.forEach(function(r){S('rect',{x:r[0],y:r[1],width:r[2],height:r[3],rx:5,'class':'ch-soon'},svg)});
var zg=S('g',{},svg),Z={};
C.z.slice().sort(function(a,b){return b.r[2]*b.r[3]-a.r[2]*a.r[3]}).forEach(function(z,n){var g=S('g',{'class':'ch-zone',tabindex:0,role:'button','aria-label':z[l]},zg),r=z.r;
 g.style.animationDelay=Math.min(n*.02,.8)+'s';var lb=null;S('rect',{x:r[0]+5,y:r[1]+8,width:r[2],height:r[3],rx:6,'class':'sh'},g);var up=S('g',{'class':'up'},g);S('rect',{x:r[0],y:r[1],width:r[2],height:r[3],rx:6},up);var tx=S('text',{x:r[0]+r[2]/2,y:r[1]+r[3]/2},up);tx.textContent=z[l].split(/,| et | and /)[0];Z[z.id]=g;
 g.onclick=function(){pick(z)};g.onkeydown=function(e){if(e.key==='Enter'||e.key===' '){e.preventDefault();pick(z)}};
 g.onpointermove=function(e){if(e.pointerType==='touch')return;var b=svg.parentNode.getBoundingClientRect();tip.hidden=false;tip.textContent=z[l];tip.style.left=(e.clientX-b.left+14)+'px';tip.style.top=(e.clientY-b.top+10)+'px'};
 g.onpointerleave=function(){tip.hidden=true}});
var views=C.views;
var vb=views.all.slice(),raf;
function view(t,fast){cancelAnimationFrame(raf);var f=vb.slice(),t0=performance.now();(function step(now){var k=fast||still?1:Math.min(1,(now-t0)/700),e=1-Math.pow(1-k,3);vb=f.map(function(v,i){return v+(t[i]-v)*e});svg.setAttribute('viewBox',vb.join(' '));var sc=Math.max(vb[2]/(svg.clientWidth||800),vb[3]/(svg.clientHeight||600));svg.style.setProperty('--fs',(12*sc)+'px');C.z.forEach(function(z){var t=Z[z.id]&&Z[z.id].querySelector('text');if(t)t.style.display=(z.r[2]/sc<t.textContent.length*6.6&&!Z[z.id].classList.contains('on'))?'none':''});if(k<1)raf=requestAnimationFrame(step)})(t0)}
function frame(z){var r=z.r,w=Math.max(r[2]*2.4,360),h=Math.max(r[3]*2,300);return[r[0]+r[2]/2-w/2,r[1]+r[3]/2-h/2,w,h]}
function files(z,style,title){var f=z.st[style];if(!f)return;var box=el('div','','ch-dl',panel);if(title)el('h3',title,'',box);
 if(f.pack)link(box,f.pack,u.pack,'ch-main')}
function link(p,f,t,c){var a=el('a','',c,p);a.setAttribute('data-href',f[0]);a.rel='noopener';el('span',t,'',a);el('small',(f[1]<10?f[1]:Math.round(f[1]))+' '+u.mb,'',a);gate(a)}
function gate(a){if(ok){a.href=a.getAttribute('data-href');a.removeAttribute('aria-disabled')}else{a.removeAttribute('href');a.setAttribute('aria-disabled','true')}}
function pick(z,quiet){cur=z;for(var k in Z)Z[k].classList.toggle('on',k===z.id);Z[z.id].style.animation='none';Z[z.id].parentNode.appendChild(Z[z.id]);panel.textContent='';
 var h2=el('h2','','',panel);(z.c||[]).forEach(function(c){var i=el('img','','ch-flag',h2);i.src='/img/flags/pays/'+c+'.svg';i.alt='';i.width=26;i.height=19});h2.appendChild(document.createTextNode(z[l]));var lab=el('label','','ch-ok',panel),c=el('input','','',lab);c.type='checkbox';c.checked=ok;el('span',u.ok,'',lab);
 c.onchange=function(){ok=c.checked;panel.querySelectorAll('a[data-href]').forEach(gate)};
 files(z,'standard','');
 var fg=el('figure','','ch-prev',panel),im=el('img','','',fg);im.width=578;im.height=433;im.loading='lazy';im.alt=(l==='fr'?'Aperçu de la carte : ':'Chart preview: ')+z[l];im.onerror=function(){fg.remove()};im.src='/img/cartes/'+z.id+'.jpg';
 el('figcaption',l==='fr'?'Aperçu d’un endroit de la zone, tel que l’application le dessine. © OpenStreetMap · EMODnet · GEBCO · Rijkswaterstaat':'One spot of the area, as drawn by the app. © OpenStreetMap · EMODnet · GEBCO · Rijkswaterstaat','',fg);
 var near=C.z.filter(function(o){var a=o.r,b=z.r;if(o===z)return false;var w=Math.min(a[0]+a[2],b[0]+b[2])-Math.max(a[0],b[0]),h=Math.min(a[1]+a[3],b[1]+b[3])-Math.max(a[1],b[1]);return w>8&&h>8});
 if(near.length){el('h3',u.also,'',panel);var nb=el('div','','ch-near',panel);near.forEach(function(o){var x=el('button',o[l],'',nb);x.type='button';x.onclick=function(){pick(o)}})}
 if(!quiet){view(frame(z));if(matchMedia('(max-width:900px)').matches)setTimeout(function(){panel.scrollIntoView({behavior:still?'auto':'smooth',block:'nearest'})},120)}}
document.querySelectorAll('.ch-views button').forEach(function(b){b.onclick=function(){view(views[b.dataset.v])}});
el('h2',u.pick,'',panel);el('p',u.pickp,'',panel);
svg.setAttribute('preserveAspectRatio','xMidYMid meet');svg.setAttribute('viewBox',vb.join(' '));view(views.north);
})();
