/* The wind dial of the NOROHE app, taken from its source. DO NOT EDIT BY HAND.
   Source: www/index.html (mkWind and what it needs), build 40.2-p, commit 19f6421. GPL-3.0, like the app and this site.
   Regenerate: sitetools/v2/wind-dial-build.js (only change to the drawing code: style="" attributes are applied by script, for the CSP). */
(function () {
'use strict';
const D2R=Math.PI/180;
const num=(v,d=1)=>(v==null||isNaN(v))?'--':Number(v).toFixed(d);
const DICT={"en":{"apparent":"apparent","vrai":"true","nœuds":"knots","tribord":"starboard","bâbord":"port","vitesse fond":"speed over ground","vitesse surface":"speed through water","courant":"current","nds":"kn","Vitesse fond":"Speed over ground","Vit. fond":"SOG","Vitesse surface":"Speed through water","Vit. surface":"STW","vent apparent":"apparent wind","vent vrai":"true wind","V":"V","A":"A","T":"T","W":"W","S":"S","R":"R"},"nl":{"apparent":"schijnbaar","vrai":"ware","nœuds":"knopen","tribord":"stuurboord","bâbord":"bakboord","vitesse fond":"snelheid over grond","vitesse surface":"snelheid door het water","courant":"stroom","nds":"kn","Vitesse fond":"Snelheid over grond","Vit. fond":"Snelh. grond","Vitesse surface":"Snelheid door water","Vit. surface":"Snelh. water","vent apparent":"schijnbare wind","vent vrai":"ware wind","V":"V","A":"A","T":"T","W":"W","S":"Z","R":"R"},"de":{"apparent":"scheinbar","vrai":"wahr","nœuds":"Knoten","tribord":"Steuerbord","bâbord":"Backbord","vitesse fond":"Fahrt über Grund","vitesse surface":"Fahrt durchs Wasser","courant":"Strom","nds":"kn","Vitesse fond":"Fahrt über Grund","Vit. fond":"Fahrt ü. Gr.","Vitesse surface":"Fahrt durchs Wasser","Vit. surface":"Fahrt d. Wasser","vent apparent":"scheinbarer Wind","vent vrai":"wahrer Wind","V":"V","A":"A","T":"T","W":"W","S":"S","R":"R"},"es":{"apparent":"aparente","vrai":"real","nœuds":"nudos","tribord":"estribor","bâbord":"babor","vitesse fond":"velocidad fondo","vitesse surface":"velocidad en la superficie","courant":"corriente","nds":"nd","Vitesse fond":"Velocidad fondo","Vit. fond":"Vel. fondo","Vitesse surface":"Velocidad superficie","Vit. surface":"Vel. superf.","vent apparent":"viento aparente","vent vrai":"viento real","V":"V","A":"A","T":"T","W":"W","S":"S","R":"R"}};
const I18N={get lang(){return (document.documentElement.lang||'en').slice(0,2)}};
const tr=s=>(DICT[I18N.lang]&&DICT[I18N.lang][s])||s;
/* the app's live values and settings, reduced to what the dial reads (noGo: the app's default) */
const D={},cfg={noGo:40},fresh=()=>true,hdgNow=()=>D.hdg,aT=()=>'';
function addDefs(html){const t=document.createElement('template');t.innerHTML=html.replace(/ style="/g,' data-st="');applySt(t.content);const d=document.createElement('div');d.className='appdefs';d.appendChild(t.content);document.body.insertBefore(d,document.body.firstChild)}
function applySt(r){for(const e of r.querySelectorAll('[data-st]')){e.style.cssText=e.getAttribute('data-st');e.removeAttribute('data-st')}}
const polar=(r,a)=>[150+r*Math.sin(a*D2R),150-r*Math.cos(a*D2R)];
function arcPath(r,a0,a1){const[x0,y0]=polar(r,a0),[x1,y1]=polar(r,a1);return`M${x0.toFixed(1)} ${y0.toFixed(1)}A${r} ${r} 0 ${Math.abs(a1-a0)>180?1:0} ${a1>a0?1:0} ${x1.toFixed(1)} ${y1.toFixed(1)}`}
const SVG=(c,body)=>`<svg class="dial${c}" viewBox="-40 -8 380 316" role="img">${body}</svg>`;
const DEFS=`<svg width="0" height="0" data-st="position:absolute" aria-hidden="true"><defs>
<linearGradient id="gRimM" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#F4FAFF"/><stop offset=".22" stop-color="#8FA8BA"/><stop offset=".45" stop-color="#2E4457"/><stop offset=".7" stop-color="#A9BFCF"/><stop offset="1" stop-color="#16232F"/></linearGradient><linearGradient id="gRimM2" x1="1" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#C9DCEA"/><stop offset=".5" stop-color="#4A6378"/><stop offset="1" stop-color="#0F1A24"/></linearGradient>
<linearGradient id="gRim" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".6"/><stop offset=".45" stop-color="#fff" stop-opacity=".06"/><stop offset="1" stop-color="#000" stop-opacity=".6"/></linearGradient>
<radialGradient id="gFace" cx=".5" cy=".36" r=".8"><stop offset="0" data-st="stop-color:var(--card)"/><stop offset=".7" data-st="stop-color:var(--surf2)"/><stop offset="1" data-st="stop-color:var(--bg)"/></radialGradient>
<linearGradient id="gGlass" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".2"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
<linearGradient id="gGauge" gradientUnits="userSpaceOnUse" x1="28" y1="0" x2="272" y2="0"><stop offset="0" data-st="stop-color:var(--wind)"/><stop offset=".55" data-st="stop-color:var(--ok)"/><stop offset="1" data-st="stop-color:var(--acc)"/></linearGradient>
<linearGradient id="gHeat" gradientUnits="userSpaceOnUse" x1="28" y1="0" x2="272" y2="0"><stop offset="0" data-st="stop-color:var(--wind)"/><stop offset=".5" data-st="stop-color:var(--ok)"/><stop offset=".78" data-st="stop-color:var(--warn)"/><stop offset="1" data-st="stop-color:var(--bad)"/></linearGradient>
<linearGradient id="gAw" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" data-st="stop-color:var(--wind)"/></linearGradient>
<linearGradient id="gSea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" data-st="stop-color:var(--wind)" stop-opacity=".5"/><stop offset="1" data-st="stop-color:var(--wind)" stop-opacity=".05"/></linearGradient>
<linearGradient id="gBed" x1="0" y1="0" x2="0" y2="1"><stop offset="0" data-st="stop-color:var(--mut)" stop-opacity=".55"/><stop offset="1" data-st="stop-color:var(--line)" stop-opacity=".9"/></linearGradient>
<linearGradient id="gHull" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset=".25" data-st="stop-color:var(--acc)"/><stop offset="1" stop-color="#000" stop-opacity=".45"/></linearGradient>
<linearGradient id="gSail" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".95"/><stop offset="1" data-st="stop-color:var(--wind)" stop-opacity=".55"/></linearGradient>
<filter id="fGlow" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="3.2" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
<filter id="fDrop" x="-30%" y="-30%" width="160%" height="170%"><feDropShadow dx="0" dy="2" stdDeviation="2.2" flood-color="#000" flood-opacity=".55"/></filter>
</defs></svg>`;
if(!document.getElementById('gRim'))addDefs(DEFS);
const GFXDEFS=`<svg width="0" height="0" data-st="position:absolute" aria-hidden="true"><defs>
<linearGradient id="gBez" x1="0" y1="0" x2="1" y2="1"><stop offset="0" data-st="stop-color:var(--dl-bz0)"/><stop offset=".3" data-st="stop-color:var(--dl-bz1)"/><stop offset=".55" data-st="stop-color:var(--dl-bz2)"/><stop offset=".8" data-st="stop-color:var(--dl-bz3)"/><stop offset="1" data-st="stop-color:var(--dl-bz4)"/></linearGradient>
<linearGradient id="gBez2" x1="1" y1="1" x2="0" y2="0"><stop offset="0" data-st="stop-color:var(--dl-bz0)"/><stop offset=".35" data-st="stop-color:var(--dl-bz1)"/><stop offset=".7" data-st="stop-color:var(--dl-bz2)"/><stop offset="1" data-st="stop-color:var(--dl-bz4)"/></linearGradient>
<radialGradient id="gFaceR" cx=".5" cy=".38" r=".75"><stop offset="0" data-st="stop-color:var(--dl-f0)"/><stop offset=".6" data-st="stop-color:var(--dl-f1)"/><stop offset="1" data-st="stop-color:var(--dl-f2)"/></radialGradient>
<radialGradient id="gHubR" cx=".4" cy=".3" r=".9"><stop offset="0" data-st="stop-color:var(--dl-hub0)"/><stop offset="1" data-st="stop-color:var(--dl-hub1)"/></radialGradient>
<linearGradient id="gInset" x1="0" y1="0" x2="0" y2="1"><stop offset="0" data-st="stop-color:var(--dl-ins)" stop-opacity=".65"/><stop offset=".5" data-st="stop-color:var(--dl-ins)" stop-opacity="0"/><stop offset="1" stop-color="#fff" stop-opacity=".22"/></linearGradient>
<linearGradient id="gGlassR" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" data-st="stop-opacity:var(--dl-gl)"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
<linearGradient id="gHullR" x1="0" y1="0" x2="1" y2="0"><stop offset="0" data-st="stop-color:var(--dl-h0)"/><stop offset=".5" data-st="stop-color:var(--dl-h1)"/><stop offset="1" data-st="stop-color:var(--dl-h2)"/></linearGradient>
<linearGradient id="gBatM" x1="0" y1="0" x2="0" y2="1"><stop offset="0" data-st="stop-color:var(--dl-bz0)"/><stop offset=".5" data-st="stop-color:var(--dl-bz1)"/><stop offset="1" data-st="stop-color:var(--dl-bz2)"/></linearGradient>
<linearGradient id="gBatG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" data-st="stop-color:var(--gx-ok0)"/><stop offset=".35" data-st="stop-color:var(--gx-ok1)"/><stop offset="1" data-st="stop-color:var(--gx-ok2)"/></linearGradient>
<linearGradient id="gBatO" x1="0" y1="0" x2="0" y2="1"><stop offset="0" data-st="stop-color:var(--gx-wn0)"/><stop offset=".35" data-st="stop-color:var(--gx-wn1)"/><stop offset="1" data-st="stop-color:var(--gx-wn2)"/></linearGradient>
<linearGradient id="gBatR" x1="0" y1="0" x2="0" y2="1"><stop offset="0" data-st="stop-color:var(--gx-bd0)"/><stop offset=".35" data-st="stop-color:var(--gx-bd1)"/><stop offset="1" data-st="stop-color:var(--gx-bd2)"/></linearGradient>
<linearGradient id="gBatN" x1="0" y1="0" x2="0" y2="1"><stop offset="0" data-st="stop-color:var(--dl-bz3)"/><stop offset="1" data-st="stop-color:var(--dl-bz2)"/></linearGradient>
<linearGradient id="gTkBody" x1="0" y1="0" x2="1" y2="0"><stop offset="0" data-st="stop-color:var(--dl-bz2)"/><stop offset=".45" data-st="stop-color:var(--dl-bz1)"/><stop offset="1" data-st="stop-color:var(--dl-hub1)"/></linearGradient>
<linearGradient id="gTkF" x1="0" y1="0" x2="1" y2="0"><stop offset="0" data-st="stop-color:var(--gx-fu2)"/><stop offset=".45" data-st="stop-color:var(--gx-fu0)"/><stop offset="1" data-st="stop-color:var(--gx-fu1)"/></linearGradient>
<linearGradient id="gTkW" x1="0" y1="0" x2="1" y2="0"><stop offset="0" data-st="stop-color:var(--gx-wa2)"/><stop offset=".45" data-st="stop-color:var(--gx-wa0)"/><stop offset="1" data-st="stop-color:var(--gx-wa1)"/></linearGradient>
<linearGradient id="gTkG" x1="0" y1="0" x2="1" y2="0"><stop offset="0" data-st="stop-color:var(--gx-gr2)"/><stop offset=".45" data-st="stop-color:var(--gx-gr0)"/><stop offset="1" data-st="stop-color:var(--gx-gr1)"/></linearGradient>
<linearGradient id="gTkB" x1="0" y1="0" x2="1" y2="0"><stop offset="0" data-st="stop-color:var(--gx-bl2)"/><stop offset=".45" data-st="stop-color:var(--gx-bl0)"/><stop offset="1" data-st="stop-color:var(--gx-bl1)"/></linearGradient>
<linearGradient id="gTkN" x1="0" y1="0" x2="1" y2="0"><stop offset="0" data-st="stop-color:var(--dl-bz2)"/><stop offset=".45" data-st="stop-color:var(--dl-bz3)"/><stop offset="1" data-st="stop-color:var(--dl-bz1)"/></linearGradient>
</defs></svg>`;
if(!document.getElementById('gBez'))addDefs(GFXDEFS);
const FACE=(r=140)=>`<g class="cl-only"><circle cx="150" cy="150" r="${r+9}" fill="#000" opacity=".28" data-st="transform:translateY(4px)"/><circle cx="150" cy="150" r="${r+7}" fill="url(#gRim)"/><circle cx="150" cy="150" r="${r+3}" fill="var(--bg)"/><circle cx="150" cy="150" r="${r}" fill="url(#gFace)"/><circle cx="150" cy="150" r="${r}" fill="none" stroke="#000" stroke-opacity=".4" stroke-width="3"/><path d="M${(150-r*.78).toFixed(1)} ${(150-r*.6).toFixed(1)}A${r} ${r} 0 0 1 ${(150+r*.78).toFixed(1)} ${(150-r*.6).toFixed(1)}Q150 ${(150-r*.28).toFixed(1)} ${(150-r*.78).toFixed(1)} ${(150-r*.6).toFixed(1)}Z" fill="url(#gGlass)" pointer-events="none"/></g><g class="rl-only"><circle cx="150" cy="156" r="${r+9}" fill="#000" opacity=".3"/><circle cx="150" cy="150" r="${r+9}" fill="url(#gBez)"/><circle cx="150" cy="150" r="${r+4.5}" fill="url(#gBez2)"/><circle cx="150" cy="150" r="${r+1.6}" fill="var(--dl-ring)"/><circle cx="150" cy="150" r="${r}" fill="url(#gFaceR)"/><circle cx="150" cy="150" r="${r-2}" fill="none" stroke="url(#gInset)" stroke-width="4"/><path d="M${(150-r*.78).toFixed(1)} ${(150-r*.6).toFixed(1)}A${r} ${r} 0 0 1 ${(150+r*.78).toFixed(1)} ${(150-r*.6).toFixed(1)}Q150 ${(150-r*.28).toFixed(1)} ${(150-r*.78).toFixed(1)} ${(150-r*.6).toFixed(1)}Z" fill="url(#gGlassR)" pointer-events="none"/></g>`;
function staticFace(){   // graduations fixes (angles par rapport à l'étrave), sans cap
  let h='';
  for(let a=0;a<360;a+=10){const m=a%30===0,[x0,y0]=polar(m?102:107,a),[x1,y1]=polar(120,a);
    h+=`<line class="tick${m?' m':''}" x1="${x0.toFixed(1)}" y1="${y0.toFixed(1)}" x2="${x1.toFixed(1)}" y2="${y1.toFixed(1)}"/>`}
  [[60,60],[90,90],[120,120],[240,120],[270,90],[300,60]].forEach(([a,l])=>{const[x,y]=polar(93,a);
    h+=`<text class="sm" data-a="${a}" x="${x.toFixed(1)}" y="${(y+4).toFixed(1)}" text-anchor="middle" data-st="font-size:11px;opacity:.6">${l}</text>`});
  return h;
}
function rlWindFace(){   // cadran relief : graduations fines, repères majeurs clairs, chiffres nets (angles par rapport à l'étrave)
  let a5='',a10='',a30='';
  for(let a=0;a<360;a+=5){const m=a%30===0,md=a%10===0,[x0,y0]=polar(m?106:md?112:116,a),[x1,y1]=polar(124,a),d=`M${x0.toFixed(1)} ${y0.toFixed(1)}L${x1.toFixed(1)} ${y1.toFixed(1)}`;
    if(m)a30+=d;else if(md)a10+=d;else a5+=d}
  let t='';
  [[30,30],[60,60],[90,90],[120,120],[150,150],[210,150],[240,120],[270,90],[300,60],[330,30]].forEach(([a,l])=>{const[x,y]=polar(87,a);
    t+=`<text data-a="${a}" x="${x.toFixed(1)}" y="${(y+4.6).toFixed(1)}" text-anchor="middle" data-st="font:800 13px var(--num);fill:var(--dl-num);stroke:none">${l}</text>`});
  return`<path d="${a5}" stroke="var(--dl-tk)" stroke-width="1.1" opacity=".75" fill="none"/><path d="${a10}" stroke="var(--dl-tk)" stroke-width="1.6" fill="none"/><path d="${a30}" stroke="var(--dl-tkm)" stroke-width="3" stroke-linecap="round" fill="none"/>${t}`;
}
const rlBlade=(tip,hw,c1,c2,cy,ab,at,yw,yb)=>`<g class="rl-only"><path d="M${150+3} ${tip+4}L${150+hw+3} ${yw+3}L${150+3} ${yb+3}Z" fill="#000" opacity=".32"/><path d="M150 ${tip}L${150+hw} ${yw}L150 ${yb}Z" fill="var(${c2})"/><path d="M150 ${tip}L${150-hw} ${yw}L150 ${yb}Z" fill="var(${c1})"/><path d="M150 ${tip}L${150+hw} ${yw}L150 ${yb}L${150-hw} ${yw}Z" fill="none" stroke="var(--dl-ln)" stroke-width=".9" stroke-linejoin="round"/><g class="ltb"><circle cx="150" cy="${cy}" r="9.5" fill="var(${ab})" stroke="var(--dl-ln)" stroke-width="1"/><circle cx="150" cy="${cy}" r="8.2" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width=".8"/><text class="lt" data-cy="${cy}" x="150" y="${cy+4.7}" text-anchor="middle" data-st="font:800 13px var(--num);fill:var(${at});stroke:none"></text></g></g>`;
const BOATW=`<g class="wHull"><g class="cl-only"><path d="M150 98C163 112 168 140 167 168C167 190 162 202 158 206L142 206C138 202 133 190 133 168C132 140 137 112 150 98Z" fill="var(--mut)" fill-opacity=".22" stroke="var(--mut)" stroke-width="1.4"/><path d="M150 112V196" stroke="var(--mut)" stroke-opacity=".5"/></g><g class="rl-only"><path d="M154 102C167 116 172 142 171 170C171 192 166 204 162 210L146 210C142 206 137 194 137 170C136 142 141 116 154 102Z" fill="#000" opacity=".3"/><path d="M150 98C163 112 168 140 167 168C167 190 162 202 158 206L142 206C138 202 133 190 133 168C132 140 137 112 150 98Z" fill="url(#gHullR)" stroke="var(--dl-hs)" stroke-width="1.2"/><path d="M150 98C137 112 132 140 133 168C133 190 138 202 142 206" fill="none" stroke="var(--port)" stroke-width="2.6" stroke-linecap="round"/><path d="M150 98C163 112 168 140 167 168C167 190 162 202 158 206" fill="none" stroke="var(--stbd)" stroke-width="2.6" stroke-linecap="round"/><path d="M150 114V198" stroke="var(--dl-hs)" stroke-opacity=".55" stroke-width="1"/><path d="M141 140C141 128 145 118 148 112" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="2.4" stroke-linecap="round"/></g></g>`;
const WINW=x=>`<g class="cl-only"><rect x="${x}" y="126" width="48" height="52" rx="9" fill="var(--surf2)" fill-opacity=".55" stroke="var(--line)" stroke-width="1.2"/></g><g class="rl-only"><rect x="${x}" y="128.5" width="48" height="52" rx="9" fill="#000" opacity=".28"/><rect x="${x-1.5}" y="124.5" width="51" height="55" rx="10.5" fill="url(#gBez)"/><rect x="${x}" y="126" width="48" height="52" rx="9" fill="url(#gHubR)"/><rect x="${x}" y="126" width="48" height="52" rx="9" fill="none" stroke="url(#gInset)" stroke-width="2.6"/><path d="M${x+4} 146Q${x+4} 129 ${x+13} 129H${x+35}Q${x+44} 129 ${x+44} 146Q${x+24} 138 ${x+4} 146Z" fill="url(#gGlassR)" pointer-events="none"/></g>`;
function mkWind(root){
  root.innerHTML=(SVG(' stale',`${FACE(146)}<g class="dArcs" data-st="filter:url(#fGlow)"><path class="dArcS" d="${arcPath(138,25,110)}" fill="none" stroke="var(--stbd)" stroke-width="5" stroke-linecap="round" opacity=".95"/><path class="dArcP" d="${arcPath(138,-110,-25)}" fill="none" stroke="var(--port)" stroke-width="5" stroke-linecap="round" opacity=".95"/></g>
   <g class="dNoGo"></g>${BOATW}${WINW(80)}${WINW(172)}<g class="dRing cl-only">${staticFace()}</g><g class="rl-only">${rlWindFace()}</g><path d="M150 14 l-9 -14 h18 z" fill="var(--acc)" data-st="filter:url(#fDrop)"/>
   <defs><linearGradient id="gAwR" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="#bfe6ff"/><stop offset=".35" stop-color="var(--wind)"/><stop offset="1" stop-color="#14527f"/></linearGradient>
     <linearGradient id="gTwR" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="#ffffff"/><stop offset=".5" stop-color="#dfe6ea"/><stop offset="1" stop-color="#8d9aa3"/></linearGradient></defs>
   <g class="dAw needle" opacity="0"><g class="cl-only"><g data-st="filter:url(#fDrop)"><path d="M139 26 Q150 17 161 26 L151.6 64 Q150 66 148.4 64 Z" fill="url(#gAwR)" stroke="#0e3a5c" stroke-opacity=".75" stroke-width="1.1" stroke-linejoin="round"/></g><path d="M142.5 27 L149 62" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="1.3" stroke-linecap="round"/><text class="dAwL lt" x="150" y="52" text-anchor="middle" data-st="font-family:var(--num);font-size:15px;font-weight:800;fill:#fff;paint-order:stroke;stroke:#0e3a5c;stroke-width:2px" data-cy="48">A</text></g>${rlBlade(14,13,'--dl-a1','--dl-a2',34,'--dl-ab','--dl-at',38,66)}</g>
   <g class="dTw needle" opacity="0"><g class="cl-only"><g data-st="filter:url(#fDrop)"><path d="M140 27 Q150 19 160 27 L151.4 66 Q150 68 148.6 66 Z" fill="url(#gTwR)" stroke="var(--tx)" stroke-width="2" stroke-linejoin="round"/></g><path d="M143.5 28 L149 62" fill="none" stroke="#fff" stroke-opacity=".9" stroke-width="1.3" stroke-linecap="round"/><text class="dTwL lt" x="150" y="50" text-anchor="middle" data-st="font-family:var(--num);font-size:15px;font-weight:800;fill:var(--tx)" data-cy="46">V</text></g>${rlBlade(36,9,'--dl-t1','--dl-t2',56,'--dl-tb','--dl-tt',52,66)}</g>
   <text x="104" y="139" text-anchor="middle" class="wLab hlA">apparent</text><text class="wVal dAsv" x="104" y="163" text-anchor="middle">--</text><text x="104" y="174.5" text-anchor="middle" class="wUn">nœuds</text>
   <text x="196" y="139" text-anchor="middle" class="wLab hlV">vrai</text><text class="wVal dTsv" x="196" y="163" text-anchor="middle">--</text><text x="196" y="174.5" text-anchor="middle" class="wUn">nœuds</text>
   <g class="dSideA"><text class="dlab" x="338" y="8" text-anchor="end" data-st="font-size:12px">apparent</text><text class="dAv" x="338" y="31" text-anchor="end" data-st="font-family:var(--num);font-size:26px;font-weight:600;fill:var(--mut)">--</text><text class="dAs" x="338" y="44" text-anchor="end" data-st="font-size:11px;font-weight:600">&#8203;</text></g>
   <g class="dSideT"><text class="dlab" x="338" y="250" text-anchor="end" data-st="font-size:12px">vrai</text><text class="dTv" x="338" y="273" text-anchor="end" data-st="font-family:var(--num);font-size:26px;font-weight:600;fill:var(--mut)">--</text><text class="dTs" x="338" y="286" text-anchor="end" data-st="font-size:11px;font-weight:600">&#8203;</text></g>
   <g class="dCornS"><text class="dlab" x="-38" y="8" text-anchor="start" data-st="font-size:12px">vitesse fond</text><text class="dSogV" x="-38" y="31" text-anchor="start" data-st="font-family:var(--num);font-size:26px;font-weight:600;fill:var(--tx)">--</text><text class="dlab" x="-38" y="44" text-anchor="start" data-st="font-size:12px">nœuds</text></g>
   <g class="dCornW"><text class="dStwV" x="-38" y="262" text-anchor="start" data-st="font-family:var(--num);font-size:26px;font-weight:600;fill:var(--tx)">--</text><text class="dlab" x="-38" y="285" text-anchor="start" data-st="font-size:12px">vitesse surface</text><text class="dlab" x="-38" y="297" text-anchor="start" data-st="font-size:12px">nœuds</text></g>
   <g class="dCurG" transform="translate(-24 150)"><text class="dlab" x="-14" y="-21" text-anchor="start" data-st="font-size:12px">courant</text><g class="dCurA" opacity=".25"><path transform="scale(.58)" d="M0 -23 L9.5 -5 L3.4 -5 L3.4 23 L-3.4 23 L-3.4 -5 L-9.5 -5 Z" fill="var(--wind)" stroke="var(--tx)" stroke-opacity=".4" stroke-width="1.4"/></g><text class="dCur" x="-14" y="28" text-anchor="start" data-st="font-family:var(--num);font-size:12px;font-weight:600;fill:var(--wind)">--</text><text class="dCurD" x="-14" y="42" text-anchor="start" data-st="font-family:var(--num);font-size:12px;fill:var(--mut)"></text></g>`));applySt(root);
  const q=s=>root.querySelector(s);let dh=0;
  const wv=(sel,t)=>{const e=q(sel),bo=+(q('svg').dataset.boost||1);if(e.textContent!==t||e.dataset.bo!==String(bo)){e.textContent=t;e.dataset.bo=String(bo);e.style.fontSize=((t.length>=4?18:24)*bo).toFixed(1)+'px'}};
  /* libellés latéraux (vitesse fond / surface, courant) : jamais sur la couronne, quelle que soit la langue — police réduite (mini 10.5), puis forme abrégée */
  const SF=(t,v)=>t.style.setProperty('font-size',(typeof v==='number'?v+'px':v),'important');const sideFit=(()=>{let key='';const SH={dCornS:['Vitesse fond','Vit. fond'],dCornW:['Vitesse surface','Vit. surface']};return()=>{const svg=q('svg');if(svg.classList.contains('cmp'))return;
    const els=[...svg.querySelectorAll('.dCornS text,.dCornW text,.dCurG text')];const k=I18N.lang+'|'+els.map(e=>e.textContent).join('|');if(k===key)return;
    const ring=y=>150-Math.sqrt(Math.max(0,156*156-(y-150)*(y-150)))-3,inv=svg.getCTM()&&svg.getCTM().inverse();if(!inv)return;
    const fits=t=>{const bb=t.getBBox();if(!bb.width)return true;const M=inv.multiply(t.getCTM()),r=M.a*(bb.x+bb.width)+M.c*bb.y+M.e,yT=M.b*bb.x+M.d*bb.y+M.f,yB=M.b*bb.x+M.d*(bb.y+bb.height)+M.f,lim=Math.min(ring(yT),ring(yB),ring(150+(yT+yB)/2-150));return r<=lim};
    els.forEach(t=>{if(t.__fs==null){t.__fs=t.classList.contains('dlab')?11.5:12;t.__tx=null}SF(t,t.__fs+'px')});
    els.forEach(t=>{if(fits(t))return;let f=t.__fs;while(f>10.5&&!fits(t)){f-=.5;SF(t,f+'px')}
      if(!fits(t)&&t.classList.contains('dlab')){const g=t.parentNode.getAttribute('class'),sh=SH[g];if(sh){const w=tr(sh[0]),a=w.charAt(0).toLowerCase()+w.slice(1);if(t.textContent.length>a.length&&!/^\d|^nœuds|^knots|^nds/.test(t.textContent)){t.textContent=tr(sh[1]).replace(/^./,c=>c.toLowerCase());SF(t,t.__fs+'px');while(parseFloat(t.style.fontSize)>10.5&&!fits(t))SF(t,(parseFloat(t.style.fontSize)-.5)+'px')}}}});
    key=I18N.lang+'|'+els.map(e=>e.textContent).join('|')}})();
  const hull=()=>{const w=root.getBoundingClientRect().width;q('svg').classList.toggle('nohull',w>0&&w*108/380<40)};if(window.ResizeObserver)new ResizeObserver(hull).observe(root);hull();
  return()=>{
    const h=hdgNow();
    q('svg').classList.toggle('stale',!fresh('aws')&&!fresh('tws'));
    q('.dSogV').textContent=fresh('sog')?num(D.sog):'--';
    const WLt=({fr:['V','A'],en:['T','A'],nl:['W','S'],de:['W','S'],es:['R','A']})[I18N.lang]||['V','A'];
    const nd=(s,ok,ang,L,lt)=>{const e=q(s);e.setAttribute('opacity',ok?1:0);if(ok){e.style.transform=`rotate(${ang}deg)`;e.querySelectorAll('.lt').forEach(t=>{t.textContent=lt;t.setAttribute('transform',`rotate(${(-ang).toFixed(1)} 150 ${t.dataset.cy||L})`)})}};
    nd('.dAw',fresh('awa'),D.awa,48,WLt[1]);nd('.dTw',fresh('twa'),D.twa,46,WLt[0]);
    {const mk=[fresh('awa')?D.awa:null,fresh('twa')?D.twa:null].filter(x=>x!=null);root.querySelectorAll('text[data-a]').forEach(t=>{const a=+t.dataset.a,hit=mk.some(m=>Math.abs(((m-a+540)%360)-180)<14);if(t.__h!==hit){t.__h=hit;t.classList.toggle('dodge',hit)}})}
    const side=(ok,ang,v,sd)=>{const ev=q(v),es=q(sd);if(!ok){ev.textContent='--';ev.style.fill='var(--mut)';es.textContent='';return}
      const a=((ang%360)+540)%360-180;ev.textContent=Math.round(Math.abs(a))+'°';es.textContent=tr(a>=0?'tribord':'bâbord');const c=a>=0?'var(--stbd)':'var(--port)';ev.style.fill=c;es.style.fill=c};
    {const st=fresh('stw')?D.stw:null;q('.dStwV').textContent=st!=null?num(st):'--';
      let ok=false;if(st!=null&&fresh('sog')&&fresh('cog')&&fresh('hdg')){const vx=D.sog*Math.sin(D.cog*D2R)-st*Math.sin(D.hdg*D2R),vy=D.sog*Math.cos(D.cog*D2R)-st*Math.cos(D.hdg*D2R),c=Math.hypot(vx,vy),dr=((Math.atan2(vx,vy)/D2R)+360)%360;
        ok=true;q('.dCur').textContent=num(c)+' nds';q('.dCurD').textContent=c>=0.2?aT(dr,{hdg:true}):'';
        const A=q('.dCurA');A.setAttribute('transform','rotate('+(c>=0.2?((dr-D.hdg+360)%360):0).toFixed(0)+')');A.setAttribute('opacity',c>=0.2?1:.3)}
      if(!ok){q('.dCur').textContent='--';q('.dCurD').textContent='';q('.dCurA').setAttribute('opacity',.25)}}
    wv('.dAsv',fresh('aws')?num(D.aws):'--');wv('.dTsv',fresh('tws')?num(D.tws):'--');
    side(fresh('awa'),D.awa,'.dAv','.dAs');side(fresh('twa'),D.twa,'.dTv','.dTs');
    wv('.dAsv',fresh('aws')?num(D.aws):'--');wv('.dTsv',fresh('tws')?num(D.tws):'--');
    side(fresh('awa'),D.awa,'.dAv','.dAs');side(fresh('twa'),D.twa,'.dTv','.dTs');
    sideFit();
    const ng=Math.max(0,Math.min(80,+cfg.noGo||0)),gE=q('.dNoGo');
    if(gE.dataset.n!==String(ng)){gE.dataset.n=String(ng);const a0=ng>0?ng:25;q('.dArcS').setAttribute('d',arcPath(138,a0,110));q('.dArcP').setAttribute('d',arcPath(138,-110,-a0));
      if(!ng)gE.innerHTML='';
      else{const[xa,ya]=polar(104,-ng),[xb,yb]=polar(104,ng),[xc,yc]=polar(150,-ng),[xd,yd]=polar(150,ng);
        gE.innerHTML=`<path class="ngB" d="${arcPath(130,-ng,ng)}" fill="none" stroke="var(--bad)" stroke-width="26" opacity=".32"/>
        <path d="M${xa.toFixed(1)} ${ya.toFixed(1)}L${xc.toFixed(1)} ${yc.toFixed(1)}M${xb.toFixed(1)} ${yb.toFixed(1)}L${xd.toFixed(1)} ${yd.toFixed(1)}" stroke="var(--bad)" stroke-width="2.4" stroke-linecap="round"/>
        <text x="${polar(ng>55?97:80,-ng)[0].toFixed(1)}" y="${(polar(ng>55?97:80,-ng)[1]+4).toFixed(1)}" text-anchor="middle" data-st="font-size:12px;fill:var(--bad);font-weight:600">${ng}°</text>
        <text x="${polar(ng>55?97:80,ng)[0].toFixed(1)}" y="${(polar(ng>55?97:80,ng)[1]+4).toFixed(1)}" text-anchor="middle" data-st="font-size:12px;fill:var(--bad);font-weight:600">${ng}°</text>`}}
    applySt(gE);const nb=gE.querySelector('.ngB');if(nb)nb.setAttribute('opacity',fresh('twa')&&Math.abs(D.twa)<ng?'.7':'.32');
  };
}
window.NHwind = {
  build: '40.2-p',
  text: { num: v => num(v), word: tr },
  create(root) {
    const paint = mkWind(root);
    /* what the app's translator does on its own screens */
    root.querySelectorAll('text.wLab,text.wUn,text.dlab').forEach(t => { t.textContent = tr(t.textContent); });
    return function (v) {
      Object.assign(D, v);
      paint();
      const c = root.querySelector('.dCur'); c.textContent = c.textContent.replace(/nds$/, tr('nds'));
      root.querySelectorAll('.needle .lt').forEach(t => { const w = tr(t.textContent); if (w !== t.textContent) t.textContent = w; });
    };
  }
};
})();
