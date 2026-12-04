/* 통인엔딩컨시어지 유품정리 안내 페이지 — 동작 스크립트 */
(function () {
  'use strict';
  var root = document.documentElement;
  root.classList.add('js');

  /* 1. 사진 자리: 파일이 없으면 빈 틀을 보여 주고, 있으면 사진을 보여 줌 */
  document.querySelectorAll('[data-ph]').forEach(function (box) {
    var img = box.querySelector('img');
    if (!img) return;
    var isHero = box.hasAttribute('data-hero');
    function fail() { box.classList.add('is-empty'); }
    function ok() {
      box.classList.remove('is-empty');
      if (isHero) {
        var hero = document.querySelector('.hero');
        if (hero) hero.classList.add('hero--media');
      }
    }
    if (img.complete) {
      if (img.naturalWidth > 0) ok(); else fail();
    } else {
      img.addEventListener('load', ok);
      img.addEventListener('error', fail);
    }
  });

  /* 2. 첫 화면 등장 (제목 → 설명 → 버튼 차례로) */
  function ready() { document.body.classList.add('is-ready'); }
  if (document.readyState === 'complete') requestAnimationFrame(ready);
  else window.addEventListener('load', function () { requestAnimationFrame(ready); });
  setTimeout(ready, 1200); /* 글꼴이 늦게 와도 화면이 비지 않게 */

  /* 3. 상단 메뉴: 스크롤하면 흐린 유리 배경 */
  var header = document.getElementById('site-header');
  function onScroll() { header.classList.toggle('is-scrolled', window.scrollY > 12); }
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });

  /* 3-1. 좁은 화면 메뉴 버튼 (☰): 누르면 메뉴가 펼쳐지고, 메뉴를 고르면 닫힘 */
  var toggle = header.querySelector('.nav-toggle');
  if (toggle) {
    var setOpen = function (open) {
      header.classList.toggle('is-open', open);
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      toggle.setAttribute('aria-label', open ? '메뉴 닫기' : '메뉴 열기');
    };
    toggle.addEventListener('click', function () { setOpen(!header.classList.contains('is-open')); });
    header.querySelectorAll('.nav a').forEach(function (a) { a.addEventListener('click', function () { setOpen(false); }); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') setOpen(false); });
  }

  /* 4. 스크롤 등장: 카드는 0.08초 간격으로 차례로 */
  document.querySelectorAll('[data-stagger]').forEach(function (group) {
    group.querySelectorAll('.reveal').forEach(function (el, i) {
      el.style.setProperty('--d', (i * 0.08).toFixed(2) + 's');
    });
  });

  var items = document.querySelectorAll('.reveal');
  if (!('IntersectionObserver' in window)) {
    items.forEach(function (el) { el.classList.add('is-in'); });
    return;
  }
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (entry.isIntersecting) {
        entry.target.classList.add('is-in');
        io.unobserve(entry.target);
      }
    });
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.12 });
  items.forEach(function (el) { io.observe(el); });
})();

/* =========================================================
   첫 화면 슬라이더 — MorphSlider(transition="melt") 설정을 일반 JS로 옮김
   - images/hero-slide-1 ~ 6 (jpg/jpeg/png/webp) 중 2장 이상 있으면 켜짐
   - 사진 설명(alt)과 설명 글(caption)은 아래에 '사진에 보이는 것'만 적어 주세요.
     설명 글을 비워 두면 화면에 글이 나오지 않아요.
   ========================================================= */
var SLIDE_ALT = {
  /* 예) 'hero-slide-1.jpg': '정리를 마친 밝은 거실', */
};
var SLIDE_CAPTIONS = {
  /* 예) 'hero-slide-1.jpg': '간직할 것과 보낼 것을 함께 나눠요', */
};
var MORPH_OPTIONS = {
  intensity: 0.55,   /* 녹아내리는 세기 */
  aberration: 0.35,  /* 바뀌는 순간 색 번짐 */
  drift: 0.4,        /* 녹는 경계가 흐르는 속도 */
  overlayColor: [5 / 255, 6 / 255, 10 / 255], /* #05060a */
  duration: 1.1,     /* 초 */
  scale: 2.4,        /* 물결 크기 */
  loop: true,
  autoplay: false,
  autoplayDelay: 4
};

