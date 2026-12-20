'use strict';
/* Audit des fonctions calculées restantes : écart à la route (rtXtd), vent prévu le long de la route (rtFcst), bilan météo de la fiche de départ (depWxStats),
   position des photos (phExif : degrés-minutes-secondes, hémisphères, heures ; phInterp : interpolation sur la trace), position lue en VHF (degrés / minutes décimales). */
module.exports=async({p,T,D_,dA})=>{
let seed=2024;const rnd=()=>{seed=(seed*1103515245+12345)&0x7fffffff;return seed/0x7fffffff};
const rad=Math.PI/180,R0=3440.065;
const vec=(la,lo)=>[Math.cos(la*rad)*Math.cos(lo*rad),Math.cos(la*rad)*Math.sin(lo*rad),Math.sin(la*rad)];
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],nrm=a=>{const l=Math.hypot(...a);return a.map(x=>x/l)};
const dist=(a,b)=>Math.acos(Math.min(1,dot(vec(...a),vec(...b))))*R0;
/* distance (NM) d'un point à un segment de grand cercle : oracle vectoriel */
const segD=(P,A,B)=>{const a=vec(...A),b=vec(...B),q=vec(...P),n=nrm(cross(a,b));const proj=nrm(q.map((x,i)=>x-dot(q,n)*n[i]));
  const ab=Math.acos(Math.min(1,dot(a,b)));const onSeg=Math.acos(Math.min(1,dot(a,proj)))+Math.acos(Math.min(1,dot(proj,b)))<=ab+1e-9;
  return onSeg?Math.abs(Math.asin(dot(q,n)))*R0:Math.min(dist(P,A),dist(P,B))};
/* ---------- rtXtd ---------- */
{const cases=[];
 const rt=[[48.0,-5.0],[48.1,-4.8],[48.15,-4.5],[48.3,-4.4],[48.4,-4.0]];
 for(let i=0;i<40;i++)cases.push({rt,pos:[48+rnd()*0.5-0.05,-5.1+rnd()*1.2]});
 cases.push({rt:[[10,179.9],[10.1,-179.9],[10.2,-179.8]],pos:[10.05,-180]});     // route à cheval sur l'antiméridien, bateau sur la route
 cases.push({rt:[[10,179.9],[10.1,-179.9],[10.2,-179.8]],pos:[10.05,179.99]});
 const R=await p.evaluate(cs=>cs.map(c=>rtXtd({lat:c.pos[0],lon:c.pos[1]},c.rt.map(q=>({la:q[0],lo:q[1]})))),cases);
 let bad=0,mx=0,info='';cases.forEach((c,i)=>{let o=Infinity;for(let k=1;k<c.rt.length;k++)o=Math.min(o,segD(c.pos,c.rt[k-1],c.rt[k]));const e=Math.abs(R[i]-o),tol=0.02+0.01*o;mx=Math.max(mx,e);if(e>tol){bad++;if(info.length<300)info+=` [#${i}: ${R[i].toFixed(3)} att. ${o.toFixed(3)}]`}});
 T('route','écart à la route prévue (rtXtd) : 42 cas dont route à cheval sur l\'antiméridien et aux hautes latitudes (oracle vectoriel)',bad===0,'écart max '+mx.toFixed(3)+' NM'+info,mx)}
/* ---------- rtFcst ---------- */
{const R=await p.evaluate(()=>{const rt=[{t:0,ws:10,wd:350},{t:3600e3,ws:20,wd:10},{t:7200e3,ws:20,wd:null}];return[rtFcst(rt,1800e3),rtFcst(rt,3600e3),rtFcst(rt,-1),rtFcst(rt,8000e3),rtFcst(rt,5400e3)]});
 T('route','vent prévu le long de la route : interpolation de la force (10 → 20 nds à mi-chemin : 15) et de la direction par le plus court chemin (350° → 010° : 0°)',Math.abs(R[0].ws-15)<1e-9&&Math.abs(((R[0].wd+180)%360)-180)<1e-9,JSON.stringify(R[0]));
 T('route','hors de la durée de la route : aucune prévision ; direction absente d\'un côté : null',R[2]===null&&R[3]===null&&R[4].wd===null,JSON.stringify([R[2],R[3],R[4]]))}
