/* NOROHE home scene: the night sea, a small hand-written WebGL shader (no library).
   It uses the very camera of the boat drawn above it, so both share one horizon and one waterline.
   Without a usable GPU the same waves are sketched on a 2D canvas instead. */
(function () {
  'use strict';
  var PI = Math.PI, TAU = 2 * PI, D = 44;
  /* wavelength (m), amplitude (m), direction offset from the wind (rad), phase */
  var SPEC = [[23, .125, 0, 0], [14.7, .085, .36, 1.7], [9.3, .062, -.29, 4.1], [6.1, .042, .62, 2.6], [3.9, .03, -.55, 5.3], [2.6, .021, .15, .9], [1.73, .014, -.82, 3.3], [1.13, .009, .93, 1.1], [.74, .0058, -.2, 4.8], [.47, .0036, .5, 2.2]];
  var WIND = Math.atan2(-.66, -.75), BOAT = 1.6;   /* waves run aft and to port; the boat's own way adds an aft drift */
  var LONG = 4;                                    /* the first waves also move the boat */
  function waves(t) {
    return SPEC.map(function (s) {
      var k = TAU / s[0], a = WIND + s[2], kx = Math.cos(a) * k, kz = Math.sin(a) * k;
      return [kx, kz, s[1], s[3] - t * (Math.sqrt(9.81 * k) * .72 - kx * BOAT)];
    });
  }
  function height(w, x, z, n) {
    var h = 0;
    for (var i = 0; i < n; i++) { var u = .5 + .5 * Math.sin(w[i][0] * x + w[i][1] * z + w[i][3]); h += w[i][2] * (2 * u * Math.sqrt(u) - .85); }
    return h;
  }

  var VS = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
  var FS = [
    '#ifdef GL_FRAGMENT_PRECISION_HIGH', 'precision highp float;', '#else', 'precision mediump float;', '#endif',
    'uniform vec4 W[10];uniform vec2 res,cen,moon,yaw,pit;uniform float K,scale,time,lit,wide;',
    'float hash(vec2 p){p=fract(p*vec2(.1031,.1137));p+=dot(p,p.yx+19.19);return fract((p.x+p.y)*p.x);}',
    /* value noise and its gradient */
    'vec3 noise(vec2 p){vec2 i=floor(p),f=fract(p),u=f*f*(3.-2.*f),du=6.*f*(1.-f);',
    ' float a=hash(i),b=hash(i+vec2(1.,0.)),c=hash(i+vec2(0.,1.)),d=hash(i+vec2(1.,1.));',
    ' return vec3(a+(b-a)*u.x+(c-a)*u.y+(a-b-c+d)*u.x*u.y,du*(vec2(b-a,c-a)+(a-b-c+d)*u.yx));}',
    'float fbm(vec2 p){return .6*noise(p).x+.3*noise(p*2.13+3.1).x+.1*noise(p*4.7+1.7).x;}',
    'vec3 toW(vec3 v){float y=v.y*pit.x+v.z*pit.y,z=-v.y*pit.y+v.z*pit.x;return vec3(v.x*yaw.x+z*yaw.y,y,-v.x*yaw.y+z*yaw.x);}',
    'float beam(float x){float u=clamp((x+5.1)/10.2,0.,1.);return .93*(u<.4?1.5+.25*sin(u/.4*1.5708):1.75*max(0.,1.-pow((u-.4)/.6,2.3)));}',
    'vec3 skyCol(float e,vec3 hz){vec3 c=mix(hz,vec3(.085,.215,.37),smoothstep(0.,.11,e));return mix(c,vec3(.015,.055,.125),smoothstep(.09,.5,e));}',
    'void main(){',
    ' vec2 px=vec2(gl_FragCoord.x,res.y*scale-gl_FragCoord.y)/scale;',
    ' float horizon=cen.y-44.*(pit.y/pit.x)*K;',
    ' float edge=1.-smoothstep(res.y*(wide>.5?.86:.9),res.y*.995,px.y);',
    ' float warm=exp(-pow((px.x-(moon.x-res.x*.08))/(res.x*.3),2.));',
    ' vec3 hz=mix(vec3(.2,.33,.47),vec3(.6,.49,.43),warm);',
    /* a band of mist rides the horizon: it melts the sea into the sky and the feet of the hills */
    ' float up=horizon-px.y;',
    ' if(up>=0.){float a=.8*exp(-up*up/90.);gl_FragColor=vec4(hz*(.62+.38*lit)*a,a);return;}',
    ' edge*=mix(.8,1.,smoothstep(0.,7.,-up));',
    ' if(edge<=0.){gl_FragColor=vec4(0.);return;}',
    ' vec3 ro=toW(vec3(0.,0.,44.)),rd=normalize(toW(vec3((px.x-cen.x)/K,(cen.y-px.y)/K,-44.)));',
    ' float down=max(-rd.y,.0015),t=ro.y/down;',
    /* walk the ray onto the long waves */
    ' for(int j=0;j<3;j++){vec2 q=ro.xz+rd.xz*t;float h=0.;for(int i=0;i<5;i++){vec4 w=W[i];float u=.5+.5*sin(dot(w.xy,q)+w.w);h+=w.z*(2.*u*sqrt(u)-.85);}t=mix(t,(ro.y-h)/down,.8);}',
    ' vec2 p=ro.xz+rd.xz*t;',
    ' float fp=t/(44.*K)/sqrt(max(down,.02));',   /* metres of sea under one pixel */
    ' vec2 drift=p+vec2(time*1.6,0.);',
    ' vec2 warp=vec2(noise(drift*.13).x,noise(drift*.13+7.3).x)*2.4-1.2;',
    ' float gust=.45+1.25*noise(drift*.055+vec2(time*.05,0.)).x;',
    ' float h=0.,lost=0.;vec2 g=vec2(0.);',
    ' for(int i=0;i<10;i++){vec4 w=W[i];float k=length(w.xy),keep=clamp(6.2832/k/(fp*5.)-.4,0.,1.),a=w.z*(i<4?1.:gust);',
    '  float th=dot(w.xy,i<4?p:p+warp*(i<6?1.:.45))+w.w,u=.5+.5*sin(th),r=sqrt(u);',
    '  h+=a*(2.*u*r-.85)*keep;g+=w.xy*(a*1.5*r*cos(th))*keep;lost+=a*k*(1.-keep);}',
    /* capillary ripples */
    ' float near=clamp(1.-fp*9.,0.,1.),mid=clamp(1.-fp*2.6,0.,1.);',
    ' vec3 n1=noise(drift*1.35+vec2(time*.35,time*.5)),n2=noise(drift.yx*3.4-vec2(time*.9,time*.3));',
    ' g+=(n1.yz*.062*mid+n2.zy*.034*near)*gust;',
    /* what the boat does to the water */
    ' float x=p.x,z=p.y,az=abs(z),b=beam(x),foam=0.,glowW=0.;',
    ' float tex=fbm(vec2(x*2.3+time*5.2,z*3.1));',
    ' float s=4.9-x;if(s>0.&&s<14.){float arm=.12+s*.42,d=(az-arm)/(.2+s*.085),e=exp(-d*d)*exp(-s/5.5)*smoothstep(0.,.9,s)*(1.-smoothstep(8.,14.,s));',
    '  g.y+=sign(z)*(-d)*e*.75;h+=e*.1;foam+=e*smoothstep(.24,.62,tex)*1.5;}',
    /* the water heaped up and breaking at the stem */
    ' vec2 st=vec2((x-4.2)/1.5,(az-b-.6)/1.);foam+=exp(-dot(st,st))*smoothstep(.22,.6,tex)*1.3;',
    ' if(x>-5.8&&x<5.4){float d=az-b;foam+=smoothstep(-5.8,-4.6,x)*(1.-smoothstep(4.7,5.4,x))*smoothstep(.62,0.,d)*step(-.25,d)*smoothstep(.26,.66,fbm(vec2(x*3.3+time*7.,z*4.)))*1.15;}',
    ' float aft=-5.-x;if(aft>-.6&&aft<30.){float wd=1.15+aft*.13,core=smoothstep(wd,wd*.25,az+(noise(vec2(x*.7+time*2.,z)).x-.5)*.9)*exp(-max(aft,0.)/13.)*smoothstep(-.6,2.,aft)*(1.-smoothstep(20.,30.,aft));',
    '  float tx=fbm(vec2(x*1.4+time*3.4,z*2.6));foam+=core*(smoothstep(.3,.68,tx)*1.15+.2*exp(-aft/5.));glowW+=core*smoothstep(.5,.8,tx);g*=1.-.55*core;',
    '  g+=(noise(vec2(x*2.1+time*4.,z*2.4)).yz)*.12*core;',
    '  float arm=1.35+aft*.36,d=(az-arm)/(.22+aft*.035),e=exp(-d*d)*exp(-max(aft,0.)/16.)*smoothstep(-.6,2.,aft)*(1.-smoothstep(20.,30.,aft));g.y+=sign(z)*(-d)*e*.55;h+=e*.08;foam+=e*smoothstep(.38,.7,tex)*.85;}',
    ' vec2 rdr=vec2(x+4.55,z);float rr=length(rdr);if(rr<1.3){g+=vec2(-rdr.y,rdr.x)*sin(rr*9.-time*7.)*.1*(1.-rr/1.3);}',
    /* light */
    ' vec3 N=normalize(vec3(-g.x,1.,-g.y)),V=-rd;',
    ' float cv=max(dot(N,V),.04);vec3 R=reflect(rd,N);R.y=abs(R.y);',
    ' float F=.025+.975*pow(1.-cv,4.);',
    ' vec3 body=vec3(.006,.034,.064)+vec3(0.,.085,.095)*clamp(h*2.6+.35,0.,1.)*(.35+.65*cv);',
    ' vec3 col=mix(body,skyCol(R.y*1.7,hz),clamp(F*1.25+.05,0.,1.));',
    ' vec3 Lm=normalize(toW(vec3((moon.x-cen.x)/K,(cen.y-moon.y)/K,-44.)));',
    ' col+=vec3(.012,.035,.062)*max(dot(N,Lm),0.);',
    /* reflections of the boat: hull, then sails, broken by the slopes */
    ' if(R.z<-.02){',
    '  float th=(1.65-p.y)/R.z;if(th>0.){vec3 q=vec3(p.x,h,p.y)+R*th;',
    '   float in_=smoothstep(.5,-.3,abs(q.x)-5.)*smoothstep(-.15,.1,q.y)*smoothstep(1.55,1.1,q.y);',
    '   vec3 hc=q.y>.95?vec3(.52,.62,.74):(q.y>.2&&q.y<.36?vec3(.55,.28,.09):vec3(.15,.23,.33));col=mix(col,hc,in_*.62);}',
    '  float ts=(-.3-p.y)/R.z;if(ts>0.){vec3 q=vec3(p.x,h,p.y)+R*ts;float v=(q.y-2.9)/12.;',
    '   float mn=smoothstep(-.5,.3,q.x-(1.35-4.1*(1.-v)-.4))*smoothstep(.3,-.2,q.x-1.3)*smoothstep(-.1,.1,v)*smoothstep(1.1,.85,v);',
    '   float jb=smoothstep(-.2,.3,q.x-1.45)*smoothstep(.4,-.3,q.x-(5.-(q.y-1.5)*.3))*smoothstep(1.,2.4,q.y)*smoothstep(14.5,11.,q.y);',
    '   col=mix(col,vec3(.4,.5,.64),max(mn,jb)*.5);col+=vec3(.25,.3,.36)*exp(-pow((q.x-1.35)*5.,2.))*smoothstep(.8,2.,q.y)*smoothstep(15.5,12.,q.y);}',
    ' }',
    /* lamps: green sidelight, stern light, lit ports */
    ' vec3 P0=vec3(p.x,h,p.y),v;float al;',
    ' v=vec3(4.15,1.75,.6)-P0;al=dot(v,R);if(al>0.){float d=length(cross(v,R));col+=vec3(.1,1.,.55)*exp(-d*d*3.5)*.5;}',
    ' v=vec3(-5.1,1.75,-.5)-P0;al=dot(v,R);if(al>0.){float d=length(cross(v,R));col+=vec3(.85,.92,1.)*exp(-d*d*3.5)*.8;}',
    ' v=vec3(.2,1.45,1.15)-P0;al=dot(v,R);if(al>0.){float d=length(cross(v,R));col+=vec3(1.,.62,.24)*exp(-d*d*1.1)*.6;}',
    ' v=vec3(-.8,.8,1.75)-P0;al=dot(v,R);if(al>0.){float d=length(cross(v,R));col+=vec3(1.,.62,.24)*exp(-d*d*2.2)*.4;}',
    /* the moon path: glints on the crests that face it */
    ' float m=max(dot(R,Lm),0.),far=clamp(fp*1.6+lost*2.,0.,1.);',
    ' float sp=pow(m,mix(700.,110.,far));float tw=smoothstep(.42,.86,noise(drift*5.5+vec2(time*2.3,-time*1.7)).x);',
    ' col+=vec3(.86,.93,1.)*(sp*mix(tw*5.,1.1,far)+pow(m,45.)*.13+pow(m,7.)*.025);',
    /* underwater window in front of the hull: deeper, clearer water with faint caustics */
    ' float uw=exp(-pow(x/6.2,4.))*exp(-pow((z-2.4)/2.6,2.));',
    ' if(uw>.01){float c=1.-abs(noise(p*1.5+vec2(time*.45,time*.2)).x-noise(p*1.9-vec2(time*.3,-time*.4)).x)*3.;',
    '  col=mix(col,vec3(.008,.07,.12),uw*.42);col+=vec3(.08,.3,.36)*pow(clamp(c,0.,1.),6.)*uw*.3;}',
    /* a few white horses, and the foam of the boat */
    ' float cap=smoothstep(.13,.27,h)*smoothstep(.66,.84,noise(drift*.33-vec2(time*.12,0.)).x)*smoothstep(.45,.75,fbm(drift*2.6+time*.6));',
    /* froth: the foam is grain, not paint */
    ' foam*=.35+1.35*smoothstep(.2,.8,noise(vec2(x*6.+time*9.,z*8.)+warp*3.).x)*(.6+.8*noise(vec2(x*15.+time*22.,z*19.)).x);',
    ' foam=clamp(foam+cap*.9*step(7.,az+max(0.,abs(x)-6.)),0.,1.);',
    ' col=mix(col,vec3(.66,.78,.88)*(.55+.45*tex),foam*.85);',
    ' col+=vec3(.05,.5,.6)*glowW*.35;',
    /* haze: the sea melts into the sky */
    /* wind slicks draw faint streaks far out, then the haze takes over */
    ' float streak=noise(vec2(p.x*.022+time*.05,p.y*.075)).x+.5*noise(vec2(p.x*.06,p.y*.19+time*.08)).x-.75;',
    ' col*=1.+streak*.55*smoothstep(45.,110.,t)*clamp(1.-fp*.35,0.,1.);',
    ' col=mix(col,hz*.84,pow(smoothstep(30.,520.,t),.75)*.9);',
    ' col=mix(col,hz,smoothstep(300.,1800.,t));',
    ' col*=.62+.38*lit;',
    ' col+=(hash(px+fract(time))-.5)/170.;',
    ' gl_FragColor=vec4(col*edge,edge);}'
  ].join('\n');

  function make(cv) {
    var opt = { alpha: true, antialias: false, depth: false, stencil: false, premultipliedAlpha: true, preserveDrawingBuffer: false, powerPreference: 'low-power', failIfMajorPerformanceCaveat: !window.__forceGL };
    var gl = null, prog, loc = {};
    /* a GL that the processor emulates is far slower than the 2D sketch: look before choosing */
    function emulated() {
      try {
        var c = document.createElement('canvas').getContext('webgl'); if (!c) return true;
        var d = c.getExtension('WEBGL_debug_renderer_info'), n = String(c.getParameter(d ? d.UNMASKED_RENDERER_WEBGL : c.RENDERER)), x = c.getExtension('WEBGL_lose_context');
        if (x) x.loseContext();
        return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(n);
      } catch (e) { return true; }
    }
    if (window.__forceGL || !emulated()) try { gl = cv.getContext('webgl', opt); } catch (e) { gl = null; }
    function sh(type, src) { var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null; }
    function build() {
      var v = sh(gl.VERTEX_SHADER, VS), f = sh(gl.FRAGMENT_SHADER, FS); if (!v || !f) return false;
      prog = gl.createProgram(); gl.attachShader(prog, v); gl.attachShader(prog, f); gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return false;
      gl.useProgram(prog);
      var b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      var a = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
      ['W', 'res', 'cen', 'moon', 'yaw', 'pit', 'K', 'scale', 'time', 'lit', 'wide'].forEach(function (n) { loc[n] = gl.getUniformLocation(prog, n === 'W' ? 'W[0]' : n); });
      return true;
    }
    if (gl && !build()) gl = null;
    var lost = false, W = new Float32Array(40);
    if (gl) {
      cv.addEventListener('webglcontextlost', function (e) { e.preventDefault(); lost = true; });
      cv.addEventListener('webglcontextrestored', function () { lost = !build(); });
    }
    var g2 = gl ? null : cv.getContext('2d');
    function r(i) { var a = Math.sin(i * 127.1) * 43758.5; return a - Math.floor(a); }

    /* o: css size, projection, camera, light; w: the waves of this instant */
    function draw(o, w) {
      var s = o.scale, cw = Math.max(1, Math.round(o.W * s)), ch = Math.max(1, Math.round(o.H * s));
      if (cv.width !== cw || cv.height !== ch) { cv.width = cw; cv.height = ch; }
      if (gl) {
        if (lost) return;
        gl.viewport(0, 0, cw, ch);
        for (var i = 0; i < 10; i++) W.set(w[i], i * 4);
        gl.uniform4fv(loc.W, W); gl.uniform2f(loc.res, cw / s, ch / s); gl.uniform2f(loc.cen, o.CX, o.CY); gl.uniform2f(loc.moon, o.MX, o.MY);
        gl.uniform2f(loc.yaw, o.cyaw, o.syaw); gl.uniform2f(loc.pit, o.cp, o.sp); gl.uniform1f(loc.K, o.K); gl.uniform1f(loc.scale, s);
        gl.uniform1f(loc.time, o.t % 600); gl.uniform1f(loc.lit, o.lit); gl.uniform1f(loc.wide, o.wide ? 1 : 0);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        return;
      }
      /* fallback: a soft gradient and short glints where the same waves lift the surface */
      var hz = o.CY - D * o.sp / o.cp * o.K;
      g2.setTransform(s, 0, 0, s, 0, 0); g2.clearRect(0, 0, o.W, o.H);
      var bg = g2.createLinearGradient(0, hz, 0, o.H);
      bg.addColorStop(0, 'rgba(70,104,136,0)'); bg.addColorStop(.012, 'rgba(64,100,134,1)'); bg.addColorStop(.12, 'rgba(22,70,108,1)'); bg.addColorStop(.55, 'rgba(8,38,64,1)'); bg.addColorStop(.86, 'rgba(4,20,36,.9)'); bg.addColorStop(1, 'rgba(3,12,24,0)');
      g2.fillStyle = bg; g2.fillRect(0, hz, o.W, o.H - hz);
      /* glints: half of them gathered in the moon's path; one path per brightness, so it stays cheap */
      var B = [[], [], [], [], []], n = o.W < 700 ? 800 : 1700, j, k;
      for (i = 0; i < n; i++) {
        var f = Math.pow(r(i), 1.5), y = hz + 3 + f * (o.H * .93 - hz) + (r(i + 300) - .5) * 9 * f, path = i % 2 === 0;
        var x = path ? o.MX - (o.MX - o.CX - 5 * o.K) * f * f + (r(i + 900) + r(i + 1700) - 1) * o.K * (2.5 + 8 * f) : (r(i + 900) * 1.1 - .05) * o.W;
        x += Math.sin(o.t * .7 + i) * 5 * f;
        var z = 30 * (1 - f), a = height(w, (x - o.CX) / o.K * (1 + 2 * (1 - f)), -z, 6) * 3.4 + Math.sin(o.t * 1.6 + i * 2.7) * .5 + .3;
        if (a < .12) continue;
        a = Math.min(1, a) * (path ? 1 : .42) * (1 - .35 * f);
        B[Math.min(4, a * 5 | 0)].push(x, y, (2.5 + 15 * f * f) * (.4 + r(i + 7)), .8 + 1.5 * f);
      }
      for (j = 0; j < 5; j++) {
        var q = B[j]; g2.fillStyle = 'rgba(' + (j > 2 ? '226,240,255,' : '140,190,232,') + (.26 + .17 * j) + ')'; g2.beginPath();
        for (k = 0; k < q.length; k += 4) { g2.moveTo(q[k] - q[k + 2], q[k + 1]); g2.lineTo(q[k], q[k + 1] - q[k + 3]); g2.lineTo(q[k] + q[k + 2], q[k + 1]); g2.lineTo(q[k], q[k + 1] + q[k + 3]); }
        g2.fill();
      }
    }
    return { draw: draw, gl: !!gl };
  }

  window.NHsea = { make: make, waves: waves, height: height, LONG: LONG };
})();