(function () {
  'use strict';
  var root = document.getElementById('morph');
  var hero = document.querySelector('.hero');
  if (!root || !hero) return;

  var O = MORPH_OPTIONS;
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var EXTS = ['jpg', 'jpeg', 'png', 'webp'];

  function probe(src) {
    return new Promise(function (resolve) {
      var im = new Image();
      im.onload = function () { resolve(im); };
      im.onerror = function () { resolve(null); };
      im.src = src;
    });
  }
  function findSlide(n) {
    var i = 0;
    function next() {
      if (i >= EXTS.length) return Promise.resolve(null);
      return probe('images/hero-slide-' + n + '.' + EXTS[i++]).then(function (im) { return im || next(); });
    }
    return next();
  }

  var jobs = [];
  for (var n = 1; n <= 6; n++) jobs.push(findSlide(n));
  Promise.all(jobs).then(function (list) {
    var imgs = list.filter(Boolean);
    if (imgs.length >= 2) build(imgs);
  });

  function nameOf(im) { return im.getAttribute('src').split('/').pop(); }
  function easeInOut(t) { return t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; } /* power2.inOut */

  function build(imgs) {
    var count = imgs.length;
    var current = 0;
    var busy = false;
    var captionEl = root.querySelector('.morph-caption');
    var dotsEl = root.querySelector('.morph-dots');
    var canvas = root.querySelector('.morph-canvas');
    var fallbackEl = root.querySelector('.morph-fallback');

    hero.classList.remove('hero--media');
    hero.classList.add('hero--slider');
    root.hidden = false;

    /* 점 표시 */
    var dots = imgs.map(function (im, i) {
      var b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('aria-label', (i + 1) + '번째 사진 보기');
      b.addEventListener('click', function () { go(i); });
      dotsEl.appendChild(b);
      return b;
    });
    function updateUi() {
      dots.forEach(function (d, i) { d.setAttribute('aria-current', i === current ? 'true' : 'false'); });
      captionEl.textContent = SLIDE_CAPTIONS[nameOf(imgs[current])] || '';
      root.setAttribute('aria-label', '첫 화면 사진 ' + (current + 1) + ' / ' + count + ' — ' + (SLIDE_ALT[nameOf(imgs[current])] || '사진 ' + (current + 1)));
      var prev = root.querySelector('.morph-prev'), next = root.querySelector('.morph-next');
      if (!O.loop) { prev.disabled = current === 0; next.disabled = current === count - 1; }
    }

    /* ---------- 그래픽 카드(WebGL)로 그리기 ---------- */
    var gl = null, prog, tex = [], U = {}, ratios = [];
    try { gl = canvas.getContext('webgl', { premultipliedAlpha: false, antialias: true }); } catch (e) { gl = null; }

    var VS = 'attribute vec2 p;varying vec2 vUv;void main(){vUv=p*.5+.5;gl_Position=vec4(p,0.,1.);}';
    var FS = [
      'precision mediump float;varying vec2 vUv;',
      'uniform sampler2D uT0,uT1;uniform vec2 uR0,uR1;uniform float uP,uTime,uInt,uAb,uDrift,uScale;uniform vec3 uOverlay;',
      'float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}',
      'float nz(vec2 p){vec2 i=floor(p),f=fract(p);vec2 u=f*f*(3.-2.*f);',
      'return mix(mix(h(i),h(i+vec2(1.,0.)),u.x),mix(h(i+vec2(0.,1.)),h(i+vec2(1.,1.)),u.x),u.y);}',
      'vec2 cv(vec2 uv,vec2 r){return (uv-.5)*r+.5;}',
      'vec3 sp(sampler2D t,vec2 uv,vec2 r,float ab){vec2 c=cv(uv,r);',
      'return vec3(texture2D(t,c+vec2(ab,0.)).r,texture2D(t,c).g,texture2D(t,c-vec2(ab,0.)).b);}',
      'void main(){vec2 uv=vUv;',
      'float n=nz(vec2(uv.x*uScale*4.,uTime*uDrift))*.7+nz(vec2(uv.x*uScale*9.,uTime*uDrift*1.7))*.3;',
      'float yt=1.-uv.y;float edge=uP*(1.+uInt)-n*uInt;',
      'float m=1.-smoothstep(edge-.05,edge,yt);',
      'float w=sin(3.14159*uP);float ab=uAb*.012*w;',
      'vec2 uv0=uv+vec2(0.,n*uInt*.25*uP);',
      'vec2 uv1=uv-vec2(0.,n*uInt*.25*(1.-uP));',
      'vec3 col=mix(sp(uT0,uv0,uR0,ab),sp(uT1,uv1,uR1,ab),m);',
      'col=mix(col,uOverlay,.25*w);gl_FragColor=vec4(col,1.);}'
    ].join('');

    function compile(type, src) {
      var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      return s;
    }
    function setupGl() {
      prog = gl.createProgram();
      gl.attachShader(prog, compile(gl.VERTEX_SHADER, VS));
      gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FS));
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error('link');
      gl.useProgram(prog);
      var buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      var loc = gl.getAttribLocation(prog, 'p');
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      ['uT0', 'uT1', 'uR0', 'uR1', 'uP', 'uTime', 'uInt', 'uAb', 'uDrift', 'uScale', 'uOverlay'].forEach(function (k) {
        U[k] = gl.getUniformLocation(prog, k);
      });
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      imgs.forEach(function (im) {
        var t = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im); /* 파일을 바로 열면(file://) 보안 때문에 여기서 막힐 수 있음 → 대체 효과로 */
        tex.push(t);
      });
      gl.uniform1i(U.uT0, 0); gl.uniform1i(U.uT1, 1);
      gl.uniform1f(U.uInt, O.intensity); gl.uniform1f(U.uAb, O.aberration);
      gl.uniform1f(U.uDrift, O.drift); gl.uniform1f(U.uScale, O.scale);
      gl.uniform3fv(U.uOverlay, O.overlayColor);
    }
    function coverRatio(im) {
      var ca = canvas.width / canvas.height, ia = im.naturalWidth / im.naturalHeight;
      return ia > ca ? [ca / ia, 1] : [1, ia / ca];
    }
    function resize() {
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(root.clientWidth * dpr);
      canvas.height = Math.round(root.clientHeight * dpr);
      if (useGl) { gl.viewport(0, 0, canvas.width, canvas.height); ratios = imgs.map(coverRatio); draw(current, current, 0, 0); }
    }
    function draw(a, b, p, time) {
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex[a]);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, tex[b]);
      gl.uniform2fv(U.uR0, ratios[a]); gl.uniform2fv(U.uR1, ratios[b]);
      gl.uniform1f(U.uP, p); gl.uniform1f(U.uTime, time);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }

    var useGl = false;
    if (gl) {
      try { setupGl(); useGl = true; } catch (e) { useGl = false; }
    }

    /* ---------- 대체 효과 (WebGL을 못 쓸 때): 위에서 아래로 덮으며 바뀜 ---------- */
    var fbImgs = [];
    if (!useGl) {
      canvas.style.display = 'none';
      imgs.forEach(function (im, i) {
        var el = document.createElement('img');
        el.src = im.src;
        el.alt = '';
        el.style.zIndex = i === 0 ? 2 : 0;
        if (i === 0) el.className = 'is-active';
        if (reduce) el.style.transition = 'none';
        fallbackEl.appendChild(el);
        fbImgs.push(el);
      });
    }

    function go(target) {
      if (busy) return;
      if (O.loop) target = (target + count) % count;
      else if (target < 0 || target >= count) return;
      if (target === current) return;
      var from = current;
      current = target;
      updateUi();

      if (!useGl) {
        fbImgs.forEach(function (el, i) {
          el.classList.remove('is-under');
          el.style.zIndex = 0;
          if (i !== from && i !== target) el.classList.remove('is-active');
        });
        fbImgs[from].classList.add('is-under');
        fbImgs[from].style.zIndex = 1;
        fbImgs[target].classList.remove('is-active');
        fbImgs[target].style.zIndex = 2;
        void fbImgs[target].offsetWidth; /* 다시 시작하도록 */
        fbImgs[target].classList.add('is-active');
        return;
      }

      if (reduce) { draw(target, target, 0, 0); return; }
      busy = true;
      var start = performance.now(), dur = O.duration * 1000;
      (function frame(now) {
        var t = Math.min((now - start) / dur, 1);
        draw(from, target, easeInOut(t), now / 1000);
        if (t < 1) requestAnimationFrame(frame);
        else { draw(target, target, 0, 0); busy = false; }
      })(start);
    }

    root.querySelector('.morph-prev').addEventListener('click', function () { go(current - 1); });
    root.querySelector('.morph-next').addEventListener('click', function () { go(current + 1); });
    root.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowLeft') go(current - 1);
      if (e.key === 'ArrowRight') go(current + 1);
    });
    var sx = null;
    root.addEventListener('touchstart', function (e) { sx = e.touches[0].clientX; }, { passive: true });
    root.addEventListener('touchend', function (e) {
      if (sx === null) return;
      var dx = e.changedTouches[0].clientX - sx;
      if (Math.abs(dx) > 50) go(current + (dx < 0 ? 1 : -1));
      sx = null;
    });

    if (O.autoplay && !reduce) setInterval(function () { go(current + 1); }, O.autoplayDelay * 1000);

    if ('ResizeObserver' in window) new ResizeObserver(resize).observe(root);
    else window.addEventListener('resize', resize);
    resize();
    updateUi();
  }
})();

