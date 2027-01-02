/* Moving pool water on the day-at-Tree-Rings photos.
   Caustic light and ripple maths: Caustics background, MIT, from kokonutui
   (components/kokonutui/caustics-background.tsx), Copyright (c) 2025 kokonutUI.
   Changed here: the light lies on the pool in each photo (perspective + mask) and the photo itself ripples.
   Each photo carries: data-water = mask, data-pool = horizon line, depth, light (sun or night). */
(function () {
  var stage = document.querySelector('.stage'); if (!stage || !stage.querySelector('[data-water]')) return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;            /* still photos */
  if (navigator.connection && navigator.connection.saveData) return;
  var N = 10, LIGHT = {
    sun:   { tint: [.62, .95, .9],  lum: [.50, .72], gain: [.15, .36], soft: .72 },
    night: { tint: [.42, .74, 1.0], lum: [.28, .62], gain: [.12, .10], soft: 0 } };
  var VS = '#version 300 es\nin vec2 a;out vec2 v;void main(){v=vec2(a.x*.5+.5,.5-a.y*.5);gl_Position=vec4(a,0.,1.);}';
  var FS = '#version 300 es\nprecision highp float;in vec2 v;out vec4 o;uniform vec2 uBox,uOff,uPH,uLum,uGain;uniform vec3 uPool,uTint;uniform float uScale,uT,uSoft;uniform vec4 uR[' + N + '];uniform sampler2D uImg,uMask;\n' +
  'const float TAU=6.28318530718;\n' +
  'vec2 hash(vec2 p){p=vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3)));return fract(sin(p)*43758.5453);}\n' +
  'float caustic(vec2 p,float t){p+=.34*vec2(sin(p.y*1.3+t*.9),cos(p.x*1.1-t*.7));p+=.12*vec2(sin(p.y*3.1-t),cos(p.x*2.7+t*1.2));vec2 n=floor(p),f=fract(p);float f1=8.,f2=8.;\n' +
  'for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec2 g=vec2(float(i),float(j));vec2 q=.5+.42*sin(t+TAU*hash(n+g));vec2 r=g+q-f;float d=dot(r,r);if(d<f1){f2=f1;f1=d;}else if(d<f2)f2=d;}\n' +
  'float e=sqrt(f2)-sqrt(f1);return pow(1.-smoothstep(0.,.16,e),2.)*.85+(1.-smoothstep(0.,.36,e))*.22;}\n' +
  'void main(){vec2 ip=(v*uBox-uOff)/uScale;vec2 uv=ip/uPH;float m=texture(uMask,uv).r;if(m<.01||uv.x<0.||uv.x>1.||uv.y>1.){o=vec4(0.);return;}\n' +
  'float u=1600./uPH.x,z=(uPH.y-uPool.x)/max(ip.y-uPool.x,40.);vec2 g=vec2((ip.x-uPH.x*.5)*z,uPool.y*z)*u;\n' +      /* photo pixel to pool surface */
  'vec2 bend=vec2(0.);float foc=0.;for(int k=0;k<' + N + ';k++){vec4 r=uR[k];float age=uT-r.z;if(r.w<=0.||age<0.||age>5.)continue;vec2 d=g-r.xy;float L=length(d),x=L-age*240.;float env=r.w*exp(-age*.7)*exp(-x*x/5200.)/(1.+L*.0015);bend+=d/max(L,1.)*sin(x*.06)*env;foc+=cos(x*.06)*env;}\n' +
  'float t=uT;vec2 w=vec2(sin(g.y*.021+t*1.3)+.6*sin(g.x*.013-g.y*.034+t*1.9),.5*cos(g.x*.016+g.y*.027-t*1.5));\n' +  /* gentle swell */
  'vec2 sh=(w*5.2+vec2(bend.x,bend.y*.6)*36.)/(z*u);sh*=texture(uMask,(ip+sh)/uPH).r;vec2 s=clamp((ip+sh)/uPH,0.,1.);vec3 c=texture(uImg,s).rgb;\n' +   /* never pulls palm or deck into the water */
  'vec3 b=textureLod(uImg,s,4.).rgb;float lit=smoothstep(uLum.x,uLum.y,dot(b,vec3(.3,.59,.11)));c=mix(c,textureLod(uImg,s,3.).rgb,uSoft*lit*m);\n' +   /* sunlit patch: still light softened, moving light takes over */
  'vec2 p=(g+bend*34.)/uPool.z;p+=.55*vec2(sin(p.y*.47+t*.21),sin(p.x*.39-t*.17));float a=caustic(p,t*.55),a2=caustic(p*1.63+7.3,t*.47+3.);float v2=.5+.3*sin(p.x*.62+t*.33+sin(p.y*.41)*1.4)*cos(p.y*.53-t*.27)+.2*sin(p.x*1.25-p.y*.93+t*.4);float k=a*mix(.25,1.05,smoothstep(.25,.8,v2))+a2*mix(.5,.12,smoothstep(.2,.75,v2));k=mix(k,k*(.35+.65*smoothstep(.0,.5,a2+a*.5)),.6);k=clamp(k*(1.+foc*1.1)+max(foc,0.)*.3,0.,1.3);\n' +
  'c+=uTint*k*(uGain.x+uGain.y*lit);o=vec4(min(c,1.)*m,m);}';

  function pool(ph) {
    var img = ph.querySelector('img'), mask = new Image(), P = ph.dataset.pool.split(' '), L = LIGHT[P[3]], api = { ph: ph, run: function () {}, drop: function () {} };
    mask.src = ph.dataset.water;
    api.ready = Promise.all([img.decode(), mask.decode()]).then(function () { return new Promise(function (r) { window.requestIdleCallback ? requestIdleCallback(r, { timeout: 600 }) : setTimeout(r, 1); }); }).then(function () {
      var iw = img.naturalWidth, ih = img.naturalHeight, eye = +P[0], deep = +P[1];
      var cv = document.createElement('canvas'); cv.className = 'water'; cv.setAttribute('aria-hidden', 'true');
      var gl = cv.getContext('webgl2', { alpha: true, antialias: false, depth: false, premultipliedAlpha: true, powerPreference: 'low-power', failIfMajorPerformanceCaveat: true, preserveDrawingBuffer: !!window.__waterTime });
      if (!gl) return;
      function sh(type, src) { var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.warn(gl.getShaderInfoLog(s)); return null; } return s; }
      var vs = sh(gl.VERTEX_SHADER, VS), fs = sh(gl.FRAGMENT_SHADER, FS), p = gl.createProgram(); if (!vs || !fs) return;
      gl.attachShader(p, vs); gl.attachShader(p, fs); gl.bindAttribLocation(p, 0, 'a'); gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return;
      gl.useProgram(p); var U = {}; ['uBox', 'uOff', 'uPH', 'uLum', 'uGain', 'uPool', 'uTint', 'uScale', 'uT', 'uSoft', 'uR', 'uImg', 'uMask'].forEach(function (n) { U[n] = gl.getUniformLocation(p, n); });
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      function tex(unit, src, mips) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); [[gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]].forEach(function (a) { gl.texParameteri(gl.TEXTURE_2D, a[0], a[1]); }); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); if (mips) gl.generateMipmap(gl.TEXTURE_2D); }
      tex(0, img, true); tex(1, mask);
      gl.uniform1i(U.uImg, 0); gl.uniform1i(U.uMask, 1); gl.uniform2f(U.uPH, iw, ih); gl.uniform3f(U.uPool, eye, deep, +P[2]);
      gl.uniform3fv(U.uTint, L.tint); gl.uniform2fv(U.uLum, L.lum); gl.uniform2fv(U.uGain, L.gain); gl.uniform1f(U.uSoft, L.soft);

      var R = new Float32Array(N * 4), next = 0, raf = 0, on = false, dead = false, t0 = performance.now(), scale = 1, ox = 0, oy = 0, last = 0, slow = 0, seen = 0;
      function clock() { return window.__waterTime ? window.__waterTime() : (performance.now() - t0) / 1000; }
      function size() {
        var w = img.clientWidth, h = img.clientHeight, pos = getComputedStyle(img).objectPosition.split(' ').map(parseFloat); if (dead || w < 2 || h < 2) return;
        scale = Math.max(w / iw, h / ih); ox = (w - iw * scale) * pos[0] / 100; oy = (h - ih * scale) * pos[1] / 100;   /* same crop as object-fit: cover */
        var d = Math.min(devicePixelRatio || 1, 1.5); cv.width = Math.round(w * d); cv.height = Math.round(h * d);
        gl.viewport(0, 0, cv.width, cv.height); gl.uniform2f(U.uBox, w, h); gl.uniform2f(U.uOff, ox, oy); gl.uniform1f(U.uScale, scale); draw();
      }
      function draw() { gl.uniform1f(U.uT, clock()); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
      function stop() { dead = true; on = false; cv.classList.remove('on'); setTimeout(function () { cv.remove(); var x = gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); }, 1300); }
      function loop(now) {
        raf = 0; if (!on) { last = 0; return; } draw();
        if (last) { seen++; if (now - last > 45) slow++; if (seen === 90) { if (slow > 45) return stop(); seen = slow = 0; } }   /* phone struggling: go back to the still photo */
        last = now; raf = requestAnimationFrame(loop);
      }
      api.run = function (yes) { if (dead) return; on = yes; if (on && !raf && !window.__waterTime) raf = requestAnimationFrame(loop); };
      api.drop = function (x, y, s) { var iy = (y - oy) / scale, ix = (x - ox) / scale, u = 1600 / iw; if (dead || iy < eye + 60) return; var z = (ih - eye) / (iy - eye); R.set([(ix - iw / 2) * z * u, deep * z * u, clock(), s], next * 4); next = (next + 1) % N; gl.uniform4fv(U.uR, R); };
      api.at = function (fx, fy, s) { api.drop(ox + fx * iw * scale, oy + fy * ih * scale, s); };
      api.draw = draw; api.live = true;
      img.after(cv); gl.uniform4fv(U.uR, R); size(); new ResizeObserver(size).observe(img);
      cv.addEventListener('webglcontextlost', function () { dead = true; on = false; cv.remove(); });
      requestAnimationFrame(function () { cv.classList.add('on'); });
    }).catch(function () {});                                                     /* anything wrong: the still photo stays */
    return api;
  }

  var near = false, pools = [], timer = 0, hand = { x: 0, y: 0, t: 0, w: 0 };
  function current() { return pools.find(function (p) { return p.ph.classList.contains('on'); }); }
  function sync() {
    clearTimeout(timer); var go = near && document.visibilityState === 'visible', now = current();
    if (go && now) { now.run(true); if (now.live && !now.greeted) { now.greeted = true; setTimeout(function () { var f = now.ph.dataset.drop.split(' '); now.at(+f[0], +f[1], .9); }, 900); } }   /* one drop, so people see it can be touched */
    timer = setTimeout(function () { pools.forEach(function (p) { if (!go || p !== current()) p.run(false); }); }, go ? 1200 : 0);      /* keep moving while it fades out */
  }
  new IntersectionObserver(function (e) { near = e[e.length - 1].isIntersecting; sync(); }).observe(stage);
  new IntersectionObserver(function (e, io) {
    if (!e[0].isIntersecting) return; io.disconnect();                            /* nothing loads until someone scrolls towards the section */
    pools = [].map.call(stage.querySelectorAll('[data-water]'), pool);
    pools.forEach(function (p) { p.ready.then(sync); new MutationObserver(sync).observe(p.ph, { attributes: true, attributeFilter: ['class'] }); });
    window.pools = pools;
  }, { rootMargin: '35% 0px' }).observe(stage);
  document.addEventListener('visibilitychange', sync);
  function at(e) { var r = stage.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
  stage.addEventListener('pointermove', function (e) { var c = current(), q = at(e), n = e.timeStamp, v = Math.hypot(q[0] - hand.x, q[1] - hand.y) / Math.max(1, n - hand.t); if (c && hand.t && v > .2 && n - hand.w > 90) { c.drop(q[0], q[1], Math.min(.4, v * .25)); hand.w = n; } hand.x = q[0]; hand.y = q[1]; hand.t = n; });
  stage.addEventListener('pointerdown', function (e) { var c = current(), q = at(e); if (c) c.drop(q[0], q[1], 1); });
})();
