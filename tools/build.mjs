/**
 * Builds the version-one pages from tools/catalogue.mjs and films/*.json:
 *
 *   /                     the front door (Pipchi Park)
 *   /theatre              Shows        /theatre/shorts   Shorts
 *   /theatre/maker        Maker        /watch/<slug>     one page per film
 *   /library              the books    /wireless         radio dramas, music, podcasts
 *
 * Run it from the repo:  node tools/build.mjs
 * It writes plain HTML files, which are committed; the site has no build step
 * when it deploys. The older rooms (/3580, /bellweather, /save-my-shorts,
 * /park and the rest) are not touched by this script.
 */
import { mkdir, writeFile, rm } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { films, shows, shorts, maker, books, desk, open, rooms } from "./catalogue.mjs";
import { buildFeeds } from "../api/feeds.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SITE = "https://www.pipchi.com";
const FONTS =
  "https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,400..700;1,9..144,400..700&family=DM+Sans:wght@400;500;700&family=Yellowtail&family=Lobster&display=swap";

const esc = (s = "") => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const bySlug = new Map(films.map((f) => [f.slug, f]));
const film = (slug) => {
  const f = bySlug.get(slug);
  if (!f) throw new Error(`No film called "${slug}" in the catalogue`);
  return f;
};
const still = (f) => f.still || `/images/house/films/${f.slug}.jpg`;
const runtime = (s) => (s < 90 ? `${s} seconds` : `${Math.round(s / 60)} minutes`);
const stamp = (s) => {
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
  return (h ? `${h}:${String(m).padStart(2, "0")}` : m) + ":" + String(x).padStart(2, "0");
};

// A "coming soon" card leaves by itself once the real thing is on a shelf:
// a film with the same title, or a series with the same title and an episode in it.
const same = (s = "") => String(s).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const arrived = new Set([
  ...films.map((f) => same(f.title)),
  ...shorts.series.filter((s) => s.items.length).map((s) => same(s.title)),
]);
const waiting = (items) => items.filter((it) => typeof it === "string" || !it.soon && !it.pill || !arrived.has(same(it.title)));
// Where the picture comes from. A file of our own wins; YouTube plays only when there is no file.
const playsFrom = (x) => (x.mp4 ? `data-mp4="${esc(x.mp4)}"` : `data-youtube="${esc(x.youtube)}"`);
const elsewhere = (x) => x.mp4 || `https://www.youtube.com/watch?v=${x.youtube}`;

// ── Small drawings ──────────────────────────────────────────────────────────
const icon = (d, { size = 20, fill = false, sw = 1.8 } = {}) =>
  fill
    ? `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="currentColor"><path d="${d}"/></svg>`
    : `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;
const I = {
  play: "M8 5.5v13l11-6.5z",
  back: "M15 5l-7 7 7 7",
  again: "M4 12a8 8 0 108-8H7M10 1L7 4l3 3",
  sound: "M4 9v6h4l5 4V5L8 9H4zM16.5 9a4 4 0 010 6M19 6.5a8 8 0 010 11",
  quiet: "M4 9v6h4l5 4V5L8 9H4zM17 9l5 6M22 9l-5 6",
  full: "M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5",
  take: "M12 4v11M7 11l5 5 5-5M5 20h14",
  film: "M5 5h14a2 2 0 012 2v10a2 2 0 01-2 2H5a2 2 0 01-2-2V7a2 2 0 012-2zM7 5v14M17 5v14M3 9h4M3 15h4M17 9h4M17 15h4",
  book: "M12 6c-2-1.5-5-2-8-1.5v13c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5v-13c-3-.5-6 0-8 1.5zM12 6v13",
  radio: "M5 8h14a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2v-8a2 2 0 012-2zM11 14a2.5 2.5 0 11-5 0 2.5 2.5 0 015 0zM14 12h4M14 16h4M7 8l9-5",
  compass: "M21 12a9 9 0 11-18 0 9 9 0 0118 0zM15.5 8.5l-2 5-5 2 2-5z",
  words: "M5 5h14a2 2 0 012 2v10a2 2 0 01-2 2H5a2 2 0 01-2-2V7a2 2 0 012-2zM7 11h4M13 11h4M7 15h7",
};

// ── The frame every page shares ─────────────────────────────────────────────
const head = ({ title, description, path, image = "/images/house/bumper-park.jpg" }) => `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${SITE}${path}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:image" content="${SITE}${image}">
<meta property="og:url" content="${SITE}${path}">
<meta property="og:site_name" content="Pipchi">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#0E0E0F">
<link rel="icon" type="image/png" href="/images/house/logo.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="${FONTS.replace(/&/g, "&amp;")}">
<link rel="stylesheet" href="/house/house.css">
<script src="/house/house.js" defer></script>
</head>`;

const brand = `<a class="brand" href="/"><img src="/images/house/logo.png" alt="" width="44" height="44">Pipchi.com</a>`;
const PLACES = [["Theatre", "/theatre"], ["Library", "/library"], ["Wireless", "/wireless"], ["Park", "/"]];
const places = (here) =>
  `<nav class="places" aria-label="Places">${PLACES.map(([n, h]) => `<a href="${h}"${n === here ? ' aria-current="page"' : ""}>${n}</a>`).join("")}</nav>`;
const MOODS = [["Shows", "settle in", "/theatre"], ["Shorts", "got a minute", "/theatre/shorts"], ["Maker", "see how it's made", "/theatre/maker"]];
const moods = (here) =>
  `<nav class="moods" aria-label="What do you feel like?">${MOODS.map(([n, s, h]) => `<a href="${h}"${n === here ? ' aria-current="page"' : ""}><b>${n}</b><span>${s}</span></a>`).join("")}</nav>`;

const marquee = ({ kicker, title, motto, lede, image, alt }) => `
<section class="marquee">
<div>
<p class="kicker">${kicker}</p>
<h1 class="title">${title}</h1>
${motto ? `<p class="motto">${motto}</p>` : ""}
<p class="lede">${lede}</p>
</div>
<img src="${image}" alt="${esc(alt)}" width="1280" height="720">
</section>`;

const thatsAll = ({ big, line, href, label }) => `
<section class="thats-all">
<p class="big">${big}</p>
<p>${line}</p>
<a class="btn ghost small" href="${href}">${label}</a>
</section>`;

const foot = `
<footer class="foot">
<span>Pipchi Productions. A one-person studio.</span>
<nav aria-label="The small print"><a href="/support">Apps and support</a><a href="/privacy">Privacy</a><a href="/terms">Terms</a></nav>
<span class="hand">Stay as long as the story lasts.</span>
</footer>`;

// ── Posters ─────────────────────────────────────────────────────────────────
function poster(item, { label, meta } = {}) {
  if (typeof item === "string") {
    const f = film(item);
    // A real poster carries its own title: nothing is lettered over it.
    const art = f.poster
      ? `<img src="${f.poster}" alt="${esc(f.title)}" loading="lazy">`
      : `<img src="${still(f)}" alt="" loading="lazy"><span class="lettering">${esc(label || f.title)}</span>`;
    return `<a class="poster" href="/watch/${f.slug}">