/* =========================================================
   대형 이미지: 스크롤하면 사진이 글보다 천천히 움직임
   ========================================================= */
(function () {
  'use strict';
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var boxes = Array.prototype.slice.call(document.querySelectorAll('[data-parallax]'));
  if (!boxes.length) return;
  var ticking = false;
  function update() {
    var vh = window.innerHeight;
    boxes.forEach(function (box) {
      var r = box.getBoundingClientRect();
      if (r.bottom < -100 || r.top > vh + 100) return;
      var progress = (r.top + r.height / 2 - vh / 2) / (vh / 2 + r.height / 2); /* -1 ~ 1 */
      var media = box.querySelector('.bleed-media');
      if (media) media.style.transform = 'translate3d(0,' + (progress * 40).toFixed(1) + 'px,0)';
    });
    ticking = false;
  }
  function onScroll() { if (!ticking) { ticking = true; requestAnimationFrame(update); } }
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll);
  update();
})();

/* =========================================================
   작업 사진 갤러리
   - images 폴더의 work-1, work-2 … (1~24번, jpg/jpeg/png/webp)를 번호 순서대로 찾아 보여 줌
   - 사진 설명(alt)은 아래 WORK_ALT에 '사진에 보이는 모습만' 적어 주세요.
     적지 않으면 '작업 사진 1'처럼 번호로 표시돼요.
   ========================================================= */