/* ---------- depWxStats ---------- */
{const R=await p.evaluate(()=>depWxStats([{t:1,w:10,g:15,dir:350,h:1,r:0.5,p:1010},{t:2,w:20,g:25,dir:10,h:2,r:1.5,p:1000},{t:3,w:null,g:null,dir:null,h:null,r:null,p:null}],{}));
 T('départ','bilan météo de la fiche : vent mini–maxi, rafale max, vague max, pression mini–maxi',R.w[0]===10&&R.w[1]===20&&R.g===25&&R.h===2&&R.p[0]===1000&&R.p[1]===1010&&R.t1===3,JSON.stringify(R));
 T('départ','direction du vent de la période : moyenne vectorielle pondérée par la force (350° ×10 et 10° ×20 → ≈ 3,7°), jamais 180° (moyenne arithmétique)',Math.abs(((R.dir+180)%360)-180-3.7)<0.5,String(R.dir));
 D_('départ','« pluie » de la fiche = MAXIMUM des cumuls par pas de prévision ('+R.r+' mm ici), pas le cumul de la période (classe B : libellé ambigu)','')}
/* ---------- photos : EXIF ---------- */
{const jpeg=(le,spec)=>{
  const u16=v=>le?[v&255,(v>>8)&255]:[(v>>8)&255,v&255],u32=v=>le?[v&255,(v>>8)&255,(v>>16)&255,(v>>>24)&255]:[(v>>>24)&255,(v>>16)&255,(v>>8)&255,v&255];
  const asc=s=>[...Buffer.from(s+'\0','latin1')],rat=(n,d)=>[...u32(n),...u32(d)];
  const E=(tag,type,count,data)=>({tag,type,count,data});
  const i0=spec.i0.slice();if(spec.ex)i0.push({tag:0x8769,type:4,count:1,ptr:0,data:[0,0,0,0]});if(spec.gps)i0.push({tag:0x8825,type:4,count:1,ptr:0,data:[0,0,0,0]});
  const ifds=[i0,spec.ex,spec.gps].filter(Boolean);
  const size=n=>2+12*n.length+4;let off=8;const offs=[];ifds.forEach(f=>{offs.push(off);off+=size(f)});const dataAt=off;const dataBuf=[];
  let k2=1;if(spec.ex){i0.find(e=>e.tag===0x8769).ptr=offs[k2];k2++}if(spec.gps)i0.find(e=>e.tag===0x8825).ptr=offs[k2];
  const lay=f=>{const out=[...u16(f.length)];f.sort((a,b)=>a.tag-b.tag).forEach(e=>{out.push(...u16(e.tag),...u16(e.type),...u32(e.count));
     let d=e.data;if(e.ptr!=null)d=u32(e.ptr);
     if(d.length<=4){out.push(...d);for(let k=d.length;k<4;k++)out.push(0)}
     else{out.push(...u32(dataAt+dataBuf.length));dataBuf.push(...d);if(dataBuf.length%2)dataBuf.push(0)}});out.push(0,0,0,0);return out};
  const body=[...lay(i0)];if(spec.ex)body.push(...lay(spec.ex.slice()));if(spec.gps)body.push(...lay(spec.gps.slice()));
  const tiff=[...(le?[0x49,0x49]:[0x4D,0x4D]),...u16(42),...u32(8),...body,...dataBuf];
  const app=[...Buffer.from('Exif\0\0','latin1'),...tiff];const L=app.length+2;
  return Buffer.from([0xFF,0xD8,0xFF,0xE1,(L>>8)&255,L&255,...app,0xFF,0xD9])};
 const u16=(le,v)=>le?[v&255,(v>>8)&255]:[(v>>8)&255,v&255],u32=(le,v)=>le?[v&255,(v>>8)&255,(v>>16)&255,(v>>>24)&255]:[(v>>>24)&255,(v>>16)&255,(v>>8)&255,v&255];
 const asc=s=>[...Buffer.from(s+'\0','latin1')],rat=(le,n,d)=>[...u32(le,n),...u32(le,d)];
 const mkSpec=(le,o)=>{const A=(t,s)=>({tag:t,type:2,count:s.length+1,data:asc(s)}),Rt=(t,v)=>({tag:t,type:5,count:v.length,data:v.flatMap(x=>rat(le,x[0],x[1]))});
   const gps=[];if(o.lat){gps.push(A(1,o.lat[0]),Rt(2,o.lat[1]))}if(o.lon){gps.push(A(3,o.lon[0]),Rt(4,o.lon[1]))}
   if(o.alt){gps.push({tag:5,type:1,count:1,data:[o.alt[0]]},Rt(6,[o.alt[1]]))}if(o.gtime)gps.push(Rt(7,o.gtime));if(o.gdate)gps.push(A(0x1D,o.gdate));
   const ex=[];if(o.dt)ex.push(A(0x9003,o.dt));if(o.off)ex.push(A(0x9011,o.off));
   return{i0:[{tag:0x0112,type:3,count:1,data:[...u16(le,6),0,0]}],ex:ex.length?ex:null,gps:gps.length?gps:null}};
 const cases=[
  {nm:'little-endian, 48°23\'24,5" N 4°29\'27,2" O, alt 12,5 m, heure locale + décalage +02:00',le:true,o:{lat:['N',[[48,1],[23,1],[245,10]]],lon:['W',[[4,1],[29,1],[272,10]]],alt:[0,[125,10]],dt:'2026:06:21 14:30:15',off:'+02:00'},exp:{lat:48+23/60+24.5/3600,lon:-(4+29/60+27.2/3600),alt:12.5,t:Date.UTC(2026,5,21,12,30,15)}},
  {nm:'big-endian, 33°51\'S 151°12\'E, sous le niveau de la mer, heure GPS (UTC) sans décalage',le:false,o:{lat:['S',[[33,1],[51,1],[0,1]]],lon:['E',[[151,1],[12,1],[0,1]]],alt:[1,[3,1]],dt:'2026:06:21 22:00:00',gdate:'2026:06:21',gtime:[[10,1],[20,1],[30,1]]},exp:{lat:-(33+51/60),lon:151+12/60,alt:-3,t:Date.UTC(2026,5,21,10,20,30)}},
  {nm:'décalage −05:30 (Terre-Neuve −03:30 : cas négatif)',le:true,o:{lat:['N',[[47,1],[34,1],[0,1]]],lon:['W',[[52,1],[42,1],[0,1]]],dt:'2026:01:10 08:00:00',off:'-03:30'},exp:{lat:47+34/60,lon:-(52+42/60),t:Date.UTC(2026,0,10,11,30,0)}},
  {nm:'minutes ≥ 60 : position refusée',le:true,o:{lat:['N',[[48,1],[75,1],[0,1]]],lon:['W',[[4,1],[0,1],[0,1]]],dt:'2026:06:21 14:30:15',off:'+00:00'},exp:{nolat:true,t:Date.UTC(2026,5,21,14,30,15)}},
  {nm:'référence d\'hémisphère invalide : position refusée',le:true,o:{lat:['X',[[48,1],[0,1],[0,1]]],lon:['W',[[4,1],[0,1],[0,1]]]},exp:{nolat:true}},
  {nm:'position 0°,0° (« île nulle », valeur par défaut de certains téléphones) : refusée',le:false,o:{lat:['N',[[0,1],[0,1],[0,1]]],lon:['E',[[0,1],[0,1],[0,1]]]},exp:{nolat:true}},
  {nm:'degrés décimaux dans le premier rationnel (48,5° / 0 / 0)',le:true,o:{lat:['N',[[485,10],[0,1],[0,1]]],lon:['E',[[75,10],[0,1],[0,1]]]},exp:{lat:48.5,lon:7.5}}];
 for(const c of cases){const jb=jpeg(c.le,mkSpec(c.le,c.o)).toString('base64');
  const R=await p.evaluate(b64=>{const u=Uint8Array.from(atob(b64),ch=>ch.charCodeAt(0));return phExif(u.buffer)},jb);
  const e=c.exp,okLat=e.nolat?R.lat==null:(R.lat!=null&&Math.abs(R.lat-e.lat)<1e-9&&Math.abs(R.lon-e.lon)<1e-9),okAlt=e.alt==null||(R.alt!=null&&Math.abs(R.alt-e.alt)<1e-9),okT=e.t==null||R.t===e.t;
  T('photos','EXIF : '+c.nm,okLat&&okAlt&&okT,JSON.stringify(R))}
 /* sans décalage ni heure GPS : heure locale lue dans le fuseau de l'appareil qui ouvre la photo */
 const jb=jpeg(true,mkSpec(true,{lat:['N',[[48,1],[0,1],[0,1]]],lon:['E',[[1,1],[0,1],[0,1]]],dt:'2026:06:21 14:30:15'})).toString('base64');
 const R=await p.evaluate(b64=>{const u=Uint8Array.from(atob(b64),ch=>ch.charCodeAt(0));const r=phExif(u.buffer);return{t:r.t,exp:new Date(2026,5,21,14,30,15).getTime()}},jb);
 T('photos','EXIF sans décalage ni heure GPS : heure locale interprétée dans le fuseau de l\'appareil',R.t===R.exp,JSON.stringify(R));
 D_('photos','EXIF sans décalage ni heure GPS : une photo prise dans un autre fuseau que celui de l\'appareil qui l\'importe est placée avec l\'écart horaire sur la trace (classe B : information absente du fichier)','')}