<span class="art">${art}</span>
<span class="name">${esc(f.title)}</span>
<span class="meta">${esc(meta || `${f.kind} · ${runtime(f.seconds)}`)}</span>
</a>`;
  }
  if (item.room) {
    return `<a class="poster" href="${item.room}">
<span class="art"><img src="${item.still}" alt="" loading="lazy"><span class="lettering">${esc(item.title)}</span></span>
<span class="name">${esc(item.title)}</span>
<span class="meta">${esc(item.kind)}</span>
</a>`;
  }
  // Not out yet: an outline, no color, and nowhere to tap.
  return `<div class="poster soon">
<span class="art"><span class="pill">${esc(item.pill || "Coming soon")}</span><span class="lettering">${esc(item.title)}</span></span>
<span class="name">${esc(item.title)}</span>
<span class="meta">${esc(item.kind)}</span>
</div>`;
}
// An empty shelf stays up, with its heading, so it is plain what is still to come.
const wall = (items, cls = "", opts = () => ({})) =>
  !waiting(items).length
    ? `<p class="empty-shelf">Nothing on this shelf yet.</p>`
    : `<div class="wall ${cls}">\n${waiting(items).map((it, i) => poster(it, opts(it, i))).join("\n")}\n</div>`;

// ── The front door ──────────────────────────────────────────────────────────
function frontDoor() {
  // An open door is a link. A closed one is a plain card that says "Coming soon".
  const sign = ({ id, href, glyph, name, what, go, addr, isOpen }) =>
    isOpen
      ? `<a class="sign"${id ? ` id="${id}"` : ""} href="${href}">
<span class="lamp" aria-hidden="true" style="color:#0E0E0F">${icon(glyph, { size: 32, sw: 1.6 })}</span>
<span class="words">
<span class="name" role="heading" aria-level="3">${name}</span>
<span class="what">${what}</span>
<span class="go">${go}</span>
${addr ? `<span class="addr">${addr}</span>` : ""}
</span>
</a>`
      : `<div class="sign soon"${id ? ` id="${id}"` : ""}>
<span class="lamp" aria-hidden="true">${icon(glyph, { size: 32, sw: 1.6 })}</span>
<span class="words">
<span class="name" role="heading" aria-level="3">${name}</span>
<span class="what">${what}</span>
<span class="pill">Coming soon</span>
</span>
</div>`;
  const anyOpen = open.theatre || open.library || open.wireless;
  const allOpen = open.theatre && open.library && open.wireless && open.rides;
  const nav = [open.theatre && `<a href="/theatre">The Theatre</a>`, open.library && `<a href="/library">The Library</a>`, open.wireless && `<a href="/wireless">The Wireless</a>`].filter(Boolean).join("");
  const outside = (h) => (/^https?:/.test(h) ? ' rel="noopener"' : "");
  return `${head({
    title: "Pipchi Park: strange and beautiful worlds",
    description: "Step inside. Every corner of the park opens on a world we made, and every visit has an ending.",
    path: "/",
  })}