var WORK_ALT = {
  /* 예) 'work-1.jpg': '장갑 낀 손으로 앨범을 상자에 담는 모습', */
};

(function () {
  'use strict';
  var section = document.getElementById('gallery');
  var grid = document.getElementById('gallery-grid');
  var box = document.getElementById('lightbox');
  if (!section || !grid || !box) return;

  var MAX = 24;
  var EXTS = ['jpg', 'jpeg', 'png', 'webp'];
  var photos = [];
  var current = 0;
  var lastFocus = null;
  var lbImg = document.getElementById('lb-img');
  var lbCount = document.getElementById('lb-count');

  function tryLoad(src) {
    return new Promise(function (resolve) {
      var im = new Image();
      im.onload = function () { resolve(src); };
      im.onerror = function () { resolve(null); };
      im.src = src;
    });
  }
  function findNumber(n) { /* 같은 번호에서 확장자를 차례로 시도 */
    var i = 0;
    function next() {
      if (i >= EXTS.length) return Promise.resolve(null);
      var src = 'images/work-' + n + '.' + EXTS[i++];
      return tryLoad(src).then(function (ok) { return ok || next(); });
    }
    return next();
  }

  function altFor(src, idx) {
    var name = src.split('/').pop();
    return WORK_ALT[name] || ('작업 사진 ' + (idx + 1));
  }

  function render() {
    photos.forEach(function (src, idx) {
      var li = document.createElement('li');
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'gallery-item';
      btn.setAttribute('aria-label', altFor(src, idx) + ' 크게 보기');
      var img = document.createElement('img');
      img.src = src;
      img.alt = altFor(src, idx);
      img.loading = 'lazy';
      img.decoding = 'async';
      btn.appendChild(img);
      btn.addEventListener('click', function () { open(idx); });
      li.appendChild(btn);
      grid.appendChild(li);
    });
    section.hidden = false;
    document.querySelectorAll('[data-gallery-link]').forEach(function (a) { a.hidden = false; });
  }

  function show(idx) {
    current = (idx + photos.length) % photos.length;
    lbImg.src = photos[current];
    lbImg.alt = altFor(photos[current], current);
    lbCount.textContent = (current + 1) + ' / ' + photos.length;
  }
  function open(idx) {
    lastFocus = document.activeElement;
    box.classList.toggle('is-single', photos.length < 2);
    show(idx);
    box.hidden = false;
    document.body.classList.add('lb-open');
    box.querySelector('.lb-close').focus();
  }
  function close() {
    box.hidden = true;
    document.body.classList.remove('lb-open');
    if (lastFocus) lastFocus.focus();
  }

  box.querySelector('.lb-close').addEventListener('click', close);
  box.querySelector('.lb-prev').addEventListener('click', function () { show(current - 1); });
  box.querySelector('.lb-next').addEventListener('click', function () { show(current + 1); });
  box.addEventListener('click', function (e) { if (e.target === box) close(); }); /* 바깥 어두운 곳을 누르면 닫기 */

  document.addEventListener('keydown', function (e) {
    if (box.hidden) return;
    if (e.key === 'Escape') close();
    else if (e.key === 'ArrowLeft') show(current - 1);
    else if (e.key === 'ArrowRight') show(current + 1);
    else if (e.key === 'Tab') { /* 크게 보기 안에서만 이동 */
      var f = Array.prototype.filter.call(box.querySelectorAll('button'), function (b) {
        return getComputedStyle(b).visibility !== 'hidden';
      });
      var first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });

  /* 휴대폰: 좌우로 밀어서 넘기기 */
  var startX = null, startY = null;
  box.addEventListener('touchstart', function (e) {
    startX = e.touches[0].clientX; startY = e.touches[0].clientY;
  }, { passive: true });
  box.addEventListener('touchend', function (e) {
    if (startX === null) return;
    var dx = e.changedTouches[0].clientX - startX;
    var dy = e.changedTouches[0].clientY - startY;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) show(current + (dx < 0 ? 1 : -1));
    startX = startY = null;
  });

  /* 첫 화면이 다 뜬 뒤에 사진을 찾아서, 처음 열리는 속도에 영향이 없게 */
  function start() {
    var jobs = [];
    for (var n = 1; n <= MAX; n++) jobs.push(findNumber(n));
    Promise.all(jobs).then(function (list) {
      photos = list.filter(Boolean);
      if (photos.length) render();
    });
  }
  function later() {
    if ('requestIdleCallback' in window) requestIdleCallback(start, { timeout: 2000 });
    else setTimeout(start, 600);
  }
  if (document.readyState === 'complete') later();
  else window.addEventListener('load', later);
})();