/* ---------- photos : interpolation sur la trace ---------- */
{const R=await p.evaluate(()=>{const mk=(id,pts)=>({id,points:pts});const t0=1700000000000;
  const A=mk('A',[{t:t0,lat:48,lon:-5},{t:t0+600000,lat:48.1,lon:-4.8},{t:t0+4200000,lat:48.3,lon:-4.5}]),
        W=mk('W',[{t:t0,lat:10,lon:179.9},{t:t0+600000,lat:10.1,lon:-179.9}]);
  return[phInterp([A],t0+300000),phInterp([A],t0),phInterp([A],t0+600000),phInterp([A],t0+2400000),phInterp([A],t0-1),phInterp([A],t0+4200001),phInterp([W],t0+300000),phInterp([W],t0+150000)]});
 const c=(r,la,lo)=>r&&Math.abs(r.lat-la)<1e-9&&Math.abs(((r.lon-lo+540)%360)-180)<1e-9;
 T('photos','interpolation sur la trace : milieu d\'un segment, extrémités exactes',c(R[0],48.05,-4.9)&&c(R[1],48,-5)&&c(R[2],48.1,-4.8),JSON.stringify(R.slice(0,3)));
 T('photos','trou de plus de 30 min entre deux points : pas de position inventée ; hors de la trace : aucune',R[3]===null&&R[4]===null&&R[5]===null,JSON.stringify(R.slice(3,6)));
 T('photos','trace à cheval sur l\'antiméridien : milieu à 180° (et non à 0°)',c(R[6],10.05,180)&&c(R[7],10.025,179.95),JSON.stringify(R.slice(6)))}