<body>
<header class="top bare">
${brand}
${nav ? `<nav class="places" aria-label="Places in the park">${nav}</nav>` : ""}
</header>
<main>
<section class="marquee door">
<div>
<p class="kicker">Pipchi Productions presents</p>
<h1 class="title">Pipchi Park</h1>
<p class="motto">Strange And Beautiful Worlds</p>
<p class="lede">${allOpen ? "Step inside. Every corner of the park opens on a world we made, and every visit has an ending." : "A small park of worlds we made: films, books, radio dramas and songs. The doors are going up one at a time."}</p>
<div class="btns">
${allOpen ? `<a class="btn" href="#places">Come in</a>` : `<a class="btn" href="#letter">Tell me when a door opens</a>`}
${open.theatre ? `<a class="btn ghost" href="/theatre" style="border-color:#F3F1EC">Straight to the theatre</a>` : `<a class="btn ghost" href="#open-now" style="border-color:#F3F1EC">See what's open now</a>`}
</div>
</div>
<img src="/images/house/bumper-park.jpg" alt="The Pipchi bumper: a city skyline with a heart, paintbrushes, gears, an atom, two cars on a ramp and glowing light bulbs" width="1280" height="720">
</section>

<section class="letter" id="letter" aria-labelledby="letter-h">
<div class="words">
<h2 id="letter-h">A note when a door opens</h2>
<p>Leave your email and I'll write when something new goes up. A short note from me, only then.</p>
</div>
<form class="signup" action="/api/subscribe" method="post" data-signup>
<label for="signup-email">Your email</label>
<div class="line">
<input id="signup-email" type="email" name="email" autocomplete="email" inputmode="email" placeholder="you@example.com" required>
<button type="submit" class="btn">Put me on the list</button>
</div>
<p class="stagedoor" aria-hidden="true"><label>Leave this one empty <input type="text" name="stagedoor" tabindex="-1" autocomplete="off"></label></p>
<p class="said" role="status" aria-live="polite"></p>
<p class="small">Only used for these notes. <a href="/privacy">Privacy</a></p>
</form>
</section>

<section class="where" id="places">
<div class="where-head">
<h2>${allOpen ? "Where to tonight?" : "What's going up"}</h2>
<p>${allOpen ? "Pick the kind of evening you feel like. Each one leads somewhere finished." : anyOpen ? "Some doors are open. The rest are still being built." : "Four doors, still being built. Each one will lead somewhere finished."}</p>
</div>
<div class="signs" id="rooms">
${sign({ id: "watch", href: "/theatre", glyph: I.film, name: "The Theatre", what: "Short films and music videos, hung up as posters. Pick one and the lights go down.", go: "Take a seat", isOpen: open.theatre })}
${sign({ id: "books", href: "/library", glyph: I.book, name: "The Library", what: "The books we wrote: Mr. Chester, Bellweather, Admit It. Finished, printed and ready to go home with you.", go: "Browse the shelves", isOpen: open.library })}
${sign({ href: "/wireless", glyph: I.radio, name: "The Wireless", what: "Radio dramas, music and podcasts. Close your eyes and let the sound do the pictures.", go: "Tune in", isOpen: open.wireless })}
${sign({ href: "https://park.pipchi.com", glyph: I.compass, name: "The Rides", what: "Stroll or ride through the worlds: Dr Boffin's Gallery, Victorian Lo-fi, the Italian Postcard, the Brazilian Diorama.", go: "Walk the park", addr: "park.pipchi.com", isOpen: open.rides })}
</div>
</section>

<section class="open-now" id="open-now">
<div class="where-head">
<h2>Open now</h2>
<p>These rooms are already up. Each is a small world with its own look.</p>
</div>
<ul class="rows">
${rooms.map((r) => `<li>
<span class="what"><b>${esc(r.title)}</b><span>${esc(r.line)}</span></span>
<a href="${r.href}">${esc(r.go)}</a>
</li>`).join("\n")}
</ul>
${open.library ? "" : `<div class="where-head sub">
<h3>Books on the shelf</h3>
</div>
<ul class="rows">
${books.map((k) => `<li>
<span class="what"><b>${esc(k.title)}</b><span>${esc(k.line.replace(/ · goes with the film Bellweather/, ""))}</span></span>
<span class="ways">${k.links.map(([n, h]) => `<a href="${h}"${outside(h)}>${esc(n)}</a>`).join("")}</span>
</li>`).join("\n")}
</ul>`}
</section>
</main>
${foot}
</body>
</html>
`;
}

// ── The Theatre: three tabs by mood ─────────────────────────────────────────
const theatreTop = (tab) => `<header class="top">
${brand}
${moods(tab)}
${places("Theatre")}
</header>`;

function showsPage() {
  const t = shows.trailer;
  return `${head({
    title: "Tonight at Pipchi: the Theatre",
    description: "Pick a poster and the lights go down. One tap, and the film begins.",
    path: "/theatre",
    image: "/images/house/bumper-theatre.jpg",
  })}
