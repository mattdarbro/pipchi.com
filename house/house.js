/* pipchi.com, version one. Three small things, no framework:
   1. the film player (one film, then the credits, then nothing),
   2. the trailer shelf (plays quietly while you browse),
   3. the Wireless (one programme at a time; nothing queues up behind it).
   Everything is written to the page as text, never as HTML. */
(function () {
  'use strict';
  var doc = document;
  doc.documentElement.classList.add('js');
  var calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  var $ = function (sel, root) { return (root || doc).querySelector(sel); };
  var clock = function (s) {
    s = Math.max(0, Math.floor(s || 0));
    var h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
    return (h ? h + ':' + (m < 10 ? '0' : '') : '') + m + ':' + (sec < 10 ? '0' : '') + sec;
  };
  var ICON = {
    play: 'M8 5.5v13l11-6.5z',
    pause: 'M6.5 5h4v14h-4zM13.5 5h4v14h-4z'
  };
  var setIcon = function (btn, name, label) {
    var p = $('path', btn); if (p) p.setAttribute('d', ICON[name]);
    if (label) btn.setAttribute('aria-label', label);
  };

  // YouTube's player script, loaded once and only when a page needs it.
  var ytReady;
  var youtube = function () {
    if (ytReady) return ytReady;
    ytReady = new Promise(function (resolve) {
      if (window.YT && window.YT.Player) return resolve(window.YT);
      var prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = function () { if (prev) prev(); resolve(window.YT); };
      var s = doc.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; doc.head.appendChild(s);
    });
    return ytReady;
  };

  /* ── 1. The film ───────────────────────────────────────────────────────── */
  var stage = $('.stage[data-film]');
  if (stage) (function () {
    var screen = $('.screen', stage), picture = $('.picture', stage), still = $('.still', stage);
    var begin = $('.begin', stage), curtain = $('.curtain', stage);
    var playBtn = $('.play', stage), reel = $('.reel', stage), time = $('.clock', stage);
    var soundBtn = $('.sound', stage), fullBtn = $('.full', stage), againBtn = $('.again', stage);
    var ending = $('.ending'), seeEnding = $('.see-ending');
    var total = +stage.dataset.seconds || 0;
    var film = null, started = false, ended = false, dragging = false;

    var showEnding = function (scroll) {
      if (!ending) return;
      ending.classList.remove('folded');
      if (seeEnding) seeEnding.parentNode.hidden = true;
      if (scroll) ending.scrollIntoView({ behavior: calm.matches ? 'auto' : 'smooth', block: 'start' });
    };
    var paint = function (now, dur) {
      dur = dur || total;
      if (!dragging) reel.value = dur ? Math.round((now / dur) * 1000) : 0;
      reel.style.setProperty('--played', (reel.value / 10) + '%');
      reel.setAttribute('aria-valuetext', clock(now) + ' of ' + clock(dur));
      time.textContent = clock(now) + ' / ' + clock(dur);
    };
    var onPlaying = function () {
      started = true; ended = false;
      still.hidden = true; begin.hidden = true; curtain.hidden = false;
      playBtn.hidden = false; againBtn.hidden = true;
      setIcon(playBtn, 'pause', 'Pause');
    };
    var onPaused = function () { setIcon(playBtn, 'play', 'Play'); };
    var onEnded = function () {
      ended = true;
      // The last frame gives way to the poster, so nothing else is offered on the screen.
      still.hidden = false; curtain.hidden = true;
      playBtn.hidden = true; againBtn.hidden = false;
      paint(total, total);
      if (doc.fullscreenElement && doc.exitFullscreen) doc.exitFullscreen();
      showEnding(true);
    };
    var hooks = { playing: onPlaying, paused: onPaused, ended: onEnded, tick: paint };

    var make = stage.dataset.mp4 ? fromFile : fromYouTube; // our own file wins
    make(stage, picture, hooks).then(function (f) {
      film = f;
      // One tap from the poster should be enough: try to begin straight away.
      // Browsers that insist on a tap leave the big button where it is.
      film.play();
    });

    var toggle = function () {
      if (!film) return;
      if (ended) { film.seek(0); film.play(); return; }
      film.isPlaying() ? film.pause() : film.play();
    };
    begin.addEventListener('click', function () {
      if (!film) return;
      film.play();
      // Some phones only let the film start from a tap on the picture itself:
      // if ours did not take, step aside and let that tap through.
      setTimeout(function () { if (!started) { begin.hidden = true; still.hidden = true; } }, 1500);
    });
    curtain.addEventListener('click', toggle);
    playBtn.addEventListener('click', toggle);
    againBtn.addEventListener('click', function () { if (film) { film.seek(0); film.play(); stage.scrollIntoView({ block: 'center' }); } });
    reel.addEventListener('input', function () { dragging = true; reel.style.setProperty('--played', (reel.value / 10) + '%'); });
    reel.addEventListener('change', function () {
      dragging = false;
      if (film) film.seek((reel.value / 1000) * (film.duration() || total));
    });
    soundBtn.addEventListener('click', function () {
      if (!film) return;
      var quiet = !film.muted(); film.mute(quiet);
      soundBtn.setAttribute('aria-pressed', String(quiet));
      soundBtn.setAttribute('aria-label', quiet ? 'Turn the sound on' : 'Turn the sound off');
      soundBtn.style.opacity = quiet ? '.45' : '';
    });
    if (stage.requestFullscreen) {
      fullBtn.addEventListener('click', function () {
        doc.fullscreenElement ? doc.exitFullscreen() : stage.requestFullscreen();
      });
    } else if (stage.dataset.mp4) {
      fullBtn.addEventListener('click', function () { var v = $('video', picture); if (v && v.webkitEnterFullscreen) v.webkitEnterFullscreen(); });
    } else {
      fullBtn.hidden = true; // a phone without full screen: turn it sideways instead
    }
    var wordsBtn = $('.words', stage);
    if (wordsBtn) wordsBtn.addEventListener('click', function () {
      var v = $('video', picture), t = v && v.textTracks && v.textTracks[0]; if (!t) return;
      var on = t.mode !== 'showing'; t.mode = on ? 'showing' : 'hidden';
      wordsBtn.setAttribute('aria-pressed', String(on));
      wordsBtn.setAttribute('aria-label', on ? 'Turn the captions off' : 'Turn the captions on');
      wordsBtn.style.opacity = on ? '' : '.45';
    });
    if (wordsBtn) wordsBtn.style.opacity = '.45';
    if (seeEnding) seeEnding.addEventListener('click', function () { showEnding(true); });
    if (location.hash === '#ending') showEnding(false);
    window.addEventListener('hashchange', function () { if (location.hash === '#ending') showEnding(false); });
    paint(0, total);
  })();

  function fromYouTube(stage, picture, on) {
    return youtube().then(function (YT) {
      return new Promise(function (resolve) {
        var holder = doc.createElement('div'); picture.appendChild(holder);
        var timer, player = new YT.Player(holder, {
          host: 'https://www.youtube-nocookie.com',
          videoId: stage.dataset.youtube,
          width: '100%', height: '100%',
          playerVars: { controls: 0, rel: 0, playsinline: 1, modestbranding: 1, iv_load_policy: 3, disablekb: 1, fs: 0 },
          events: {
            onReady: function () {
              var f = player.getIframe(); f.setAttribute('title', stage.dataset.title || 'The film'); f.setAttribute('tabindex', '-1');
              resolve({
                play: function () { player.playVideo(); },
                pause: function () { player.pauseVideo(); },
                seek: function (s) { player.seekTo(s, true); },
                duration: function () { return player.getDuration(); },
                isPlaying: function () { return player.getPlayerState() === 1; },
                muted: function () { return player.isMuted(); },
                mute: function (q) { q ? player.mute() : player.unMute(); }
              });
            },
            onStateChange: function (e) {
              clearInterval(timer);
              if (e.data === 1) {
                on.playing();
                timer = setInterval(function () { on.tick(player.getCurrentTime(), player.getDuration()); }, 500);
              } else if (e.data === 2) on.paused();
              else if (e.data === 0) on.ended();
            }
          }
        });
      });
    });
  }

  function fromFile(stage, picture, on) {
    var v = doc.createElement('video');
    v.playsInline = true; v.preload = 'metadata'; v.src = stage.dataset.mp4;
    v.setAttribute('aria-label', stage.dataset.title || 'The film');
    if (stage.dataset.captions) {
      // Captions sit ready and stay off until the button asks for them.
      var t = doc.createElement('track');
      t.kind = 'captions'; t.srclang = 'en'; t.label = 'English'; t.src = stage.dataset.captions;
      v.appendChild(t);
      t.addEventListener('load', function () { if (t.track.mode !== 'showing') t.track.mode = 'hidden'; });
      t.track.mode = 'hidden';
    }
    picture.appendChild(v);
    v.addEventListener('playing', on.playing);
    v.addEventListener('pause', function () { if (!v.ended) on.paused(); });
    v.addEventListener('ended', on.ended);
    v.addEventListener('timeupdate', function () { on.tick(v.currentTime, v.duration); });
    return Promise.resolve({
      play: function () { var p = v.play(); if (p && p.catch) p.catch(function () {}); },
      pause: function () { v.pause(); },
      seek: function (s) { v.currentTime = s; },
      duration: function () { return v.duration; },
      isPlaying: function () { return !v.paused && !v.ended; },
      muted: function () { return v.muted; },
      mute: function (q) { v.muted = q; }
    });
  }

  /* ── 2. The trailer shelf ──────────────────────────────────────────────── */
  var trailer = $('.trailer[data-youtube], .trailer[data-mp4]');
  if (trailer) (function () {
    var soundBtn = $('.trailer-sound'), quiet = $('.quiet span', trailer), still = $('img', trailer);
    var player = null, wanted = false, loud = false, seen = false;
    var saving = navigator.connection && navigator.connection.saveData;
    var say = function () {
      quiet.textContent = !wanted ? 'Trailer' : (loud ? 'Playing' : 'Playing quietly');
      soundBtn.textContent = loud ? 'Turn the sound off' : (wanted ? 'Turn the sound on' : 'Play the trailer');
    };
    var start = function () {
      wanted = true; say();
      if (player) { player.playVideo(); return; }
      if (trailer.dataset.mp4) {
        // Our own file: a plain video, dressed in the same few verbs the YouTube player has.
        var v = doc.createElement('video');
        v.muted = !loud; v.loop = true; v.playsInline = true; v.preload = 'metadata'; v.src = trailer.dataset.mp4;
        v.setAttribute('aria-hidden', 'true'); v.setAttribute('tabindex', '-1');
        v.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;object-fit:cover';
        trailer.insertBefore(v, trailer.firstChild);
        v.addEventListener('playing', function () { still.hidden = true; });
        player = {
          playVideo: function () { var p = v.play(); if (p && p.catch) p.catch(function () {}); },
          pauseVideo: function () { v.pause(); },
          mute: function () { v.muted = true; },
          unMute: function () { v.muted = false; }
        };
        player.playVideo();
        return;
      }
      youtube().then(function (YT) {
        var holder = doc.createElement('div'); trailer.insertBefore(holder, trailer.firstChild);
        var id = trailer.dataset.youtube;
        player = new YT.Player(holder, {
          host: 'https://www.youtube-nocookie.com', videoId: id, width: '100%', height: '100%',
          playerVars: { controls: 0, rel: 0, playsinline: 1, mute: 1, autoplay: 1, loop: 1, playlist: id, modestbranding: 1, iv_load_policy: 3, disablekb: 1, fs: 0 },
          events: {
            onReady: function () {
              var f = player.getIframe(); f.setAttribute('title', 'Trailer'); f.setAttribute('tabindex', '-1'); f.setAttribute('aria-hidden', 'true');
              if (loud) player.unMute(); else player.mute();
              if (seen) player.playVideo();
            },
            onStateChange: function (e) { if (e.data === 1) still.hidden = true; }
          }
        });
      });
    };
    soundBtn.addEventListener('click', function () {
      if (!wanted) { start(); return; }
      loud = !loud; say();
      if (player && player.unMute) { loud ? player.unMute() : player.mute(); player.playVideo(); }
    });
    // It only plays while it is on screen, and never by itself for anyone who asked for less motion.
    var auto = !calm.matches && !saving;
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        seen = entries[0].isIntersecting;
        if (seen && auto && !wanted) start();
        else if (player && player.playVideo && wanted) { seen ? player.playVideo() : player.pauseVideo(); }
      }, { threshold: 0.4 }).observe(trailer);
    }
    calm.addEventListener && calm.addEventListener('change', function () {
      auto = !calm.matches && !saving;
      if (calm.matches && player && player.pauseVideo && !loud) { player.pauseVideo(); wanted = false; still.hidden = false; say(); }
    });
    say();
  })();

  /* ── 3. The Wireless ───────────────────────────────────────────────────── */
  var wireless = $('#wireless-data');
  if (wireless) (function () {
    var data; try { data = JSON.parse(wireless.textContent); } catch (e) { return; }
    var audio = new Audio(); audio.preload = 'none';
    var bar = $('.playing'), barArt = $('img', bar), barName = $('.what b', bar), barFill = $('.bar i', bar), barBtn = $('.round', bar);
    var set = $('.set'), setBtn = $('.round', set), setName = $('.now b', set), setLine = $('.now span', set);
    var needle = $('.dial i', set), dial = $('.dial input', set), ends = $('.ends', set);
    var current = null, buttons = [];
    var el = function (tag, cls, text) { var e = doc.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
    var svg = function (name) {
      var s = doc.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = doc.createElementNS(s.namespaceURI, 'path');
      s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('width', '20'); s.setAttribute('height', '20'); s.setAttribute('aria-hidden', 'true');
      p.setAttribute('d', ICON[name]); p.setAttribute('fill', 'currentColor'); s.appendChild(p); return s;
    };
    var mins = function (d) {
      var parts = String(d || '').split(':').map(Number); if (parts.some(isNaN) || !parts.length) return '';
      var s = parts.reduce(function (a, b) { return a * 60 + b; }, 0);
      return Math.round(s / 60) + ' minutes';
    };

    var refresh = function () {
      var on = current && !audio.paused;
      [barBtn, setBtn].forEach(function (b) { setIcon(b, on ? 'pause' : 'play', on ? 'Pause' : 'Play'); });
      buttons.forEach(function (b) {
        var mine = current && b.ep === current, playing = mine && on;
        b.node.setAttribute('aria-pressed', String(!!mine));
        if (b.icon) setIcon(b.node, playing ? 'pause' : 'play');
        b.node.setAttribute('aria-label', (playing ? 'Pause ' : 'Play ') + b.ep.title);
      });
    };
    var cue = function (ep) {
      current = ep;
      setName.textContent = ep.title;
      setLine.textContent = [ep.show, ep.n ? 'Episode ' + ep.n : '', ep.teaser].filter(Boolean).join(' · ');
      barName.textContent = ep.show + (ep.n ? ' · Episode ' + ep.n : '') + ' · ' + ep.title;
      barArt.src = ep.art || data.fallbackArt; barArt.alt = '';
      ends.lastElementChild.textContent = mins(ep.duration);
      needle.style.left = '0%'; barFill.style.width = '0%'; dial.value = 0;
    };
    var play = function (ep) {
      if (ep !== current || !audio.src) { cue(ep); audio.src = ep.audio; }
      bar.hidden = false;
      var p = audio.play(); if (p && p.catch) p.catch(function () {});
    };
    var press = function (ep) { (current === ep && !audio.paused) ? audio.pause() : play(ep); };
    ['play', 'pause', 'ended'].forEach(function (n) { audio.addEventListener(n, refresh); });
    // When it ends, it ends. Nothing starts by itself afterwards.
    audio.addEventListener('timeupdate', function () {
      var f = audio.duration ? audio.currentTime / audio.duration : 0;
      needle.style.left = (f * 100) + '%'; barFill.style.width = (f * 100) + '%';
      if (doc.activeElement !== dial) dial.value = Math.round(f * 1000);
      dial.setAttribute('aria-valuetext', clock(audio.currentTime) + ' of ' + clock(audio.duration));
      ends.firstElementChild.textContent = audio.paused ? 'Paused' : 'On the air';
    });
    dial.addEventListener('change', function () { if (audio.duration) audio.currentTime = (dial.value / 1000) * audio.duration; });
    barBtn.addEventListener('click', function () { if (current) press(current); });
    setBtn.addEventListener('click', function () { if (current) press(current); });

    var tile = function (ep) {
      var b = el('button', 'poster'); b.type = 'button';
      var art = el('span', 'art'), img = el('img'); img.src = ep.art || data.fallbackArt; img.alt = ''; img.loading = 'lazy';
      art.appendChild(img);
      b.appendChild(art); b.appendChild(el('span', 'name', ep.title));
      b.appendChild(el('span', 'meta', [ep.n ? 'Episode ' + ep.n : 'Radio drama', mins(ep.duration)].filter(Boolean).join(' · ')));
      b.addEventListener('click', function () { press(ep); });
      buttons.push({ node: b, ep: ep }); return b;
    };
    var row = function (ep) {
      var li = el('li'), b = el('button', 'round'); b.type = 'button'; b.appendChild(svg('play'));
      b.addEventListener('click', function () { press(ep); });
      var what = el('span', 'what'); what.appendChild(el('b', '', ep.title));
      what.appendChild(el('span', '', ['Episode ' + ep.n, mins(ep.duration)].filter(Boolean).join(' · ')));
      li.appendChild(b); li.appendChild(what);
      buttons.push({ node: b, ep: ep, icon: true }); return li;
    };

    var render = function (d) {
      buttons = [];
      var dramas = $('#drama-wall'), allBtn = $('#drama-all'), list = $('#podcast-rows');
      var chester = (d.chester || []).slice().sort(function (a, b) { return a.n - b.n; });
      var tma = (d.tma || []).slice().sort(function (a, b) { return b.n - a.n; });
      var open = allBtn.getAttribute('aria-expanded') === 'true';
      dramas.textContent = '';
      (open ? chester : chester.slice(0, 5)).forEach(function (ep) { dramas.appendChild(tile(ep)); });
      allBtn.hidden = chester.length <= 5;
      allBtn.onclick = function () {
        allBtn.setAttribute('aria-expanded', String(!open));
        allBtn.textContent = open ? 'All the episodes, in order' : 'Just the first five';
        render(d);
      };
      list.textContent = '';
      tma.slice(0, 3).forEach(function (ep) { list.appendChild(row(ep)); });
      // Tonight's programme is the newest Mr. Chester, unless something is already on.
      if (!current || audio.paused) { var newest = chester[chester.length - 1] || tma[0]; if (newest && !audio.src) cue(newest); }
      refresh();
    };
    render(data);
    // The page was built with the episodes of the day; ask for any that came since.
    fetch('/api/feeds').then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
      if (d && d.shows && d.shows.chester && d.shows.chester.length >= (data.chester || []).length) {
        d.shows.fallbackArt = data.fallbackArt; data = d.shows; render(data);
      }
    }).catch(function () {});
  })();
  // ── The sign-up on the front door ─────────────────────────────────────────
  // Sends the address to /api/subscribe and says plainly what happened.
  document.querySelectorAll("form[data-signup]").forEach(function (form) {
    var said = form.querySelector(".said");
    var button = form.querySelector("button[type=submit]");
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var say = function (text, ok) { said.textContent = text; said.classList.toggle("no", !ok); };
      button.disabled = true;
      say("One moment.", true);
      fetch(form.action, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: form.elements.email.value, stagedoor: form.elements.stagedoor.value }),
      })
        .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, message: j && j.message }; }); })
        .then(function (r) {
          if (r.ok) { say("You're on the list. I'll write when a door opens.", true); form.reset(); }
          else say(r.message || "That didn't go through. Try again in a moment.", false);
        })
        .catch(function () { say("That didn't go through. Try again in a moment.", false); })
        .then(function () { button.disabled = false; });
    });
  });
})();