/* ---------- VHF : position lue ---------- */
{const vals=[];for(let i=0;i<3000;i++){vals.push([(rnd()*180-90),(rnd()*360-180)])}
 vals.push([48.5,-4.5],[47.999999,-3.999999],[0,0],[-0.00001,0.00001],[89.99999,179.99999],[-33.5,151.25],[48.0083333,-4.0083333],[48.00833,-4.00833]);
 const R=await p.evaluate(v=>v.map(x=>VHF.posTxt(x[0],x[1])),vals);
 const re=/^(\d\d)° (\d\d\.\d\d)′ ([NS])   (\d\d\d)° (\d\d\.\d\d)′ ([EW])$/;let bad=0,fmt=0,info='';
 vals.forEach((v,i)=>{const m=re.exec(R[i]);if(!m){fmt++;if(info.length<200)info+=' fmt:'+R[i];return}
  const one=(x,d,mm,h,pos,neg)=>{const a=Math.abs(x),c=Math.round(a*6000),dd=Math.floor(c/6000),mc=c-dd*6000;const tie=Math.abs(a*6000-Math.floor(a*6000)-0.5)<1e-6;
   const got=+d*6000+Math.round(parseFloat(mm)*100),want=dd*6000+mc;if(!(got===want||(tie&&Math.abs(got-want)===1))||h!==(x>=0?pos:neg)||+mm>=60)return false;return true};
  if(!one(v[0],m[1],m[2],m[3],'N','S')||!one(v[1],m[4],m[5],m[6],'E','W')){bad++;if(info.length<300)info+=` [${v.map(z=>z.toFixed(6)).join(',')} → ${R[i]}]`}});
 T('vhf','position lue (degrés, minutes à 0,01′, hémisphère) : '+vals.length+' positions dont arrondis limites (47,999999°, 89,99999°) : égal à l\'entier de centièmes de minute',bad===0&&fmt===0,'écarts '+bad+' formats '+fmt+info);
 const S=await p.evaluate(()=>[VHF.spell('J W X 4'),VHF.digits('4.5',null),VHF.spell('ABC123')]);
 D_('vhf','épellation : « '+S[0]+' » ; chiffres « '+S[2]+' »','alphabet : Alfa, Juliett (orthographes OACI / UIT) ; Whiskey / X-ray : voir rapport (sources)')}
};