<body>
${theatreTop("Shows")}
<main>
${marquee({
    kicker: "Pipchi Productions presents",
    title: "Tonight at Pipchi",
    motto: "Strange And Beautiful Worlds",
    lede: "Pick a poster and the lights go down. One tap, and the film begins.",
    image: "/images/house/bumper-theatre.jpg",
    alt: "The Pipchi bumper: a light bulb, a gear, a rocket and a heart over a city skyline, with rays of light behind",
  })}

<section class="shelf">
<h2>Now showing</h2>
${wall(shows.nowShowing)}
</section>

${t ? `<section class="band" aria-label="Trailer">
<div class="two">
<div class="trailer${t.tall ? " tall" : ""}" ${playsFrom(t)}>
<img src="${t.still}" alt="A still from the trailer for ${esc(t.title)}" loading="lazy">
<span class="quiet">${icon(I.quiet, { size: 18 })}<span>Trailer</span></span>
</div>
<div class="words">
<p class="kicker">A trailer, while you browse</p>
<h2>${esc(t.title)}</h2>
<p>${esc(t.blurb)}</p>
${t.when ? `<p class="when">${esc(t.when)}</p>` : ""}
<div class="btns" style="margin-top:6px">
${t.film ? `<a class="btn" href="/watch/${t.film}">Watch the film</a>` : ""}
<button type="button" class="btn ghost trailer-sound">Play the trailer</button>
</div>
<noscript><p class="when"><a href="${esc(elsewhere(t))}">Watch the trailer</a></p></noscript>
</div>
</div>
</section>` : ""}

<section class="shelf after-band">
<div class="shelf-head"><div>
<h2>Thursday Night Videos</h2>
<p>Music videos. A song, a picture, and you're out in four minutes.</p>
</div></div>
${wall(shows.thursday)}
</section>
${thatsAll({ big: "That's tonight's programme.", line: "Nothing more to scroll. Pick a poster, or wander back out to the Park.", href: "/", label: "Back to the Park" })}
</main>
${foot}
</body>
</html>
`;
}

function shortsPage() {
  const soon = waiting(shorts.soon);
  const series = shorts.series
    .filter((s) => s.items.length)
    .map(
      (s) => `<section class="shelf">
<div class="shelf-head"><div>
<h2>${esc(s.title)}</h2>
<p>${esc(s.line)}</p>
</div>
${s.all ? `<a class="more" href="${s.all.href}">${esc(s.all.label)}</a>` : ""}
</div>
${wall(s.items, "tall", (it, i) => ({ label: s.labels?.[i] || `Episode ${i + 1}`, meta: runtime(film(it).seconds) }))}
</section>`,
    )
    .join("\n");
  return `${head({
    title: "Got a minute? Shorts at the Pipchi Theatre",
    description: "Small stories, one at a time. Each short plays, ends, and hands you back your evening.",
    path: "/theatre/shorts",
    image: "/images/house/bumper-skyline.jpg",
  })}
<body>
${theatreTop("Shorts")}
<main>
${marquee({
    kicker: "Small stories, one at a time",
    title: "Got a minute?",
    lede: "Each short plays, ends, and hands you back your evening. Nothing starts by itself afterwards.",
    image: "/images/house/bumper-skyline.jpg",
    alt: "The Pipchi bumper: a city skyline in silhouette on a glowing screen",
  })}
${series}

<section class="shelf">
<div class="shelf-head"><div>
<h2>One-offs</h2>
<p>A whole story in the time it takes the kettle to boil.</p>
</div>
${shorts.oneOffsAll ? `<a class="more" href="${shorts.oneOffsAll.href}">${esc(shorts.oneOffsAll.label)}</a>` : ""}
</div>
${wall(shorts.oneOffs, "tall", (it) => ({ meta: runtime(film(it).seconds) }))}
</section>
${
  soon.length
    ? `
<section class="shelf" style="padding-bottom:72px">
<div class="shelf-head"><div>
<h2>Coming to the small screen</h2>
<p>Not ready yet. They get their color when they are.</p>
</div></div>
${wall(soon, "tall")}
</section>`
    : ""
}
${thatsAll({ big: "That's all the small ones.", line: "Got longer than a minute after all? The shows are next door.", href: "/theatre", label: "See the shows" })}
</main>
${foot}
</body>
</html>
`;
}

function makerPage() {
  return `${head({
    title: "Come see the workbench: Maker at the Pipchi Theatre",
    description: "Making-of films and plain explainers. How the pieces were built, told by the person who built them.",
    path: "/theatre/maker",
    image: "/images/house/bumper-maker.jpg",
  })}
