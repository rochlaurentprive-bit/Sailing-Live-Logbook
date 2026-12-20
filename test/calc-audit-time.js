'use strict';
/* Audit de l'heure : lever / coucher du soleil (définition officielle : centre du soleil à −0,833°), jour de 23 h / 25 h, minuit, horloge du téléphone. */
module.exports=async({p,T,D_,dA})=>{
const rad=Math.PI/180;
/* oracle : algorithme NOAA (Global Monitoring Laboratory, « General Solar Position Calculations »), itéré une fois pour l'heure exacte */
function noaa(jd,lat,lon){   // jd : jour julien (UTC) de l'instant ; retourne {eqt (min), decl (rad)}
  const T0=(jd-2451545)/36525,L0=(280.46646+T0*(36000.76983+T0*0.0003032))%360,M=357.52911+T0*(35999.05029-0.0001537*T0),e=0.016708634-T0*(0.000042037+0.0000001267*T0);
  const C=Math.sin(M*rad)*(1.914602-T0*(0.004817+0.000014*T0))+Math.sin(2*M*rad)*(0.019993-0.000101*T0)+Math.sin(3*M*rad)*0.000289;
  const tl=L0+C,om=125.04-1934.136*T0,lam=tl-0.00569-0.00478*Math.sin(om*rad);
  const eps0=23+(26+((21.448-T0*(46.815+T0*(0.00059-T0*0.001813))))/60)/60,eps=eps0+0.00256*Math.cos(om*rad);
  const decl=Math.asin(Math.sin(eps*rad)*Math.sin(lam*rad)),y=Math.tan(eps*rad/2)**2;
  const eqt=4*(y*Math.sin(2*L0*rad)-2*e*Math.sin(M*rad)+4*e*y*Math.sin(M*rad)*Math.cos(2*L0*rad)-0.5*y*y*Math.sin(4*L0*rad)-1.25*e*e*Math.sin(2*M*rad))/rad;
  return{eqt,decl}}
function events(y,m,d,lat,lon){   // lever / coucher UTC (ms) du jour UTC y-m-d ; null si absent
  const jd0=Date.UTC(y,m-1,d)/864e5+2440587.5,out={};
  for(const kind of['rise','set']){let t=720;for(let it=0;it<3;it++){const{eqt,decl}=noaa(jd0+t/1440,lat,lon);
     const c=(Math.cos(90.833*rad)/(Math.cos(lat*rad)*Math.cos(decl)))-Math.tan(lat*rad)*Math.tan(decl);if(c>1||c<-1){t=null;break}
     const ha=Math.acos(c)/rad;t=720-4*(lon+(kind==='rise'?ha:-ha))-eqt}
   out[kind]=t==null?null:Date.UTC(y,m-1,d)+t*60000}
  return out}
const cases=[[2026,6,21,48.39,-4.49,'Brest, solstice d\'été'],[2026,12,21,48.39,-4.49,'Brest, solstice d\'hiver'],[2026,3,20,48.39,-4.49,'Brest, équinoxe'],[2026,9,23,36.0,-5.6,'détroit de Gibraltar'],[2026,6,21,60.17,24.94,'Helsinki, solstice'],[2026,1,15,-33.9,18.4,'Le Cap'],[2026,7,1,1.3,103.8,'Singapour'],[2026,6,21,69.65,18.96,'Tromsø, soleil de minuit'],[2026,12,21,69.65,18.96,'Tromsø, nuit polaire']];
const R=await p.evaluate(async cs=>{const out=[];const MEAS=BOARDS.MEAS;cfg.src='frozen';if(!window.__pn0){window.__pn0=performance.now.bind(performance);window.__pnOff=0;performance.now=()=>window.__pn0()+window.__pnOff}
  for(const c of cs){const[y,m,d,lat,lon]=c;Object.keys(T).forEach(x=>delete T[x]);const t0=Date.UTC(y,m-1,d,0,0,0);   // minuit UTC : le prochain lever / coucher de ce jour (ou du suivant)
    CLK.k=1;CLK.base=Date.now();CLK.v=t0+1000;D.lat=lat;D.lon=lon;T.lat=T.lon=NOW();
    window.__pnOff+=40000;
    out.push({rise:MEAS.sunrise.get(),set:MEAS.sunset.get(),left:MEAS.sunLeft.get()})}
  CLK.k=1;CLK.base=Date.now();CLK.v=Date.now();window.__pnOff+=40000;return out},cases);
let mxR=0,mxS=0;
cases.forEach((c,i)=>{const[y,m,d,lat,lon,nm]=c,r=R[i],o=events(y,m,d,lat,lon),o2=events(y,m,d+1,lat,lon),t0=Date.UTC(y,m-1,d,0,0,1);
  // l'app donne le PROCHAIN événement après minuit UTC (jour y-m-d ou suivant si déjà passé)
  const nx=ev=>{const a=o[ev],b=o2[ev];return a!=null&&a>=t0?a:b};
  const eR=nx('rise'),eS=nx('set');
  if(eR==null&&eS==null){T('soleil','lever / coucher : '+nm+' (jour ou nuit sans événement) : aucune heure inventée',r.rise==null&&r.set==null,JSON.stringify(r));return}
  const dR=eR==null?null:(r.rise-eR)/60000,dS=eS==null?null:(r.set-eS)/60000;
  const ok=(eR==null?r.rise==null:r.rise!=null&&Math.abs(dR)<=1.5)&&(eS==null?r.set==null:r.set!=null&&Math.abs(dS)<=1.5);
  T('soleil','lever / coucher du soleil : '+nm+' (centre à −0,833°, tolérance 1,5 min)',ok,'lever écart '+(dR==null?'—':dR.toFixed(1))+' min ; coucher écart '+(dS==null?'—':dS.toFixed(1))+' min',Math.max(Math.abs(dR||0),Math.abs(dS||0)))});
};
