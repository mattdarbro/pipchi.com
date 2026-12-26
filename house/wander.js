/* Wander: small films, full screen, one after another in an order somebody chose.
   Swipe up (or press the down arrow) for the next, down for the one before, X to leave.
   A loop repeats. A story ends and waits. Every wander has an end.
   Without scripts each cover is an ordinary link to that film's own page.
   Everything is written to the page as text, never as HTML. */
(function () {
  'use strict';
  var doc = document;
  var data = doc.getElementById('wander-data');
  var box = doc.getElementById('wander');
  if (!data || !box) return;
  data = JSON.parse(data.textContent);
  var $ = function (sel) { return box.querySelector(sel); };
  var calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  var slide = $('.w-slide'), still = $('.w-still'), video = $('video');
  var bar = $('.w-bar i'), where = $('.w-where'), begin = $('.w-begin');
  var info = $('.w-info'), infoBtn = $('.w-btn-info'), end = $('.w-end');
  var key = null, order = [], at = 0, from = null, quietTimer, finished = false, pushed = false;

  var shuffle = function (a) {
    a = a.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  };
  // Get Lost: every story once, shuffled, with a loop to breathe after every second one.
  var lost = function () {
    var stories = shuffle(data.lost.filter(function (s) { return !data.pieces[s].loop; }));
    var loops = shuffle(data.lost.filter(function (s) { return data.pieces[s].loop; }));
    var out = [];
    stories.forEach(function (s, i) { out.push(s); if (i % 2 && loops.length) out.push(loops.shift()); });
    return out.concat(loops);
  };

  // The buttons fade while a film plays, and come back for any touch, key or movement.
  var wake = function () {
    box.classList.remove('quiet');
    clearTimeout(quietTimer);
    quietTimer = setTimeout(function () {
      if (!video.paused && info.hidden && end.hidden && !box.querySelector('button:focus-visible')) box.classList.add('quiet');
    }, 2800);
  };
  var play = function () {
    var p = video.play();
    if (p && p.catch) p.catch(function (e) { if (e && e.name === 'NotAllowedError') { begin.hidden = false; wake(); } });
  };
  var piece = function () { return data.pieces[order[at]]; };
  var text = function (sel, words) { $(sel).textContent = words; };

  // An arrow with nowhere to go is not shown. If it was the one in use, the keys still work.
  var arrow = function (sel, on) {
    var b = $(sel);
    if (!on && doc.activeElement === b) box.focus({ preventScroll: true });
    b.classList.toggle('gone', !on);
  };

  var fillInfo = function () {
    var p = piece(), home = p.home && data.wanders[p.home];
    text('.w-info h2', p.title); text('.w-meta', p.meta); text('.w-blurb', p.blurb);
    var follow = $('.w-follow');
    follow.hidden = !(home && p.home !== key && home.series);
    if (!follow.hidden) follow.textContent = 'Follow ' + home.title;
  };
  var showInfo = function (on) {
    info.hidden = !on; infoBtn.setAttribute('aria-expanded', String(on)); wake();
    if (on) $('.w-info-close').focus({ preventScroll: true });
  };

  var show = function (i, dir) {
    at = i; finished = false;
    var p = piece();
    end.hidden = true; begin.hidden = true; showInfo(false);
    video.pause();
    still.src = p.still; still.hidden = false; bar.style.width = '0';
    video.loop = !!p.loop; video.src = p.mp4; video.setAttribute('aria-label', p.title);
    where.textContent = data.wanders[key].title + ' · ' + (at + 1) + ' of ' + order.length;
    text('.w-now', p.title);
    arrow('.w-btn-prev', at > 0); arrow('.w-btn-next', at + 1 < order.length);
    fillInfo();
    slide.style.transition = 'none'; slide.style.transform = '';
    if (dir && !calm.matches) {
      slide.style.transform = 'translateY(' + dir * 100 + '%)';
      void slide.offsetHeight; // start from there
      slide.style.transition = 'transform .28s ease-out'; slide.style.transform = '';
    }
    play(); wake();
  };

  var showEnd = function (over) {
    finished = over; end.hidden = false; box.classList.remove('quiet');
    var nextOne = !over && data.pieces[order[at + 1]];
    text('.w-end h2', over ? (key === 'get-lost' ? "You've seen it all." : "That's the end of this one.") : 'Next: ' + nextOne.title);
    text('.w-end p', over ? 'Stay as long as the story lasts.' : 'Swipe up when you’re ready.');
    $('.w-end-next').hidden = over;
    $('.w-end-again').textContent = over ? (key === 'get-lost' ? 'Shuffle and go again' : 'Start again') : 'Watch again';
    var others = $('.w-others'); others.textContent = ''; others.hidden = !over;
    if (over) Object.keys(data.wanders).forEach(function (k) {
      if (k === key) return;
      var b = doc.createElement('button');
      b.type = 'button'; b.className = 'btn ghost small'; b.textContent = data.wanders[k].title;
      b.addEventListener('click', function () { data.wanders[k].page ? toPage(data.wanders[k].page) : start(k, 0); });
      others.appendChild(b);
    });
  };
  var next = function () {
    if (finished) return;
    if (at + 1 < order.length) show(at + 1, 1);
    else { video.pause(); showInfo(false); showEnd(true); }
  };
  var prev = function () {
    if (finished) { show(at, -1); return; }
    if (at > 0) show(at - 1, -1);
  };

  var start = function (k, i) {
    key = k; order = k === 'get-lost' ? lost() : data.wanders[k].items.slice();
    show(Math.min(i || 0, order.length - 1), 0);
  };
  var open = function (k, i, opener) {
    if (!data.wanders[k]) return;
    from = opener || null;
    box.hidden = false; doc.documentElement.classList.add('wandering');
    Array.prototype.forEach.call(doc.body.children, function (el) { if (el !== box) el.inert = true; });
    start(k, i);
    box.focus({ preventScroll: true });
  };
  var close = function () {
    if (box.hidden) return;
    video.pause(); video.removeAttribute('src'); video.load();
    clearTimeout(quietTimer);
    box.hidden = true; doc.documentElement.classList.remove('wandering');
    Array.prototype.forEach.call(doc.body.children, function (el) { el.inert = false; });
    if (from) from.focus({ preventScroll: true });
  };
  // The phone's own Back leaves the wander rather than the page.
  var leave = function () {
    if (pushed) history.back();
    else { history.replaceState(null, '', location.pathname); close(); }
  };
  // A series opens on its own page, where you pick the episode. The page we are on already may be the one.
  var here = location.pathname.replace(/\.html$/, '');
  var toPage = function (page) { page === here ? leave() : location.replace(page); };
  window.addEventListener('popstate', function () { pushed = false; close(); });

  doc.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('[data-wander]');
    if (!a || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
    e.preventDefault();
    history.pushState({ wander: 1 }, '', '#' + a.dataset.wander); pushed = true;
    open(a.dataset.wander, +a.dataset.at || 0, a);
  });

  video.addEventListener('playing', function () { still.hidden = true; begin.hidden = true; wake(); });
  video.addEventListener('pause', function () { box.classList.remove('quiet'); });
  video.addEventListener('timeupdate', function () {
    if (video.duration) bar.style.width = (video.currentTime / video.duration) * 100 + '%';
  });
  video.addEventListener('ended', function () { showInfo(false); showEnd(at + 1 >= order.length); });

  var toggle = function () { if (!end.hidden) return; video.paused ? play() : video.pause(); wake(); };
  $('.w-btn-close').addEventListener('click', leave);
  $('.w-btn-next').addEventListener('click', next);
  $('.w-btn-prev').addEventListener('click', prev);
  infoBtn.addEventListener('click', function () { showInfo(info.hidden); });
  $('.w-info-close').addEventListener('click', function () { showInfo(false); infoBtn.focus({ preventScroll: true }); });
  begin.addEventListener('click', play);
  $('.w-end-next').addEventListener('click', next);
  $('.w-end-again').addEventListener('click', function () { finished ? start(key, 0) : show(at, 0); });
  $('.w-end-leave').addEventListener('click', leave);
  $('.w-follow').addEventListener('click', function () {
    var slug = order[at], home = data.pieces[slug].home;
    start(home, data.wanders[home].items.indexOf(slug));
  });
  $('.w-sound').addEventListener('click', function () {
    video.muted = !video.muted;
    this.textContent = video.muted ? 'Turn the sound on' : 'Turn the sound off';
  });

  // One finger (or the mouse): the picture follows, then goes or settles back. A tap pauses.
  var y0 = null, dy = 0, area = $('.w-area');
  area.addEventListener('pointerdown', function (e) {
    if (e.button) return;
    y0 = e.clientY; dy = 0; slide.style.transition = 'none';
    try { area.setPointerCapture(e.pointerId); } catch (_) {}
  });
  area.addEventListener('pointermove', function (e) {
    if (y0 === null) { if (e.pointerType === 'mouse') wake(); return; }
    dy = e.clientY - y0;
    if (!calm.matches) slide.style.transform = 'translateY(' + (at === 0 && dy > 0 ? dy / 4 : dy) + 'px)';
  });
  var up = function (e) {
    if (y0 === null) return;
    y0 = null;
    var d = dy; dy = 0;
    slide.style.transition = 'transform .2s ease-out'; slide.style.transform = '';
    if (e.type === 'pointercancel') return;
    if (d < -60) next();
    else if (d > 60) prev();
    else if (Math.abs(d) < 10) {
      if (!info.hidden) showInfo(false);
      else if (box.classList.contains('quiet')) wake();
      else toggle();
    }
  };
  area.addEventListener('pointerup', up);
  area.addEventListener('pointercancel', up);

  // One turn of the wheel is one step, however long the trackpad keeps coasting.
  var wheelAt = 0;
  box.addEventListener('wheel', function (e) {
    if (e.target.closest('.w-info')) return;
    e.preventDefault();
    var now = Date.now(), fresh = now - wheelAt > 350; wheelAt = now;
    if (!fresh || Math.abs(e.deltaY) < 8) return;
    e.deltaY > 0 ? next() : prev();
  }, { passive: false });

  doc.addEventListener('keydown', function (e) {
    if (box.hidden || e.metaKey || e.ctrlKey || e.altKey) return;
    var onButton = e.target.closest && e.target.closest('button');
    if (e.key === 'Escape') { info.hidden ? leave() : showInfo(false); }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowRight') next();
    else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') prev();
    else if (e.key === ' ' && !onButton) toggle();
    else if (e.key === 'i') showInfo(info.hidden);
    else { wake(); return; }
    e.preventDefault(); wake();
  });

  // A shared link such as /theatre/wander#detours opens that wander. One to a series goes to its page.
  var asked = location.hash.slice(1), wanted = data.wanders[asked];
  if (wanted && wanted.page === here) history.replaceState(null, '', location.pathname);
  else if (wanted && wanted.page) toPage(wanted.page);
  else if (wanted) open(asked, 0, null);
})();