<body>
${theatreTop("Maker")}
<main>
${marquee({
    kicker: "Step behind the screen",
    title: "Come see the workbench",
    lede: "Making-of films and plain explainers. How the pieces were built, told by the person who built them.",
    image: "/images/house/bumper-maker.jpg",
    alt: "The Pipchi bumper: a light bulb, paintbrushes, gears, an open book, a film camera and a heart under searchlights",
  })}

<section class="shelf">
<div class="shelf-head"><div>
<h2>Explainers</h2>
<p>One idea at a time, shown on the bench.</p>
</div></div>
${wall(maker.explainers, "wide", (it) => ({ label: " ", meta: runtime(film(it).seconds) }))}
</section>

<section class="shelf" style="padding-bottom:72px">
<div class="shelf-head"><div>
<h2>The making of</h2>
<p>Still on the bench. They go up when they're finished.</p>
</div></div>
${wall(maker.makingOf, "wide")}
</section>
${thatsAll({ big: "That's everything on the bench.", line: "Now go and see what it all turned into.", href: "/theatre", label: "See the shows" })}
</main>
${foot}
</body>
</html>
`;
}

// ── One film: the player, then the credits, then a clean ending ─────────────
function homeTab(f) {
  if (shorts.oneOffs.includes(f.slug) || shorts.series.some((s) => s.items.includes(f.slug))) return ["/theatre/shorts", "Back to the shorts"];
  if (maker.explainers.includes(f.slug) || maker.makingOf.includes(f.slug)) return ["/theatre/maker", "Back to the workbench"];
  return ["/theatre", "Back to the theatre"];
}

function filmPage(f) {
  const [backHref, backLabel] = homeTab(f);
  const source = playsFrom(f) + (f.mp4 && f.captions ? ` data-captions="${esc(f.captions)}"` : "");
  const credits = [["Made by", "Matt Darbro"], ...(f.credits || [])];
  const nxt = f.next ? film(f.next.slug) : null;
  const keepsakes = [
    f.note
      ? `<section class="note">
<h3>How this one was made</h3>
<p>${esc(f.note)}</p>
<p class="signed">Matt</p>
${f.makingOf ? `<a class="more" href="/watch/${f.makingOf}">Watch the making of ${esc(f.title)}</a>` : ""}
</section>`
      : "",
    f.souvenir
      ? `<section class="souvenir">
<h3>Something to take home</h3>
<div class="row">
${f.souvenir.image ? `<img src="${f.souvenir.image}" alt="" loading="lazy">` : ""}
<div>
<p>${esc(f.souvenir.text)}</p>
<a class="btn" href="${f.souvenir.href}">${icon(I.take, { size: 18, sw: 2 })}${esc(f.souvenir.cta)}</a>
</div>
</div>
<p class="small">${esc(f.souvenir.kind)}. One small thing, and it's yours.</p>
</section>`
      : "",
  ].filter(Boolean);

  return `${head({
    title: `${f.title}: a Pipchi production`,
    description: f.blurb,
    path: `/watch/${f.slug}`,
    image: f.card || still(f),
  })}
<body class="dark">
<header class="aisle">
<a href="${backHref}">${icon(I.back, { size: 18 })}${backLabel}</a>
<a class="home" href="/">Pipchi.com</a>
</header>

<main class="house-seat${f.tall ? " tall" : ""}">
<div class="stage" data-film ${source} data-seconds="${f.seconds}" data-title="${esc(f.title)}">
<div class="screen">
<div class="picture"></div>
<img class="still" src="${still(f)}" alt="">
<button type="button" class="curtain" hidden tabindex="-1" aria-hidden="true"></button>
<button type="button" class="begin" aria-label="Play ${esc(f.title)}"><span style="color:#0E0E0F">${icon(I.play, { size: 40, fill: true })}</span></button>
</div>
<div class="controls">
<button type="button" class="round solid play" aria-label="Play">${icon(I.play, { fill: true })}</button>
<button type="button" class="btn small again" hidden>${icon(I.again, { size: 18, sw: 2 })}Watch again</button>
<input class="reel" type="range" min="0" max="1000" value="0" aria-label="Where you are in the film">
<span class="clock">0:00 / ${stamp(f.seconds)}</span>
<button type="button" class="round sound" aria-label="Turn the sound off" aria-pressed="false">${icon(I.sound, { size: 22 })}</button>
${f.mp4 && f.captions ? `<button type="button" class="round words" aria-label="Turn the captions on" aria-pressed="false">${icon(I.words, { size: 22 })}</button>\n` : ""}<button type="button" class="round full" aria-label="Full screen">${icon(I.full, { size: 22 })}</button>
</div>
</div>
<noscript><p><a href="${esc(elsewhere(f))}">Watch ${esc(f.title)} here</a>. The player on this page needs scripts turned on.</p></noscript>

