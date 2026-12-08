/* 手机演唱会版 · 演示引擎
   翻页 / 分步出现 / 手机姿态 / 节拍驱动 / 歌单目录 / 视频弹窗 / 各页动效。不依赖任何外部库,断网可放。 */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var pad = function (n) { return (n < 10 ? '0' : '') + n; };

  var RM = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (RM) document.documentElement.classList.add('rm');

  var stage = $('#stage'), rig = $('#rig'), sway = $('#sway'), bob = $('#bob'), screen = $('#screen');
  var slides = $$('.slide');
  var cur = -1, step = 0, booted = false;
  var SONGS = { 1: '第一首 · 他是谁', 2: '第二首 · 怎么火', 3: '第三首 · 怎么播', 4: '第四首 · 谁来干、花多少', 5: '第五首 · 退路与远方', 6: '安可' };

  /* ---------- 画布等比缩放 ---------- */
  function fit() {
    var k = Math.min(innerWidth / 1280, innerHeight / 720);
    stage.style.transform = 'scale(' + k + ')';
    var cv = $('#wallfx'); cv.width = innerWidth; cv.height = innerHeight;
  }
  addEventListener('resize', fit);

  /* =========================================================
     先生成重复的小东西,再把每页的屏幕内容搬进手机
     ========================================================= */
  // 02 专辑:格子数读 #albumCells 的 data-n(一格 = 一张专辑) + 12 张封面圆环(../albums/ 下 a01 到 a12,jpg)
  var ALBUMS = +$('#albumCells').dataset.n || 24;
  $('#albumCells').innerHTML = new Array(ALBUMS + 1).join('<i></i>');
  (function () {
    var h = '';
    for (var i = 0; i < 12; i++) h += '<img src="../albums/a' + pad(i + 1) + '.jpg" alt="" data-a="' + (i * 30) + '"/>';
    $('#ring').innerHTML = h;
  })();
  // 06 拆 100 条:100 格缩略图
  (function () {
    // 缩略图放 assets/feed/ 下 f01 到 f42,jpg(比如从参考视频里每条截 6 帧);100 格循环用这 42 张
    var ks = ['反差', '弹唱', '破防', '治愈', 'KTV', '街头', '怀旧', '合拍', '大字', '驻唱'];
    var h = '';
    for (var i = 0; i < 100; i++) h += '<div data-k="#' + ks[(i * 7) % ks.length] + '" style="background-image:url(assets/feed/f' + pad((i * 17) % 42 + 1) + '.jpg)"></div>';
    $('#feedTiles').innerHTML = h;
  })();
  // 07 AI MV 参考:几条竖着刷。每条 = [文件名(不带后缀), 页面上显示的名字, 出处(平台 · @作者 · 原标题)]
  // 视频放 02-讲稿素材/2-参考/<文件名>.mp4,封面放 assets/posters/<文件名>.jpg。别人的作品一定写清出处
  var REFS = [
    ['参考1', '参考作品 1', '抖音 · @原作者 · 原标题写在这里 #话题'],
    ['参考2', '参考作品 2', '抖音 · @原作者 · 原标题写在这里 #话题'],
    ['参考3', '参考作品 3', '抖音 · @原作者 · 原标题写在这里 #话题'],
    ['参考4', '参考作品 4', '抖音 · @原作者 · 原标题写在这里 #话题'],
    ['参考5', '参考作品 5', '抖音 · @原作者 · 原标题写在这里 #话题'],
    ['参考6', '参考作品 6', '抖音 · @原作者 · 原标题写在这里 #话题'],
    ['参考7', '参考作品 7', '抖音 · @原作者 · 原标题写在这里 #话题']
  ];
  (function () {
    var sw = $('#swipe'), li = $('#refList'), h = '', l = '';
    REFS.forEach(function (r, i) {
      var name = r[1] || r[0], src = '../../02-讲稿素材/2-参考/' + r[0] + '.mp4';
      h += '<div class="it" data-i="' + i + '" data-video="' + src + '" data-title="' + name + '" data-credit="出处:' + r[2] + '<br/>版权归原作者,仅作参考展示">' +
        '<video muted loop playsinline preload="none" poster="assets/posters/' + r[0] + '.jpg" data-src="' + src + '"></video>' +
        '<span class="playhint">点开有声 ▶</span><div class="tapcap"><b>' + name + '</b><small>出处:' + r[2] + '</small></div></div>';
      l += '<li data-i="' + i + '"><i>' + pad(i + 1) + '</i>' + name + '<small>' + (r[2].length > 18 ? r[2].slice(0, 18) + '…' : r[2]) + '</small></li>';
    });
    sw.innerHTML = h; li.innerHTML = l;
    var sl = $('#p-aiwall');
    for (var k = 1; k < REFS.length; k++) { var m = document.createElement('div'); m.className = 's'; m.dataset.s = k; m.style.display = 'none'; sl.appendChild(m); }
  })();
  // 09 日历:从周一排起,30 天,集中拍摄日
  var SHOOT = [1, 5, 10, 15, 22, 29];
  (function () {
    var h = '';
    for (var i = 1; i <= 35; i++) h += i <= 30 ? '<div class="d" data-day="' + i + '">' + i + (SHOOT.indexOf(i) > -1 ? '<span class="shoot">拍</span>' : '') + '</div>' : '<div class="d" style="opacity:.3"></div>';
    $('#calDays').innerHTML = h;
  })();
  // 10 发布频率:每天一根柱,下半截主号、上半截作品号(和旧讲稿版同一算法)
  (function () {
    var b = '';
    for (var d = 1; d <= 30; d++) {
      var w = d % 7, main = d <= 14 || (w !== 3 && w !== 6), work = d <= 14 || w === 2 || w === 5;
      var dl = 'transition-delay:' + (d * 0.04).toFixed(2) + 's';
      b += '<div class="day">' + (main ? '<i style="' + dl + '"></i>' : '') + (work ? '<i class="w" style="' + dl + '"></i>' : '') + '</div>';
    }
    $('#freq').innerHTML = b;
    $$('#tourDots .td').forEach(function (t) { t.style.cssText = 'width:16px;height:16px;border-radius:50%;background:#e6e3de;transition:background .3s,transform .4s var(--spring)'; });
  })();

  // 把每页的屏幕内容搬进手机,把要跟手机一起转的 3D 东西搬进手机支架
  slides.forEach(function (sl) {
    var app = $(':scope > .app', sl);
    if (app) { app.dataset.for = sl.id; screen.insertBefore(app, $('#glare')); sl._app = app; }
    $$(':scope > .inrig', sl).forEach(function (e) { e.dataset.for = sl.id; e.style.display = 'none'; rig.appendChild(e); sl._rig = (sl._rig || []).concat(e); });
  });
  // 线条描边长度
  $$('svg .draw').forEach(function (p) { try { p.style.setProperty('--len', Math.ceil(p.getTotalLength()) + 1); } catch (e) {} });

  /* 换歌大字幕 */
  var songCard = document.createElement('div');
  songCard.id = 'songCard'; songCard.innerHTML = '<div class="in"><div class="no"></div><div class="nm"></div><div class="tl credit"></div></div>';
  stage.appendChild(songCard);

  /* =========================================================
     节拍:默认静音,用提前算好的背景乐拍点(BEATS.bgm)驱动画面
     ========================================================= */
  var BEATS = window.BEATS || {};
  var bgm = $('#bgm');
  var BG = 'bgm';   // 背景乐在 assets/beats.js 里的名字
  var clock = { song: BG, media: null, t0: performance.now(), last: -1 };
  var beatQ = [], beatN = 0;

  /* 装在首屏里放的时候:背景乐由首屏从开场一直放下来不断,这里不另放一遍,
     只听首屏报来的播放时间踩拍,并告诉首屏什么时候暂停 / 恢复(放有声视频、试听歌时) */
  var host = null;   // { t: 首屏报来的播放秒数, at: 收到的时刻, playing }
  window.addEventListener('message', function (e) {
    var d = e.data;
    if (!d || !d.bgmSync || e.source !== window.parent) return;
    var first = !host;
    host = { t: d.t, at: performance.now(), playing: d.playing };
    if (first) { bgm.pause(); bgm.removeAttribute('src'); }
    paintBgmBtn();
  });
  function hostTime() { return host.t + (host.playing ? (performance.now() - host.at) / 1000 : 0); }

  function songTime() {
    var B = BEATS[clock.song];
    if (clock.media && !clock.media.paused) return clock.media.currentTime;
    if (host && host.playing && clock.song === BG && B) return hostTime() % B.dur;
    if (!B) return 0;
    return ((performance.now() - clock.t0) / 1000 + 3) % B.dur;
  }
  function useClock(name, media) {
    clock.song = BEATS[name] ? name : BG; clock.media = media || null; clock.last = -1;
    var B = BEATS[clock.song]; $('#bpm').textContent = B ? Math.round(B.bpm) + ' BPM' : '';
  }
  function queue(fns) { if (RM) { fns.forEach(function (f) { f(); }); return; } beatQ = beatQ.concat(fns); }
  function flushQueue() { var q = beatQ; beatQ = []; q.forEach(function (f) { f(); }); }
  var beatListeners = [];
  function onBeat(power, idx) {
    beatN++;
    var f = beatQ.shift(); if (f) f();
    beatListeners.forEach(function (fn) { fn(power, idx); });
    $('#beatDot').animate([{ opacity: 1, transform: 'scale(1.6)' }, { opacity: .25, transform: 'scale(1)' }], { duration: 260 });
    var down = idx % 2 === 0;
    if (down) {
      bob.animate([{ transform: 'scale(' + (1 + .012 * (.5 + power)) + ') translateY(-2px)' }, { transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.2,.8,.3,1)' });
      $('#studio .lamp').animate([{ opacity: .5 + .35 * power }, { opacity: .5 }], { duration: 600, easing: 'ease-out' });
    }
  }
  var spec = { env: 0, sim: new Array(48).fill(0) };
  function tick() {
    var B = BEATS[clock.song];
    if (B && !RM) {
      var t = songTime(), bs = B.beats;
      // 找到当前是第几拍
      var i = clock.last;
      if (i < 0 || t < (bs[i] || 0) - 0.5) { i = 0; while (i < bs.length && bs[i] <= t) i++; i--; clock.last = i; }
      while (i + 1 < bs.length && bs[i + 1] <= t) { i++; onBeat(B.power[i] || .5, i); spec.env = Math.max(spec.env, .45 + .55 * (B.power[i] || .5)); }
      clock.last = i;
      // 手机跟着拍子轻轻晃:8 拍一个来回
      var a = Math.max(0, i), nb = bs[a + 1] || (bs[a] + .4), fr = Math.min(1, Math.max(0, (t - (bs[a] || 0)) / (nb - (bs[a] || 0))));
      var ph = (a + fr) / 8 * Math.PI * 2;
      sway.style.transform = 'rotateY(' + (Math.sin(ph) * 2.2).toFixed(2) + 'deg) rotateX(' + (Math.cos(ph) * 1.1).toFixed(2) + 'deg) translateY(' + (Math.sin(ph * 2) * 3).toFixed(1) + 'px)';
    }
    spec.env *= .93;
    drawSpectrum();
    frameHooks.forEach(function (fn) { fn(); });
    requestAnimationFrame(tick);
  }
  var frameHooks = [];

  /* ---------- 背景乐开关(很轻) ---------- */
  function bgmOn() { return host ? host.playing : !bgm.paused; }
  function paintBgmBtn() {
    var btn = $('#bgmBtn'), on = bgmOn();
    btn.classList.toggle('on', on); btn.textContent = on ? '♪ 背景乐 · 开' : '♪ 背景乐 · 静音踩拍';
  }
  // 放有声的视频 / 试听歌时先停背景乐,放完再接着放
  var bgmHeld = false, bgmBackT = 0;
  function holdBgm() { clearTimeout(bgmBackT); if (bgmOn()) { bgmHeld = true; setBgm(false); } }
  function releaseBgm() { clearTimeout(bgmBackT); bgmBackT = setTimeout(function () { var busy = $$('audio,video').some(function (m) { return m !== bgm && !m.paused && !m.muted; }); if (bgmHeld && !busy) { bgmHeld = false; setBgm(true); } }, 500); }
  function setBgm(on) {
    var btn = $('#bgmBtn');
    if (host) {
      if (!on) host.t = hostTime();
      host.at = performance.now(); host.playing = on;
      window.parent.postMessage({ bgmCmd: on ? 'play' : 'pause' }, '*');
      return paintBgmBtn();
    }
    if (on) { bgm.volume = .18; if (BEATS[BG]) bgm.currentTime = (performance.now() - clock.t0) / 1000 % BEATS[BG].dur; var p = bgm.play(); if (p && p.catch) p.catch(function () {}); useClock(BG, bgm); btn.classList.add('on'); btn.textContent = '♪ 背景乐 · 开'; }
    else { bgm.pause(); clock.t0 = performance.now() - (bgm.currentTime - 3) * 1000; useClock(BG, null); btn.classList.remove('on'); btn.textContent = '♪ 背景乐 · 静音踩拍'; }
  }
  $('#bgmBtn').addEventListener('click', function () { setBgm(!bgmOn()); });

  /* =========================================================
     翻页 / 分步
     ========================================================= */
  function maxStep(sl) {
    var m = 0;
    $$('.s', sl).concat(sl._app ? $$('.s', sl._app) : []).forEach(function (e) { m = Math.max(m, +e.dataset.s || 0); });
    if (sl._app) $$('.pane', sl._app).forEach(function (p) { m = Math.max(m, +p.dataset.p || 0); });
    return m;
  }
  function poseOf(sl, n) {
    var p = sl.dataset.pose || '0 0 1 0 0 0';
    for (var k = 0; k <= n; k++) if (sl.dataset['pose' + k]) p = sl.dataset['pose' + k];
    return p;
  }
  function setPose(str, dur) {
    var v = str.split(/\s+/).map(Number);
    rig.style.transition = dur === 0 ? 'none' : 'transform ' + (dur || 1.15) + 's cubic-bezier(.65,.05,.25,1), opacity .6s';
    rig.style.transform = 'translate3d(' + v[0] + 'px,' + v[1] + 'px,0) rotateZ(' + (v[5] || 0) + 'deg) rotateY(' + (v[3] || 0) + 'deg) rotateX(' + (v[4] || 0) + 'deg) scale(' + v[2] + ')';
    if (dur === 0) void rig.offsetWidth;
  }

  var hooks = {};
  function applyStep(sl, n, instant) {
    if (instant || RM) flushQueue(); else beatQ = [];
    var els = $$('.s', sl).concat(sl._app ? $$('.s', sl._app) : []);
    els.forEach(function (e) {
      var from = +e.dataset.s || 0, until = e.dataset.until !== undefined ? +e.dataset.until : 99;
      var want = from <= n && n <= until, was = e.classList.contains('on');
      if (instant) e.style.transition = 'none';
      e.classList.toggle('on', want);
      if (instant) { void e.offsetWidth; e.style.transition = ''; }
      var bars = $$('[data-beat]', e);
      if (want && !was) {
        if (instant) bars.forEach(growBar); else queue(bars.map(function (b) { return function () { growBar(b); }; }));
      } else if (!want) bars.forEach(function (b) { b.classList.remove('go', 'w'); });
    });
    // 屏幕里的分屏
    if (sl._app) {
      var panes = $$('.pane', sl._app), curP = null;
      panes.forEach(function (p) { if ((+p.dataset.p || 0) <= n) curP = p; });
      panes.forEach(function (p) {
        p.classList.toggle('cur', p === curP);
        p.classList.toggle('gone', p !== curP && (+p.dataset.p || 0) < (curP ? +curP.dataset.p : 0));
      });
      screen.classList.toggle('dark', !!(curP && curP.dataset.dark));
      // 屏幕里放的是视频(本身带画面、水印甚至自己的状态栏)时,不再叠手机自己的 19:00 / 5G
      screen.classList.toggle('nosbar', !!(curP && (curP.dataset.video || curP.querySelector('video, .feed, .credits'))));
    }
    if (n >= 0) setPose(poseOf(sl, n), instant ? 0 : undefined);
    var h = hooks[sl.id];
    if (h && h.step) h.step(n, instant);
    syncMedia();
    $('#pageNo').textContent = pad(cur + 1) + ' / ' + pad(slides.length) + ' · 第 ' + (n + 1) + '/' + (maxStep(sl) + 1) + ' 层 · 对应评分 ' + (sl.dataset.score || '');
  }
  function growBar(b) {
    b.classList.add('go');
    if (b.hasAttribute('data-win')) setTimeout(function () { b.classList.add('w'); }, RM ? 0 : 700);
  }

  function go(i, s, instant) {
    if (i < 0 || i >= slides.length) return;
    var sl = slides[i], prev = cur;
    if (i !== cur) {
      if (cur >= 0) {
        var old = slides[cur];
        old.classList.remove('active');
        if (old._app) old._app.classList.remove('active');
        (old._rig || []).forEach(function (e) { e.style.display = 'none'; });
        var oh = hooks[old.id]; if (oh && oh.leave) oh.leave();
        releaseMedia(old);
      }
      cur = i;
      sl.classList.add('active');
      if (sl._app) sl._app.classList.add('active');
      (sl._rig || []).forEach(function (e) { e.style.display = ''; });
      stage.dataset.giant = sl.dataset.giant || '';
      $('#giantNo').textContent = pad(i + 1);
      applyStep(sl, -1, true);
      var hh = hooks[sl.id]; if (hh && hh.enter) hh.enter();
      step = s;
      var oldSong = prev >= 0 ? slides[prev].dataset.song : null;
      if (booted && !instant && oldSong && oldSong !== sl.dataset.song && i > prev) showSongCard(sl.dataset.song);
      setTimeout(function () { if (cur === i) applyStep(sl, step, instant); }, instant ? 0 : 60);
    } else { step = s; applyStep(sl, step, instant); }
    $('#songLine').textContent = SONGS[sl.dataset.song] || '';
    $('#trackLine').innerHTML = 'Track ' + pad(i + 1) + ' / ' + pad(slides.length) + ' · <b>' + sl.dataset.title + '</b>';
    var pk = (sl.dataset.pipe || '').split(',');
    $$('#pipe .n').forEach(function (n) { n.classList.toggle('on', pk.indexOf(n.dataset.k) > -1); });
    try { history.replaceState(null, '', '#' + (i + 1)); } catch (e) {}
    $$('#toc a').forEach(function (a) { a.classList.toggle('cur', +a.dataset.i === i); });
    booted = true;
  }
  function next() { var sl = slides[cur]; if (step < maxStep(sl)) go(cur, step + 1); else if (cur < slides.length - 1) go(cur + 1, 0); }
  function prev() { if (step > 0) go(cur, step - 1); else if (cur > 0) { var p = cur - 1; go(p, maxStep(slides[p]), true); } }

  function showSongCard(no) {
    if (RM) return;
    var tracks = slides.filter(function (s) { return s.dataset.song === no; }).map(function (s) { return s.dataset.title; });
    $('.no', songCard).textContent = no === '6' ? 'ENCORE' : pad(+no);
    $('.nm', songCard).textContent = SONGS[no];
    $('.tl', songCard).textContent = tracks.join('  ·  ');
    songCard.classList.add('show');
    clearTimeout(songCard._t);
    songCard._t = setTimeout(function () { songCard.classList.remove('show'); }, 1500);
  }

  /* ---------- 媒体:看得见的静音播放,看不见的暂停 ---------- */
  var modal = $('#modal'), mv = $('#mvideo');
  function visible(v) {
    var sl = slides[cur]; if (!sl) return false;
    var inCur = sl.contains(v) || (sl._app && sl._app.contains(v));
    if (!inCur || v.closest('.swipe')) return false;
    var p = v.closest('.pane'); if (p && !p.classList.contains('cur')) return false;
    var s = v.closest('.s'); if (s && !s.classList.contains('on')) return false;
    return true;
  }
  function syncMedia() {
    if (modal.classList.contains('show')) return;
    $$('video', stage).forEach(function (v) {
      if (v.closest('.swipe')) return;
      if (visible(v)) playInline(v); else if (!v.paused) v.pause();
    });
  }
  function playInline(v) {
    if (!v) return;
    if (!v.getAttribute('src') && v.dataset.src) v.src = v.dataset.src;
    v.muted = true;
    var p = v.play(); if (p && p.catch) p.catch(function () {});
  }
  function releaseMedia(sl) {
    [sl, sl._app].forEach(function (r) {
      if (!r) return;
      $$('video,audio', r).forEach(function (m) {
        try { m.pause(); } catch (e) {}
        if (m.tagName === 'VIDEO' && m.dataset.src && m.getAttribute('src')) { m.removeAttribute('src'); m.load(); }
      });
    });
  }

  /* ---------- 视频弹窗(有声) ---------- */
  function openModal(src, title, credit) {
    $$('video,audio', document).forEach(function (m) { if (m !== mv) try { m.pause(); } catch (e) {} });
    holdBgm();
    modal.classList.add('show'); requestAnimationFrame(function () { modal.classList.add('in'); });
    mv.src = src; mv.muted = false; mv.currentTime = 0;
    var p = mv.play(); if (p && p.catch) p.catch(function () {});
    $('#mcap').innerHTML = (title ? '<b>' + title + '</b>' : '') + (credit || '');
  }
  function closeModal() {
    modal.classList.remove('in'); mv.pause(); releaseBgm();
    setTimeout(function () { modal.classList.remove('show'); mv.removeAttribute('src'); mv.load(); syncMedia(); var h = hooks[slides[cur].id]; if (h && h.resume) h.resume(); }, 250);
  }
  document.addEventListener('click', function (ev) {
    var t = ev.target.closest('[data-video]');
    if (t && !ev.target.closest('#modal')) { ev.preventDefault(); openModal(t.dataset.video, t.dataset.title, t.dataset.credit); return; }
    var j = ev.target.closest('[data-jump]');
    if (j) { ev.preventDefault(); go(slides.indexOf($('#' + j.dataset.jump)), +(j.dataset.step || 0)); return; }
    var pn = ev.target.closest('#pipe .n');
    if (pn) { go(slides.indexOf($('#' + pn.dataset.go)), +(pn.dataset.step || 0)); }
  });
  $('#modal .x').addEventListener('click', closeModal);
  modal.addEventListener('click', function (ev) { if (ev.target === modal) closeModal(); });

  /* ---------- 歌单目录 ---------- */
  var toc = $('#toc');
  (function () {
    var h = '';
    Object.keys(SONGS).forEach(function (no) {
      h += '<div class="song"><h5>' + SONGS[no] + '</h5>';
      slides.forEach(function (s, i) { if (s.dataset.song === no) h += '<a data-i="' + i + '"><i>' + pad(i + 1) + '</i>' + s.dataset.title + '</a>'; });
      h += '</div>';
    });
    $('#toc .songs').innerHTML = h;
    $$('#toc a').forEach(function (a) { a.addEventListener('click', function () { closeToc(); go(+a.dataset.i, 0); }); });
  })();
  function openToc() { toc.classList.add('show'); requestAnimationFrame(function () { toc.classList.add('in'); }); }
  function closeToc() { toc.classList.remove('in'); setTimeout(function () { toc.classList.remove('show'); }, 250); }
  toc.addEventListener('click', function (e) { if (e.target === toc) closeToc(); });
  $('#tocBtn').addEventListener('click', function () { toc.classList.contains('show') ? closeToc() : openToc(); });
  function fs() { if (!document.fullscreenElement) document.documentElement.requestFullscreen().catch(function () {}); else document.exitFullscreen(); }
  $('#fsBtn').addEventListener('click', fs);

  document.addEventListener('keydown', function (e) {
    if (e.target.tagName === 'INPUT' && e.key !== 'Escape' && e.key !== 'PageDown' && e.key !== 'PageUp') return;
    var k = e.key;
    if (modal.classList.contains('show')) {
      if (k === ' ') { e.preventDefault(); mv.paused ? mv.play() : mv.pause(); }
      else if (k === 'Escape' || k === 'PageDown' || k === 'ArrowRight' || k === 'PageUp' || k === 'ArrowLeft') { e.preventDefault(); closeModal(); }
      return;
    }
    if (toc.classList.contains('show')) { if (k === 'Escape' || k === 'm' || k === 'M') closeToc(); return; }
    if (k === 'ArrowRight' || k === ' ' || k === 'PageDown' || k === 'Enter' || k === 'ArrowDown') { e.preventDefault(); next(); }
    else if (k === 'ArrowLeft' || k === 'PageUp' || k === 'Backspace' || k === 'ArrowUp') { e.preventDefault(); prev(); }
    else if (k === 'm' || k === 'M') openToc();
    else if (k === 'f' || k === 'F') fs();
    else if (k === 'b' || k === 'B') setBgm(!bgmOn());
    else if (k === 'Home') go(0, 0);
    else if (k === 'End') go(slides.length - 1, 0);
  });

  /* ---------- 频谱:画在手机里,也溢到影棚墙上 ---------- */
  var listenOn = false, analyser = null, anData = null;
  function drawSpectrum() {
    var wall = $('#wallfx'), inC = $('#specIn');
    if (!listenOn) return;
    var n = 48, vals = [], t = performance.now() / 1000;
    if (analyser) analyser.getByteFrequencyData(anData);
    var playing = clock.media && !clock.media.paused && clock.media.tagName === 'AUDIO';
    for (var i = 0; i < n; i++) {
      var v;
      if (analyser && playing) v = anData[Math.floor(i * anData.length / n * .8)] / 255;
      else if (playing) {
        var tgt = spec.env * (.55 + .45 * Math.abs(Math.sin(t * (1.7 + i * .11) + i * .9))) * (1 - i / n * .55) + .05 * Math.random();
        spec.sim[i] += (tgt - spec.sim[i]) * .35; v = spec.sim[i];
      } else { spec.sim[i] += (.08 + .1 * Math.abs(Math.sin(i * .7) * Math.cos(i * .23)) - spec.sim[i]) * .1; v = spec.sim[i]; }
      vals.push(Math.max(.02, Math.min(1, v)));
    }
    var g = inC.getContext('2d'), W = inC.width, H = inC.height, bw = W / n;
    g.clearRect(0, 0, W, H);
    vals.forEach(function (v, i) { var h = Math.max(3, v * H); g.fillStyle = playing ? (i % 9 === 0 ? '#2A92FE' : '#111') : '#c9c5bf'; g.fillRect(i * bw + 1.5, H - h, bw - 3, h); });
    var wg = wall.getContext('2d'), WW = wall.width, WH = wall.height, m = 64, ww = WW / m;
    wg.clearRect(0, 0, WW, WH);
    for (var j = 0; j < m; j++) {
      var vv = vals[Math.abs(Math.round((j - m / 2) / (m / 2) * (n - 1)))] || 0;
      var hh = vv * WH * .62;
      var grd = wg.createLinearGradient(0, WH, 0, WH - hh);
      grd.addColorStop(0, 'rgba(20,16,12,.22)'); grd.addColorStop(1, 'rgba(20,16,12,0)');
      wg.fillStyle = grd; wg.fillRect(j * ww + ww * .18, WH - hh, ww * .64, hh);
    }
  }

  /* =========================================================
     各页
     ========================================================= */

  /* 01 名片:名字跟着拍子一个字一个字打出来(名字写在 #typeName 的 data-name 上) */
  hooks['p-card'] = {
    step: function (n, instant) {
      var el = $('#typeName'), name = el.dataset.name || '';
      if (n < 0) { el.innerHTML = ''; return; }
      if (n === 0 && !instant && !this.typed) {
        this.typed = true; el.innerHTML = '<span class="cur"></span>';
        var fns = [function () {}];
        name.split('').forEach(function (c, k) { fns.push(function () { el.innerHTML = name.slice(0, k + 1) + '<span class="cur"></span>'; }); fns.push(function () {}); });
        queue(fns);
      } else if (instant || n > 0) el.innerHTML = name;
    },
    leave: function () { this.typed = false; }
  };

  /* 02 专辑:格子跟拍点亮(每拍 3 格),12 张封面绕手机转 */
  (function () {
    var ring = $('#ring'), imgs = $$('#ring img'), ang = 0, on = false;
    frameHooks.push(function () {
      if (!on || RM) return;
      ang += .25; ring.style.transform = 'rotateY(' + ang + 'deg)';
    });
    beatListeners.push(function (p, i) { if (on && i % 2 === 0) ang += 3 * p; });
    hooks['p-albums'] = {
      step: function (n, instant) {
        var cells = $$('#albumCells i'), num = $('#albumNum');
        if (n >= 0 && !this.lit) {
          this.lit = true; var c = 0;
          var light = function () { for (var k = 0; k < 3 && c < ALBUMS; k++) cells[c++].classList.add('lit'); num.textContent = c; };
          if (instant) { while (c < ALBUMS) light(); } else { var f = []; for (var q = 0; q < Math.ceil(ALBUMS / 3); q++) f.push(light); queue(f); }
        }
        on = n >= 1;
        imgs.forEach(function (im, k) {
          im.style.transitionDelay = instant ? '0s' : (k * .06) + 's';
          im.style.opacity = on ? 1 : 0;
          im.style.transform = on ? 'rotateY(' + im.dataset.a + 'deg) translateZ(255px)' : 'rotateY(' + im.dataset.a + 'deg) translateZ(0) scale(.3)';
        });
      },
      leave: function () { this.lit = false; on = false; $$('#albumCells i').forEach(function (c) { c.classList.remove('lit'); }); $('#albumNum').textContent = 0; }
    };
  })();

  /* 03 舞台:按演出顺序在地图上点亮城市、连出巡演路线,底部卡片跟着换成这一站。
     第 k 场在哪,读右边清单第 k 个 li 的 data-c(多城逗号隔开),要和地图上 .pin 的 data-c 一字不差 */
  (function () {
    var EV = $$('#p-tour .stops li').map(function (li) { return (li.dataset.c || '').split(',').map(function (c) { return c.trim(); }).filter(Boolean); });
    var CITIES = EV.reduce(function (a, cs) { cs.forEach(function (c) { if (a.indexOf(c) < 0) a.push(c); }); return a; }, []);
    function cityPin(c) { return $('[data-for="p-tour"] .pin[data-c="' + c + '"]'); }
    function setSheet(k) {
      var li = $$('#p-tour .stops li')[k], sh = $('#tourSheet'); if (!li || !sh) return;
      var name = li.childNodes[1] ? li.childNodes[1].textContent : '', sub = $('span', li).textContent;
      sh.classList.toggle('solo', li.classList.contains('solo'));
      sh.innerHTML = '<span class="k">第 ' + (k + 1) + ' / ' + EV.length + ' 站</span><b>' + name + '</b><small>' + sub + '</small>';
      sh.classList.remove('pop'); void sh.offsetWidth; sh.classList.add('pop');
    }
    hooks['p-tour'] = {
      step: function (n, instant) {
        var pins = $$('[data-for="p-tour"] .pin'), lis = $$('#p-tour .stops li'), route = $('#tourRoute');
        $$('#p-tour .seg').forEach(function (s) { s.style.width = n >= 1 ? s.dataset.w : '0'; });
        pins.forEach(function (p) { p.classList.remove('on', 'solo'); });
        lis.forEach(function (l) { l.style.color = ''; });
        if (route) route.style.strokeDashoffset = route.dataset.len || 0;
        if (n < 1) { var sh = $('#tourSheet'); if (sh) sh.innerHTML = '<span class="k">演出足迹</span><b>' + EV.length + ' 场演出 · ' + CITIES.length + ' 个地点</b><small>音乐节嘉宾 + 个人专场</small>'; return; }
        var fns = [];
        EV.forEach(function (cs, k) {
          fns.push(function () {
            cs.forEach(function (c) { var p = cityPin(c); if (p) { p.classList.add('on'); if (lis[k].classList.contains('solo')) p.classList.add('solo'); } });
            lis[k].style.color = 'var(--ink)';
            if (route) route.style.strokeDashoffset = (route.dataset.len || 0) * (1 - (k + 1) / EV.length);
            setSheet(k);
          });
        });
        if (instant) fns.forEach(function (f) { f(); }); else queue(fns);
      }
    };
    var r = $('#tourRoute'); if (r) { var L = Math.ceil(r.getTotalLength()); r.dataset.len = L; r.style.strokeDasharray = L; r.style.strokeDashoffset = L; }
  })();
  $$('#p-tour .stops li').forEach(function (l) { l.style.transition = 'color .3s'; l.style.color = 'rgba(10,10,10,.35)'; });

  /* 04 试听:手机变播放器,声音溢到墙上 */
  (function () {
    var player = $('#player'), trks = $$('#player .trk'), playing = null, ctx = null;
    var useAn = location.protocol !== 'file:' && (window.AudioContext || window.webkitAudioContext);
    trks.forEach(function (t) {
      var a = $('audio', t), bar = $('.prog i', t);
      t.addEventListener('click', function () {
        if (playing === t) { a.pause(); return; }
        if (playing) $('audio', playing).pause();
        holdBgm();
        if (useAn && !t._node) {
          try {
            ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
            t._node = ctx.createMediaElementSource(a); t._an = ctx.createAnalyser(); t._an.fftSize = 128;
            t._node.connect(t._an); t._an.connect(ctx.destination);
          } catch (e) { t._an = null; }
        }
        if (ctx && ctx.state === 'suspended') ctx.resume();
        if (to && (a.currentTime < from || a.currentTime >= to - .3)) a.currentTime = from;
        a.play();
      });
      // data-from / data-to(秒):只放这一段(比如只放副歌),放到头就停并回到段首
      var from = parseFloat(t.dataset.from) || 0, to = parseFloat(t.dataset.to) || 0;
      var done = function () { if (cur === slides.indexOf($('#p-listen')) && step < 1) go(cur, 1); };
      a.addEventListener('play', function () { playing = t; t.classList.add('playing'); player.classList.add('playing'); useClock(t.dataset.song, a); analyser = t._an || null; if (analyser) anData = new Uint8Array(analyser.frequencyBinCount); });
      a.addEventListener('pause', function () { if (playing === t) { playing = null; player.classList.remove('playing'); useClock(BG, null); releaseBgm(); } t.classList.remove('playing'); });
      a.addEventListener('timeupdate', function () {
        if (to && a.currentTime >= to) { a.pause(); a.currentTime = from; bar.style.width = '0%'; done(); return; }
        var s = to ? from : 0, e = to || a.duration;
        if (e) bar.style.width = Math.max(0, (a.currentTime - s) / (e - s) * 100) + '%';
      });
      a.addEventListener('ended', done);
    });
    hooks['p-listen'] = {
      enter: function () { listenOn = true; $('#wallfx').classList.add('on'); },
      step: function (n) { player.classList.toggle('aion', n >= 1); },
      leave: function () { if (playing) $('audio', playing).pause(); listenOn = false; $('#wallfx').classList.remove('on'); }
    };
  })();

  /* 06 拆 100 条:屏里快刷,计数到 100 */
  (function () {
    var tiles = $('#feedTiles'), y = 0, on = false;
    frameHooks.push(function () {
      if (!on || RM) return;
      y += 2.2; var max = tiles.offsetHeight - 520; if (y > max) y = 0;
      tiles.style.transform = 'translateY(' + (-y) + 'px)';
    });
    hooks['p-hot'] = {
      enter: function () { on = true; y = 0; },
      step: function (n, instant) {
        var el = $('#feedNum');
        if (n >= 0 && !this.c) {
          this.c = true;
          if (instant || RM) { el.textContent = 100; return; }
          var t0 = performance.now();
          (function f(now) { var k = Math.min(1, (now - t0) / 3200); el.textContent = Math.round(100 * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(f); })(t0);
        }
      },
      leave: function () { on = false; this.c = false; $('#feedNum').textContent = 0; }
    };
  })();

  /* 07 AI MV:按一下往上刷一条 */
  hooks['p-aiwall'] = {
    step: function (n) {
      var k = Math.max(0, n);
      $$('#swipe .it').forEach(function (it, i) {
        it.classList.toggle('cur', i === k); it.classList.toggle('past', i < k);
        var v = $('video', it);
        if (i === k && n >= 0 && !modal.classList.contains('show')) playInline(v);
        else { v.pause(); if (Math.abs(i - k) > 1 && v.getAttribute('src')) { v.removeAttribute('src'); v.load(); } }
      });
      $$('#refList li').forEach(function (li, i) { li.classList.toggle('cur', i === k); li.classList.toggle('seen', i < k); });
    },
    resume: function () { this.step(step); },
    leave: function () { $$('#swipe video').forEach(function (v) { v.pause(); }); }
  };

  /* 08 我们的成品:命令框打字 → 5 条进度跟拍长满 */
  hooks['p-ours'] = {
    step: function (n, instant) {
      var txt = $('#cmdText'), rows = $$('#cmdRows .r'), sum = $('#cmdSum'), tl = $('#tl') || document.createElement('i'); // #tl 是可选的录屏卡,没有就用一个空元素顶上
      var cmd = '把《歌曲 C》按 5 种画风各出一版 MV';
      if (n < 1) { txt.innerHTML = '<span class="cur"></span>'; rows.forEach(function (r) { $('i', r).style.width = 0; $('i', r).classList.remove('done'); $('em', r).textContent = '0%'; }); sum.style.opacity = 0; $('#cmdOuts').classList.remove('go'); tl.classList.remove('go'); this.ran = false; return; }
      var prog = [0, 0, 0, 0, 0];
      var setRow = function (k, v) { var i = $('i', rows[k]); i.style.width = v + '%'; $('em', rows[k]).textContent = v >= 100 ? '✅' : v + '%'; i.classList.toggle('done', v >= 100); };
      // 翻到下一层时进度还没跑完(原来会卡在 30%–50%),直接跑完、亮出 5 张成片
      if (this.ran) { if (n >= 2) { txt.textContent = cmd; rows.forEach(function (_, k) { setRow(k, 100); }); sum.style.opacity = 1; $('#cmdOuts').classList.add('go'); tl.classList.add('go'); } return; }
      this.ran = true;
      if (instant || RM || n >= 2) { txt.textContent = cmd; rows.forEach(function (_, k) { setRow(k, 100); }); sum.style.opacity = 1; $('#cmdOuts').classList.add('go'); tl.classList.add('go'); return; }
      var fns = [];
      for (var c = 0; c < cmd.length; c += 6) (function (c) { fns.push(function () { txt.innerHTML = cmd.slice(0, c + 6) + '<span class="cur"></span>'; }); })(c);
      fns.push(function () { txt.textContent = cmd; tl.classList.add('go'); });
      var speeds = [[5, 31, 55, 81, 100], [4, 27, 49, 69, 90, 100], [5, 28, 53, 76, 94, 100], [4, 28, 52, 76, 94, 100], [5, 28, 53, 76, 94, 100]];
      for (var b = 0; b < 6; b++) (function (b) { fns.push(function () { speeds.forEach(function (s, k) { prog[k] = s[Math.min(b, s.length - 1)]; setRow(k, prog[k]); }); }); })(b);
      fns.push(function () { sum.style.opacity = 1; $('#cmdOuts').classList.add('go'); });
      queue(fns);
    },
    leave: function () { this.ran = false; }
  };

  /* 09 直播:日历跟拍点亮 → 直播间弹幕 → 切片飞出去 */
  (function () {
    // 直播间弹幕(示例)
    var CM = [['小鹿', '来了来了!'], ['阿九', '唱《歌曲 A》!'], ['本地的猫', '上次现场那场太好哭了'], ['Echo', '主播今天状态好'], ['路过', '这首叫什么?'], ['小鱼', '刚从切片号点进来的'], ['阿九', '下周演出几号?']];
    var timer = 0, ci = 0;
    function addCmt() {
      var box = $('#cmts'); if (!box) return;
      var c = CM[ci++ % CM.length], d = document.createElement('div');
      d.innerHTML = '<b>' + c[0] + '</b>' + c[1]; box.appendChild(d);
      while (box.children.length > 4) box.removeChild(box.firstChild);
    }
    function heart() {
      var h = $('#hearts'), i = document.createElement('i');
      i.textContent = ['♥', '♥', '✦'][Math.floor(Math.random() * 3)];
      i.style.color = ['#ff3e51', '#ff9fb0', '#fff'][Math.floor(Math.random() * 3)];
      i.style.setProperty('--hx', (Math.random() * 30 - 15) + 'px');
      h.appendChild(i); setTimeout(function () { i.remove(); }, 2300);
    }
    var liveOn = false;
    beatListeners.push(function (p, i) { if (!liveOn) return; if (i % 2 === 0) heart(); if (i % 6 === 0) addCmt(); });
    function flySlices(instant) {
      var dock = $('#sliceDock'), sl = $('#p-live');
      $$('.flyslice', sl).forEach(function (e) { e.remove(); });
      for (var k = 0; k < 4; k++) {
        var e = document.createElement('div');
        e.className = 'flyslice';
        e.style.backgroundImage = 'url(assets/posters/直播画面.jpg)';
        var CROP = [['200%', '30% 12%'], ['240%', '62% 18%'], ['190%', '48% 30%'], ['260%', '42% 10%']];
        e.style.backgroundSize = CROP[k][0];
        e.style.backgroundPosition = CROP[k][1];
        var x = 560 + k * 80, y = 584;
        e.style.left = x + 'px'; e.style.top = y + 'px'; e.style.width = '46px'; e.style.height = '80px';
        sl.appendChild(e);
        if (!instant && !RM) e.animate([{ transform: 'translate(' + (340 - x) + 'px,' + (450 - y) + 'px) scale(.4) rotate(-12deg)', opacity: 0 }, { opacity: 1, offset: .2 }, { transform: 'none', opacity: 1 }], { duration: 900, delay: k * 380, easing: 'cubic-bezier(.34,1.3,.64,1)', fill: 'backwards' });
      }
      var lab = document.createElement('div'); lab.className = 'flyslice'; lab.style.cssText = 'left:880px;top:600px;width:auto;height:auto;border:0;background:none;box-shadow:none;font-size:13px;font-weight:800;white-space:nowrap';
      lab.textContent = '→ 切片号'; sl.appendChild(lab);
    }
    hooks['p-live'] = {
      step: function (n, instant) {
        var ds = $$('#calDays .d[data-day]');
        if (n < 0) { ds.forEach(function (d) { d.classList.remove('lit'); }); this.lit = false; }
        else if (!this.lit) {
          this.lit = true; var i = 0;
          var f = function () { for (var k = 0; k < 2 && i < ds.length; k++) ds[i++].classList.add('lit'); };
          if (instant) ds.forEach(function (d) { d.classList.add('lit'); }); else { var fs = []; for (var q = 0; q < 15; q++) fs.push(f); queue(fs); }
        }
        liveOn = n >= 2;
        if (liveOn && !$('#cmts').children.length) { addCmt(); addCmt(); }
        if (n >= 3) { if (!this.sliced) { this.sliced = true; flySlices(instant); } }
        else { this.sliced = false; $$('#p-live .flyslice').forEach(function (e) { e.remove(); }); }
      },
      leave: function () { this.lit = false; this.sliced = false; liveOn = false; $('#cmts').innerHTML = ''; }
    };
  })();

  /* 10 三级台阶 */
  hooks['p-plan'] = {
    step: function (n, instant) {
      $('#freq').classList.toggle('go', n >= 0);
      var dots = $$('#tourDots .td');
      dots.forEach(function (d) { d.style.background = '#e6e3de'; });
      if (n >= 0) { var f = dots.map(function (d) { return function () { d.style.background = 'var(--green)'; }; }); if (instant) f.forEach(function (x) { x(); }); else queue([function () {}, function () {}].concat(f)); }
      $$('#p-plan .stepbar').forEach(function (r) {
        var on = r.closest('.s').classList.contains('on');
        r.style.transition = instant ? 'none' : 'width 1s cubic-bezier(.23,1,.32,1)';
        r.style.width = on ? r.dataset.w + 'px' : '0px';
      });
      var srs = $$('#sold .sr');
      if (n < 1) srs.forEach(function (s) { s.classList.remove('full'); });
      // 售罄条不再排队等拍子(一格要等两拍,翻到下一层时还没填完),改成一出来就按顺序一场场填满
      if (n >= 1) srs.forEach(function (s, k) { s.style.setProperty('--d', instant ? '0s' : (0.5 + k * 0.45) + 's'); s.classList.add('full'); });
      $('#vb3').classList.toggle('go', n >= 2);
    }
  };

  /* 11 微信群:气泡跟拍往上冒 */
  (function () {
    // 粉丝群聊天(示例):每一层冒一组。'y' = 主角本人(头像用直播画面),'a' = 粉丝,'gift' = 福利卡
    var M = [
      [['y', '主角', '今晚 8 点老地方演出,来的扣 1'], ['a', '小鹿', '1!!'], ['a', '阿九', '1 带朋友来']],
      [['y', '主角', '昨晚那首新歌,副歌你们记住了没'], ['a', '本地的猫', '回家路上一直在哼']],
      [['gift', '主角', '🎫 福利 · 下周专场<br/><small>前 20 名送门票,再请大家喝饮料</small>']],
      [['y', '主角', '下一场,第一批观众就是你们'], ['a', 'Echo', '冲!']]
    ];
    function bubble(m) {
      var d = document.createElement('div');
      if (m[0] === 'aiw') { d.className = 'msg sys aiw'; d.innerHTML = '<div class="t">' + m[2] + '</div>'; }
      else if (m[0] === 'gift') d.className = 'msg', d.innerHTML = '<div class="a y"></div><div class="bd"><small>' + m[1] + '</small><div class="gift">' + m[2] + '</div></div>';
      else d.className = 'msg', d.innerHTML = '<div class="a ' + (m[0] === 'y' ? 'y' : '') + '" style="' + (m[0] === 'y' ? '' : 'background:hsl(' + (m[1].length * 47 % 360) + ',22%,62%)') + '">' + (m[0] === 'y' ? '' : m[1].slice(0, 1)) + '</div><div class="bd"><small>' + m[1] + '</small><div class="t">' + m[2] + '</div></div>';
      var l = $('#wxList'); l.appendChild(d);
      if (RM) d.style.animation = 'none';
    }
    hooks['p-private'] = {
      step: function (n, instant) {
        var l = $('#wxList'); l.innerHTML = '';
        if (n < 0) return;
        for (var s = 0; s < n; s++) M[s].forEach(bubble);
        var fns = [];
        (M[n] || []).forEach(function (m) { fns.push(function () { bubble(m); }); fns.push(function () {}); });
        if (instant) fns.forEach(function (f) { f(); }); else queue(fns);
      }
    };
  })();

  /* 12 岗位:图标飞成卡片,跟拍逐张翻面;单击也能翻 */
  $$('#p-team .flip').forEach(function (f) { f.addEventListener('click', function () { f.classList.toggle('turn'); }); });
  hooks['p-team'] = {
    step: function (n, instant) {
      $$('#homeIcons .ic').forEach(function (ic) { ic.classList.toggle('go', n >= 1); });
      var fs = $$('#p-team .flip');
      if (n < 2) { fs.forEach(function (f) { f.classList.remove('turn'); }); return; }
      var t = fs.map(function (f) { return function () { f.classList.add('turn'); }; });
      if (instant) t.forEach(function (x) { x(); }); else queue(t);
    }
  };

  /* 13 成本:计算器。总额读 #p-cost 的 data-money,按键顺序读 data-keys(和左边卡片的数字对上) */
  (function () {
    var costSl = $('#p-cost'), MONEY = +costSl.dataset.money || 0, MKEYS = (costSl.dataset.keys || '').split('');
    function show(lbl, val, keys) {
      $('#calcLbl').textContent = lbl; $('#calcVal').textContent = val;
      var ks = $$('#calcKeys i');
      (keys || []).forEach(function (k, j) { var el = ks.filter(function (x) { return x.textContent === k; })[0]; if (el) setTimeout(function () { el.classList.add('hit'); setTimeout(function () { el.classList.remove('hit'); }, 160); }, j * 140); });
    }
    function count(to, fmt, dur) {
      var el = $('#calcVal'), t0 = performance.now();
      if (RM || !dur) { el.textContent = fmt(to); return; }
      (function f(now) { var k = Math.min(1, (now - t0) / dur); el.textContent = fmt(to * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(f); })(t0);
    }
    hooks['p-cost'] = {
      step: function (n, instant) {
        var ppl = $('#people'), g = $('#gauge');
        ppl.classList.toggle('cut', false); g.classList.toggle('go', false);
        if (n <= 0) { show('钱 · 30 天上限', '¥0', MKEYS); count(MONEY, function (v) { return '¥' + Math.round(v).toLocaleString('en-US'); }, instant ? 0 : 1600); }
        else if (n === 1) { show('人 · 传统 8 人 → 我们 + AI', '8', ['8', '−', '5', '.', '5', '=']); setTimeout(function () { $('#calcVal').textContent = '2.5'; ppl.classList.add('cut'); }, instant ? 0 : 1000); }
        else { show('时间 · 主角额外耗时', '≈ 0', ['AC', '0']); ppl.classList.add('cut'); setTimeout(function () { g.classList.add('go'); }, instant ? 0 : 200); }
      }
    };
  })();

  /* 14 法务:安全检查逐个打勾 */
  hooks['p-law'] = {
    step: function (n, instant) {
      $$('[data-for="p-law"] .alert').forEach(function (a) {
        var on = +a.dataset.i <= n;
        a.classList.toggle('on', on);
        a.classList.remove('ok');
        if (on) { if (instant || +a.dataset.i < n) a.classList.add('ok'); else queue([function () {}, function () { a.classList.add('ok'); }]); }
      });
    }
  };

  /* 15 回本线:手机里拖滑杆,外面的图实时变 */
  (function () {
    var ins = $$('[data-for="p-floor"] input'), chart = $('#beChart');
    var cols = '';
    for (var i = 0; i < 10; i++) cols += '<div class="col" style="left:' + (i * 34 + 6) + 'px;height:0"></div>';
    chart.innerHTML = cols + '<div class="line"><span></span></div><div class="ax"><span>上座 10%</span><span>50%</span><span>满座 100%</span></div>';
    function calc() {
      var v = ins.map(function (i) { return +i.value; });
      ins.forEach(function (i) { $('#' + i.id + 'V').textContent = (i.dataset.pre || '') + i.value + (i.dataset.suf || ''); });
      var total = v[0] * v[1] * v[2] / 10000, perShow = v[1] * v[2], cover = perShow / v[3], need = Math.ceil(v[3] / v[2]);
      $('#fTot').textContent = '¥' + total.toFixed(1) + ' 万';
      var cv = $('#fCov'); cv.textContent = '单场票房覆盖成本 ' + cover.toFixed(1) + ' 倍'; cv.style.color = cover >= 1 ? 'var(--green-ink)' : 'var(--red)';
      var maxV = Math.max(perShow, v[3]) * 1.1, H = 170;
      $$('.col', chart).forEach(function (c, k) { var rev = perShow * (k + 1) / 10; c.style.height = (rev / maxV * H) + 'px'; c.classList.toggle('ok', rev >= v[3]); });
      var ln = $('.line', chart); ln.style.bottom = (24 + v[3] / maxV * H) + 'px';
      $('span', ln).textContent = '成本线 ¥' + v[3].toLocaleString('en-US');
      $('#fNeed').innerHTML = '回本线<b class="num">' + need + ' 张</b>每场卖到这么多就不亏';
      $('#beText').innerHTML = need <= v[1] ? '回本线:每场卖出 <span style="color:var(--green-ink)">' + need + ' 张</span>就不亏(绿色 = 已回本)' : '回本线:每场要卖 ' + need + ' 张,超过场地人数,得调票价或成本';
    }
    ins.forEach(function (i) { i.addEventListener('input', calc); i.addEventListener('change', function () { i.blur(); }); });
    calc();
  })();

  /* 16 滚雪球:从手机屏幕里滚出来,一路变大 */
  (function () {
    var path = $('#snowPath'), ghost = $('#snowGhost'), ball = $('#snowBall');
    var d = '', N = 400;
    // 一圈一圈往右滚:每圈更大、更高
    for (var i = 0; i <= N; i++) {
      var t = i / N, a = Math.PI + t * 5 * Math.PI, r = 18 + t * 88;
      var x = 262 + t * 400 + Math.cos(a) * r, y = 470 - t * 110 + Math.sin(a) * r * .8;
      d += (i ? 'L' : 'M') + x.toFixed(1) + ' ' + y.toFixed(1);
    }
    path.setAttribute('d', d); ghost.setAttribute('d', d);
    var L = path.getTotalLength(), pos = 0, raf = 0;
    path.style.strokeDasharray = L; path.style.strokeDashoffset = L;
    function place(f) { var pt = path.getPointAtLength(L * f); ball.setAttribute('cx', pt.x); ball.setAttribute('cy', pt.y); ball.setAttribute('r', 8 + f * 62); path.style.strokeDashoffset = L * (1 - f); }
    function to(f, instant) {
      cancelAnimationFrame(raf);
      if (instant || RM) { pos = f; place(f); return; }
      var from = pos, t0 = performance.now();
      (function tk(now) { var k = Math.min(1, (now - t0) / 1600), e = k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; pos = from + (f - from) * e; place(pos); if (k < 1) raf = requestAnimationFrame(tk); })(t0);
    }
    place(0);
    hooks['p-snow'] = {
      step: function (n, instant) {
        to([0, .34, .67, 1, 1][Math.max(0, Math.min(4, n))] || 0, instant);
        var el = $('#snowNum');
        if (n >= 3 && !this.c) { this.c = true; if (instant || RM) el.textContent = '2000+'; else { var t0 = performance.now(); (function f(now) { var k = Math.min(1, (now - t0) / 1400); el.textContent = Math.round(2000 * (1 - Math.pow(1 - k, 4))) + (k >= 1 ? '+' : ''); if (k < 1) requestAnimationFrame(f); })(t0); } }
        if (n < 3) this.c = false;
      }
    };
  })();

  /* 17 营结束以后:每周表的柱子长出来 */
  hooks['p-after'] = { step: function (n) { $('#week').classList.toggle('go', n >= 0); } };

  /* 18 安可:首屏递手机的镜头倒着放,主角把手机收回去;退回到首屏第一帧时,大字和人像叠上来,和首屏开场一模一样。
     从视频结尾往回退;#hand 的 data-slow(时长比例)之后那段一帧一帧慢慢退,之前那段退得快 */
  (function () {
    var hand = $('#hand'), cv = $('#handCv'), g = cv.getContext('2d'), vid = null, run = 0, timer = 0;
    var SLOW = parseFloat(hand.dataset.slow) || 0.64, T_END = 0, T_SLOW = 0;
    function draw() { try { g.drawImage(vid, 0, 0, 1280, 720); } catch (e) {} }
    function reverse(instant) {
      var my = ++run;
      hand.classList.remove('done');
      vid = vid || document.createElement('video');
      vid.muted = true; vid.preload = 'auto'; vid.playsInline = true;
      if (!vid.getAttribute('src')) vid.src = '../hero-scroll.mp4';
      var t = 0, fast = instant || RM;
      function stepBack() {
        if (my !== run) return;
        draw();
        if (t <= 0) { hand.classList.add('done'); return; }
        // 收手机那一段(结尾 → data-slow 处)一帧一帧慢慢退;之后镜头拉远那段退得快一点
        t = Math.max(0, t - (t > T_SLOW ? 1 : 3) / 24);
        setTimeout(function () { if (my === run) vid.currentTime = t; }, 0);
      }
      vid.onseeked = stepBack;
      var startSeek = function () {
        T_END = Math.max(0, (vid.duration || 0) - 0.04); T_SLOW = T_END * SLOW;
        t = fast ? 0 : T_END; vid.currentTime = t;
      };
      if (vid.readyState >= 1) startSeek(); else vid.onloadedmetadata = startSeek;
    }
    hooks['p-credit'] = {
      enter: function (instant) {
        clearTimeout(timer);
        timer = setTimeout(function () { hand.classList.add('on'); reverse(instant); }, instant ? 0 : 700);
      },
      leave: function () { run++; clearTimeout(timer); hand.classList.remove('on', 'done'); }
    };
  })();

  /* ---------- 启动 ---------- */
  fit();
  useClock(BG, null);
  requestAnimationFrame(tick);
  // 地址 #5 直达第 5 页;#5.2 直达第 5 页第 2 层(验收截图用)
  var hm = (location.hash || '').match(/^#(\d+)(?:\.(\d+))?/);
  var start = hm ? +hm[1] : 0, startStep = hm && hm[2] ? +hm[2] : 0;
  var first = start > 0 && start <= slides.length ? start - 1 : 0;
  if (first === 0 && !RM && !/frame=static/.test(location.search)) {
    // 接首屏:手机还是主角在首屏最后递过来时那样横着、贴着镜头,再飞到画面中央立起来
    setPose('0 30 3.4 0 0 -90', 0);
    rig.style.opacity = 0;
    requestAnimationFrame(function () {
      rig.style.opacity = 1;
      go(0, 0);
      setPose(poseOf(slides[0], 0), 1.7);
    });
  } else go(first, Math.min(startStep, maxStep(slides[first])), true);
})();