<div class="billing">
<div>
<p class="kicker">A Pipchi Production</p>
<h1>${esc(f.title)}</h1>
<p class="kind">${esc(f.kind)} · ${runtime(f.seconds)}</p>
</div>
<p class="needs-js">The credits and a word from the characters open when the film ends. <button type="button" class="see-ending">See the ending</button></p>
</div>
</main>

<div class="ending folded" id="ending">
<div class="paper">
<div class="col">

<section class="roll">
<p class="kicker">A Pipchi Production</p>
<h2>${esc(f.title)}</h2>
<p class="about">${esc(f.blurb)}</p>
<dl>
${credits.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join("\n")}
</dl>
</section>
${keepsakes.length ? `\n<div class="keepsakes">\n${keepsakes.join("\n")}\n</div>` : ""}
${
  f.comments?.length
    ? `
<section class="voices">
<h3>A word from the characters</h3>
<div>
${f.comments
  .map(
    (c) => `<article>
<blockquote>${esc(c.says)}</blockquote>
<div class="who"><i aria-hidden="true">${esc(c.who.replace(/^(Mr\.|Inspector|The|Dr\.?)\s+/i, "").replace(/^Ambrose\s+/, "")[0].toUpperCase())}</i><span><b>${esc(c.who)}</b>${esc(c.from)}</span></div>
</article>`,
  )
  .join("\n")}
</div>
</section>`
    : ""
}
${
  nxt
    ? `
<section class="one-more">
<a class="art" href="/watch/${nxt.slug}" tabindex="-1" aria-hidden="true"><img src="${nxt.poster || still(nxt)}" alt="" loading="lazy"></a>
<div>
<p class="kicker">${esc(f.next.by)} recommends, for next time</p>
<h3>${esc(nxt.title)}</h3>
<p>${esc(f.next.line)}</p>
<a class="btn ink" href="/watch/${nxt.slug}">Watch ${esc(nxt.title)}</a>
</div>
</section>`
    : ""
}

</div>
</div>

<section class="the-end">
<div class="card">
<img src="/images/house/bumper-skyline.jpg" alt="" loading="lazy">
<p>Thank you for coming</p>
<h2>The End</h2>
</div>
<p>That's the whole visit. Good night from Pipchi, and mind the step on your way out.</p>
<div class="btns">
<a class="btn ghost small" href="${backHref}">${backLabel}</a>
<a class="btn ghost small" href="/">Out through the Park</a>
</div>
</section>
</div>
</body>
</html>
`;
}

// ── The Library ─────────────────────────────────────────────────────────────
function libraryPage() {
  const outside = (h) => (h.startsWith("http") ? ' rel="noopener"' : "");
  return `${head({
    title: "The Library: the books we wrote",
    description: "A small shelf, and it is growing. Mr. Chester, Bellweather, Admit It: finished, printed and ready to go home with you.",
    path: "/library",
    image: "/images/house/bumper-library.jpg",
  })}
<body>
<header class="top">
${brand}
${places("Library")}
</header>
<main>
${marquee({
    kicker: "The books we wrote",
    title: "The Library",
    lede: "A small shelf, and it is growing. Find one you like the look of, then take the book home.",
    image: "/images/house/bumper-library.jpg",
    alt: "The Pipchi bumper: an open book among paintbrushes, gears, a light bulb, a film camera and a heart, with a city behind",
  })}

<section class="shelf">
<div class="shelf-head"><div>
<h2>On the shelf</h2>
<p>Finished, printed and ready to go home with you.</p>
</div></div>
<div class="wall">
${books
  .map(
    (b) => `<div class="book">
<a class="cover" href="${b.href}"${outside(b.href)}><img src="${b.cover}" alt="Cover of ${esc(b.title)}" loading="lazy"></a>
<span class="name">${esc(b.title)}</span>
<span class="meta">${esc(b.line)}</span>
<span class="links">${b.links.map(([n, h]) => `<a href="${h}"${outside(h)}>${esc(n)}</a>`).join("")}</span>
</div>`,
  )
  .join("\n")}
</div>
</section>

<section class="band" aria-label="The Mr. Chester Mysteries">
<div class="two">
<div class="series">
<img src="/images/house/books/table-seven.jpg" alt="Cover of Table Seven" loading="lazy">
<div class="words">
<p class="kicker">Start here</p>
<h2>The Mr. Chester Mysteries</h2>
<p>Mr. Chester counts the things nobody else bothers to count. His first case starts at the Golden Lotus, 1313 Race Street, Cincinnati.</p>
<div class="btns" style="margin-top:6px">
<a class="btn" href="https://www.amazon.com/dp/B0HMSDWM18" rel="noopener">Take it home</a>
<a class="btn ghost" href="https://books.apple.com/us/audiobook/table-seven/id6839667281" rel="noopener">Hear the audiobook</a>
</div>
<p class="when">Take it home opens Amazon. The audiobook is on Apple Books.</p>
</div>
</div>
<!-- CHAPTER ONE: when the opening lines of Table Seven are ready to share, they go in this panel
     (label "Chapter one", the paragraphs, then a "Turn the page" link). Until then it points at the radio dramas. -->
<div class="leaf">
<span class="label">Also on the Wireless</span>
<p>Every episode is one case, in three acts: Mr. Chester, the Golden Lotus, an abacus, and numbers that come out a little too clean.</p>
<a href="/wireless#dramas">Hear the radio dramas</a>
</div>
</div>
</section>

<section class="shelf after-band desk">
<div class="shelf-head"><div>
<h2>On the writing desk</h2>
<p>Not ready yet. They get their color when they are.</p>
</div></div>
<div class="wall">
${desk
  .map(
    (d) => `<div class="poster soon">
<span class="art"><span class="pill">Being written</span><span class="lettering">${esc(d.title)}</span></span>
<span class="name">${esc(d.title)}</span>
<span class="meta">${esc(d.line)}${d.href ? ` · <a href="${d.href}">Step inside</a>` : ""}</span>
</div>`,
  )
  .join("\n")}
</div>
</section>
${thatsAll({ big: "That's the whole shelf.", line: "Small for now, and every one of them finished. Pick a book, or wander back out to the Park.", href: "/", label: "Back to the Park" })}
</main>
${foot}
</body>
</html>
`;
}

// ── The Wireless ────────────────────────────────────────────────────────────
function wirelessPage(feeds) {
  const data = {
    chester: feeds.chester || [],
    tma: feeds.tma || [],
    fallbackArt: "/images/thirty-minutes-away/cover.jpg",
  };
  // Songs that also have a video in the Theatre. None at the moment; add slugs here as they come back.
  const songs = [].filter((s) => films.some((f) => f.slug === s)).map(film);
  const tab = (n, s, h) => `<a href="${h}"><b>${n}</b><span>${s}</span></a>`;
  return `${head({
    title: "The Wireless: radio dramas, music and podcasts",
    description: "Radio dramas, music and podcasts. Sound only, so the pictures are yours.",
    path: "/wireless",
    image: "/images/house/bumper-wireless.jpg",
  })}
<body class="wireless">
<header class="top">
${brand}
<nav class="moods" aria-label="What do you feel like hearing?">${tab("Radio dramas", "lights low", "#dramas")}${tab("Music", "albums and songs", "#music")}${tab("Podcasts", "good company", "#podcasts")}</nav>
${places("Wireless")}
</header>
<main>
${marquee({
    kicker: "Close your eyes",
    title: "The Wireless",
    lede: "Radio dramas, music and podcasts. Sound only, so the pictures are yours.",
    image: "/images/house/bumper-wireless.jpg",
    alt: "The Pipchi bumper: a radio tower beside a glowing heart, with rays of light over a city skyline",
  })}

<section class="band" aria-label="On the air tonight">
<div class="two">
<div class="on-air">
<img src="https://podcasts.pipchi.com/mr-chester/artwork-v1.jpg" alt="The Mr. Chester Mysteries" loading="lazy" width="190" height="190">
<div class="words">
<p class="kicker">On the air tonight</p>
<h2>The Mr. Chester Mysteries</h2>
<p>A new mystery for Mr. Chester each time, with mathematics and Chinese cooking in every one.</p>
</div>
</div>
<div class="set">
<div class="now">
<button type="button" class="round" aria-label="Play">${icon(I.play, { size: 28, fill: true })}</button>
<div><b>The Mr. Chester Mysteries</b><span>A radio drama</span></div>
</div>
<div style="display:flex;flex-direction:column;gap:8px">
<div class="dial"><i aria-hidden="true"></i><input type="range" min="0" max="1000" value="0" aria-label="Tuning dial: where you are in the programme"></div>
<div class="ends"><span>Ready when you are</span><span></span></div>
</div>
<p class="promise">When it ends, it ends. Nothing starts by itself afterwards.</p>
</div>
</div>
</section>

<section class="shelf after-band" id="dramas" style="padding-bottom:56px">
<div class="shelf-head"><div>
<h2>Radio dramas</h2>
<p>Stories acted out for the ear, best with the lights low.</p>
</div></div>
<div class="shelf-head"><div style="gap:4px">
<h3>The Mr. Chester Mysteries</h3>
<p style="font-size:15px">Every episode is one case, in three acts. About twenty minutes each.</p>
</div>
<button type="button" class="more" id="drama-all" aria-expanded="false" style="background:none;border:0;color:inherit;cursor:pointer;font-size:15px;padding:0">All the episodes, in order</button>
</div>
<div class="wall square" id="drama-wall"></div>
<noscript><p>The episodes play here with scripts turned on. They are also in the <a href="https://podcasts.pipchi.com/mr-chester/feed.xml">podcast feed</a>.</p></noscript>
<div class="coming">
<h3>Coming to the dial</h3>
<div class="card">
<i aria-hidden="true" style="color:#B8B6B0">${icon(I.radio, { size: 34, sw: 1.5 })}</i>
<div><span class="pill">Being made</span><b>A Double Portion</b><span>Radio dramas from the Bible, on Second Kings.</span></div>
</div>
</div>
</section>

<section class="shelf" id="music" style="padding-bottom:56px">
<div class="shelf-head"><div>
<h2>Music</h2>
<p>Albums to play straight through.</p>
</div></div>
<div class="wall square">
${poster({ room: "/3580/3580", title: "3580", kind: "Album · 2012", still: "/images/3580/3580-cover.png" })}
${poster({ room: "/found-universes", title: "Found Universes", kind: "Dr. Wally Boffin · three volumes", still: "/images/found-universes/italy.jpg" })}
${poster({ room: "/3580", title: "The record shop", kind: "Tallwood's shop · more in the back", still: "/images/3580/3580-e1.jpg" })}
</div>
${songs.length ? `<div class="songs">
<h3>Songs you can also watch</h3>
<ul class="rows">
${songs
  .map(
    (f) => `<li>
<span class="what"><b>${esc(f.title)}</b><span>Song · ${runtime(f.seconds)}</span></span>
<a href="/watch/${f.slug}">Watch the video</a>
</li>`,
  )
  .join("\n")}
</ul>
</div>` : ""}
</section>

<section class="shelf" id="podcasts" style="padding-bottom:72px">
<div class="shelf-head"><div>
<h2>Podcasts</h2>
<p>A voice for the drive.</p>
</div></div>
<div class="podcast">
<div class="show">
<img src="/images/thirty-minutes-away/cover.jpg" alt="Thirty Minutes Away" loading="lazy">
<div>
<h3>Thirty Minutes Away</h3>
<p>One great story, start to finish, in about thirty minutes.</p>
<a class="more" href="/thirty-minutes-away" style="font-size:15px">All the episodes</a>
</div>
</div>
<ul class="rows" id="podcast-rows"></ul>
</div>
</section>
${thatsAll({ big: "That's the whole dial.", line: "Nothing queues up behind what you pick. Tune in to one, or wander back out to the Park.", href: "/", label: "Back to the Park" })}
</main>
${foot}
<div class="playing" aria-label="Now playing" hidden>
<div>
<img src="/images/thirty-minutes-away/cover.jpg" alt="">
<div class="what"><b></b><span class="bar"><i></i></span></div>
<button type="button" class="round" aria-label="Pause">${icon(I.play, { fill: true })}</button>
</div>
</div>
<script type="application/json" id="wireless-data">${JSON.stringify(data).replace(/</g, "\\u003c")}</script>
</body>
</html>
`;
}

// ── Write it all out ────────────────────────────────────────────────────────
async function put(path, html) {
  const file = join(ROOT, path);
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, html);
  console.log("wrote", path);
}

// Every recommendation and shelf entry must point at a film that exists.
for (const f of films) {
  if (f.next) film(f.next.slug);
  if (f.makingOf) film(f.makingOf);
  if (!f.mp4 && !f.youtube) throw new Error(`"${f.slug}" has nowhere to play from: it needs an mp4 or a youtube id`);
}
for (const slug of [...shows.nowShowing, ...shows.thursday, ...shorts.oneOffs, ...shorts.series.flatMap((s) => s.items), ...maker.explainers, ...maker.makingOf])
  if (typeof slug === "string") film(slug);

let feeds = {};
try {
  feeds = (await buildFeeds()).shows || {};
} catch {
  console.warn("Could not read the podcast feeds; the Wireless will fill itself in from /api/feeds when it loads.");
}
// Keep only what the page uses.
for (const k of Object.keys(feeds)) feeds[k] = feeds[k].map(({ title, audio, art, duration, n, show }) => ({ title, audio, art, duration, n, show }));

await put("index.html", frontDoor());
// A closed door has no pages. Anything left from an earlier build is taken away.
const shut = (...paths) => Promise.all(paths.map((p) => rm(join(ROOT, p), { recursive: true, force: true })));
if (open.theatre) {
  await put("theatre/index.html", showsPage());
  await put("theatre/shorts.html", shortsPage());
  await put("theatre/maker.html", makerPage());
  for (const f of films) await put(`watch/${f.slug}.html`, filmPage(f));
} else await shut("theatre", "watch");
if (open.library) await put("library/index.html", libraryPage());
else await shut("library");
if (open.wireless) await put("wireless/index.html", wirelessPage(feeds));
else await shut("wireless");
