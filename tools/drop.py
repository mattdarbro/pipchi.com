#!/usr/bin/env python3
"""
The Pipchi drop folder.

Matt finishes a film, puts it in a folder with its poster and a short text
file, and it goes on the site. This is the one command that does it.

    python3 tools/drop.py status                 what is on the site, what is waiting, what to do next
    python3 tools/drop.py check   [slug ...]     read the folders and say what is wrong. Changes nothing.
    python3 tools/drop.py preview [slug ...]     check, prepare, upload, and build ONE preview for everything waiting
    python3 tools/drop.py publish <slug ...> --matt-said-yes
                                                 put previewed folders on the site in one go, then file them under _done

Rules it keeps:
  * A folder that fails its check changes nothing.
  * The originals in the drop are only ever read.
  * Video goes to R2, never into the repo. Images and captions go in the repo.
  * Nothing reaches the site's branch until `publish`, and publish wants a
    preview first and the flag that says Matt said yes.
  * Every push to GitHub makes Vercel keep another whole copy of the site, and
    the free plan holds 10 GB. So films travel together: one branch, one push,
    one preview, however many folders are waiting.
  * Running anything twice is safe. Work already done is recognised and skipped.
  * Nothing is ever deleted from R2 or YouTube.

Settings come from the environment, then ~/.config/pipchi-drop/env, then
/conductors/.env. Keys live there, never in this repo. See tools/DROP.md.
"""
from __future__ import annotations

import argparse
import fcntl
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime
from pathlib import Path

# ── Settings ────────────────────────────────────────────────────────────────


def _load_env() -> dict:
    env: dict = {}
    for path in ("/conductors/.env", os.path.expanduser("~/.config/pipchi-drop/env")):
        try:
            for line in open(path, encoding="utf-8"):
                line = line.strip()
                if not line or line.startswith("#") or "=" not in line:
                    continue
                k, v = line.split("=", 1)
                env[k.strip().removeprefix("export ").strip()] = v.strip().strip('"').strip("'")
        except OSError:
            pass
    env.update(os.environ)
    return env


ENV = _load_env()
REPO = Path(ENV.get("PIPCHI_REPO") or Path(__file__).resolve().parent.parent)
DROP = Path(ENV.get("PIPCHI_DROP", "/srv/drop/Pipchi Drop"))
WORK = Path(ENV.get("PIPCHI_WORK", os.path.expanduser("~/.cache/pipchi-drop")))
BASE = ENV.get("PIPCHI_BASE", "main")
LIVE_SITE = "https://www.pipchi.com"
BUCKET = ENV.get("FILMS_R2_BUCKET", "pipchi-music")
PUBLIC_BASE = ENV.get("FILMS_PUBLIC_BASE", "https://music.pipchi.com").rstrip("/")
PREFIX = ENV.get("FILMS_PREFIX", "Films/")
OWNED_MARK = ".git/pipchi-drop-owned"  # only a clone carrying this file is ever reset by the tool
WAITING = "drop/waiting"  # the one preview branch, holding every film that waits for Matt's yes
SETTLE_SECONDS = 120  # a file touched more recently than this may still be copying

VIDEO = {".mp4", ".mov", ".m4v", ".mkv"}
IMAGE = {".png", ".jpg", ".jpeg", ".webp"}

# shelf name as Matt writes it -> (where it lives in _shelves.json, poster shape, newest goes first?)
SHELVES = {
    "now showing": (("shows", "nowShowing"), "2:3", True),
    "coming attractions": (("shows", "attractions"), "2:3", True),
    "music videos": (("shows", "musicVideos"), "2:3", True),
    "3580": (("shows series", "3580"), "2:3", False),
    "dr. boffin": (("shows series", "Dr. Boffin"), "2:3", False),
    "wpip": (("shows series", "WPIP"), "2:3", False),
    "little folk: big country": (("shows series", "Little Folk: Big Country"), "2:3", False),
    "no agenda": (("series", "No Agenda"), "9:16", False),
    "as is": (("series", "As Is"), "9:16", False),
    "dr. rhythm": (("series", "Dr. Rhythm"), "9:16", False),
    "margaux, community affairs": (("series", "Margaux, Community Affairs"), "9:16", False),
    "gus and stork": (("series", "Gus and Stork"), "9:16", False),
    "admit it": (("series", "Admit It"), "9:16", False),
    "detours": (("shorts", "oneOffs"), "9:16", True),
    "explainers": (("maker", "explainers"), "16:9", True),
    "the making of": (("maker", "makingOf"), "16:9", True),
}
SHELF_LIST = ["Now showing", "Coming attractions", "Music Videos", "3580", "Dr. Boffin", "WPIP", "Little Folk: Big Country", "No Agenda", "As Is", "Dr. Rhythm", "Margaux, Community Affairs", "Gus and Stork", "Admit It", "Detours", "Explainers", "The making of"]
SHELF_NAMES = "; ".join(SHELF_LIST)
SHAPES = {"2:3": 2 / 3, "9:16": 9 / 16, "16:9": 16 / 9}
SHAPE_EXAMPLE = {"2:3": "1000 × 1500", "9:16": "1080 × 1920", "16:9": "1920 × 1080"}

# film.txt line -> how it is read
TEXT_KEYS = {
    "title": "title", "kind": "kind", "shelf": "shelf", "blurb": "blurb", "credits": "credits",
    "note": "note", "next": "next", "next by": "next_by", "next line": "next_line",
    "comment": "comment", "genre": "genre", "style": "style", "world": "world",
    "youtube": "youtube", "goes with": "goes_with", "when": "when", "episode": "episode",
}
KEY_ORDER = [
    "title", "kind", "when", "seconds", "tall", "mp4", "youtube", "still", "card", "poster", "captions", "trailer",
    "blurb", "credits", "note", "makingOf", "souvenir", "comments", "next",
    "genre", "style", "world", "width", "height", "version",
]


class Stop(Exception):
    """Something Matt or Marconi should read in plain words."""


def say(*a):
    print(*a, flush=True)


def run(cmd, cwd=None, check=True, quiet=True):
    r = subprocess.run(cmd, cwd=cwd, capture_output=True, text=True)
    if check and r.returncode != 0:
        raise Stop(f"A step failed: {' '.join(map(str, cmd[:4]))} …\n{(r.stderr or r.stdout).strip()[-800:]}")
    return r


def git(*args, check=True):
    return run(["git", "-C", str(REPO), *args], check=check)


# ── What is on the site now (read from git, the working copy is not touched) ─


def base_ref() -> str:
    return f"origin/{BASE}"


def fetch():
    git("fetch", "--quiet", "--prune", "origin")


def show(path: str, ref: str | None = None):
    r = git("show", f"{ref or base_ref()}:{path}", check=False)
    return r.stdout if r.returncode == 0 else None


def site_films(ref: str | None = None) -> dict:
    ref = ref or base_ref()
    names = git("ls-tree", "--name-only", ref, "films/").stdout.split()
    out = {}
    for n in names:
        stem = Path(n).name
        if stem.endswith(".json") and not stem.startswith("_"):
            out[stem[:-5]] = json.loads(show(n, ref))
    return out


def site_shelves(ref: str | None = None) -> dict:
    raw = show("films/_shelves.json", ref)
    if raw is None:
        raise Stop(f"The branch {BASE} has no films/_shelves.json. Is this the right branch?")
    return json.loads(raw)


def shelf_list(shelves: dict, where) -> list:
    kind, name = where
    if kind in ("series", "shows series"):  # Wander's series, or the ones on the Shows page
        rows = shelves["shorts" if kind == "series" else "shows"].setdefault("series", [])
        for s in rows:
            if s["title"] == name:
                return s["items"]
        s = {"title": name, "line": "", "items": []}
        rows.append(s)
        return s["items"]
    return shelves[kind][name]


def shelf_of(shelves: dict, slug: str):
    for label, (where, _shape, _first) in SHELVES.items():
        if slug in [x for x in shelf_list(shelves, where) if isinstance(x, str)]:
            return label
    return None


def pretty_shelf(label: str | None) -> str:
    for nice in SHELF_LIST:
        if nice.lower() == label:
            return nice
    return "no shelf"


# ── Reading a drop folder ───────────────────────────────────────────────────


def slugify(name: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")


def ffprobe(path: Path):
    r = run(["ffprobe", "-v", "error", "-print_format", "json", "-show_format", "-show_streams", str(path)], check=False)
    if r.returncode != 0:
        return None
    try:
        return json.loads(r.stdout)
    except ValueError:
        return None


def video_facts(path: Path):
    """seconds, width and height as they will be seen (rotation applied), and whether there is sound."""
    p = ffprobe(path)
    if not p:
        return None
    v = next((s for s in p.get("streams", []) if s.get("codec_type") == "video" and s.get("disposition", {}).get("attached_pic") != 1), None)
    if not v:
        return None
    w, h = int(v.get("width", 0)), int(v.get("height", 0))
    rot = 0
    for sd in v.get("side_data_list", []) or []:
        if "rotation" in sd:
            rot = int(float(sd["rotation"]))
    rot = rot or int(float((v.get("tags") or {}).get("rotate", 0) or 0))
    if abs(rot) % 180 == 90:
        w, h = h, w
    dur = float(p.get("format", {}).get("duration") or v.get("duration") or 0)
    fps = 0.0
    try:
        a, b = (v.get("avg_frame_rate") or "0/1").split("/")
        fps = float(a) / float(b) if float(b) else 0.0
    except ValueError:
        pass
    if not (w and h and dur):
        return None
    return {
        "seconds": dur, "width": w, "height": h, "fps": fps,
        "sound": any(s.get("codec_type") == "audio" for s in p["streams"]),
        "codec": v.get("codec_name"),
    }


def image_size(path: Path):
    p = ffprobe(path)
    try:
        s = p["streams"][0]
        return int(s["width"]), int(s["height"])
    except (TypeError, KeyError, IndexError, ValueError):
        return None


def parse_text(path: Path, problems: list, warnings: list) -> dict:
    out: dict = {"comment": []}
    last = None
    try:
        raw = path.read_text(encoding="utf-8-sig")
    except UnicodeDecodeError:
        raw = path.read_text(encoding="latin-1")
    for n, line in enumerate(raw.replace("\r\n", "\n").replace("\r", "\n").split("\n"), 1):
        if not line.strip():
            last = None
            continue
        m = re.match(r"^\s*([A-Za-z][A-Za-z ]{0,20}?)\s*:\s*(.*)$", line)
        key = TEXT_KEYS.get(m.group(1).strip().lower()) if m else None
        if key:
            val = m.group(2).strip()
            if key == "comment":
                out["comment"].append(val)
                last = ("comment", len(out["comment"]) - 1)
            else:
                if key in out:
                    warnings.append(f"film.txt has two “{m.group(1).strip()}” lines. I used the last one.")
                out[key] = val
                last = (key, None)
        elif last and (not m or last[0] in ("blurb", "note", "next_line", "comment", "credits")):  # a long line that wrapped
            k, i = last
            if i is None:
                out[k] = (out[k] + " " + line.strip()).strip()
            else:
                out[k][i] = (out[k][i] + " " + line.strip()).strip()
        else:
            word = m.group(1).strip() if m else line.strip()[:30]
            warnings.append(f"film.txt line {n}: I don't know what “{word}” is, so I left it out. The lines I know: Title, Kind, Shelf, Blurb, Credits, Note, Next, Next by, Next line, Comment, Genre, Style, World, Youtube, Goes with, When.")
    return out


def read_folder(folder: Path, films: dict, shelves: dict, others: set) -> dict:
    """Everything check, preview and status need to know about one folder. Reads only."""
    name = folder.name
    plan = {
        "folder": str(folder), "slug": name, "problems": [], "warnings": [], "changes": [],
        "files": {}, "text": {}, "new": name not in films,
    }
    P, W = plan["problems"], plan["warnings"]
    T = films.get(name, {}).get("title") or name

    if not re.fullmatch(r"[a-z0-9]+(-[a-z0-9]+)*", name):
        P.append(f"The folder name “{name}” can't be a web address. Use small letters and dashes, like “{slugify(name) or 'my-film'}”.")
        return plan

    # Which file is which
    entries = [p for p in sorted(folder.iterdir()) if p.is_file() and not p.name.startswith(".")]
    by = {}
    for p in entries:
        stem, ext = p.stem.lower(), p.suffix.lower()
        role = None
        if ext == ".txt" and stem in ("film", "details", name):
            role = "text"
        elif stem in ("film", name) and ext in VIDEO:
            role = "film"
        elif stem == "trailer" and ext in VIDEO:
            role = "trailer"
        elif stem == "poster" and ext in IMAGE:
            role = "poster"
        elif stem == "still" and ext in IMAGE:
            role = "still"
        elif stem == "captions" and ext in (".srt", ".vtt"):
            role = "captions"
        if role and role not in by:
            by[role] = p
        elif role:
            P.append(f"There are two files that could be the {role}: “{by[role].name}” and “{p.name}”. Keep one.")
        else:
            by.setdefault("_other", []).append(p)
    # Be forgiving about names: one lone video is the film, one lone text file is the details.
    other = by.pop("_other", [])
    lone_video = [p for p in other if p.suffix.lower() in VIDEO]
    if "film" not in by and len(lone_video) == 1:
        by["film"] = lone_video[0]
        other.remove(lone_video[0])
    lone_text = [p for p in other if p.suffix.lower() == ".txt"]
    if "text" not in by and len(lone_text) == 1:
        by["text"] = lone_text[0]
        other.remove(lone_text[0])
    for p in other:
        W.append(f"I don't know what “{p.name}” is for, so I left it alone. I look for film, poster, still, trailer, captions and film.txt.")
    plan["files"] = {k: str(v) for k, v in by.items()}

    if not by:
        P.append("The folder is empty.")
        return plan

    now = time.time()
    fresh = [p.name for p in by.values() if now - p.stat().st_mtime < SETTLE_SECONDS]
    if fresh:
        P.append(f"{', '.join(fresh)} looks like it is still copying. Give it a couple of minutes and try again.")

    text = parse_text(by["text"], P, W) if "text" in by else {"comment": []}
    plan["text"] = text

    # A new film needs the four lines and the film itself
    if plan["new"]:
        T = text.get("title") or name
        if "film" not in by:
            P.append(f"“{name}” is not on the site yet, and the folder has no film in it. A new film needs film.mp4 (or .mov).")
        if "text" not in by:
            P.append(f"“{name}” is not on the site yet, so it needs a film.txt with Title, Kind, Shelf and Blurb.")
        else:
            for k in ("title", "kind", "shelf", "blurb"):
                if not text.get(k):
                    P.append(f"{T} has no {k}. Add a “{k.capitalize()}:” line to film.txt.")
        if "poster" not in by:
            W.append(f"{T} has no poster, so the shelf will show a frame from the film with the title lettered over it. Add poster.png whenever it is ready.")
    plan["title"] = T

    # Shelf
    shelf = None
    if text.get("shelf"):
        shelf = text["shelf"].strip().lower()
        shelf = {"one-offs": "detours", "thursday night videos": "music videos"}.get(shelf, shelf)  # the old names still work
        if shelf not in SHELVES:
            P.append(f"I don't know the shelf “{text['shelf']}”. The shelves are: {SHELF_NAMES}.")
            shelf = None
    if not shelf and not plan["new"]:
        shelf = shelf_of(shelves, name)
    plan["shelf"] = shelf
    shape = SHELVES[shelf][1] if shelf else None

    # The film
    if "film" in by:
        facts = video_facts(by["film"])
        if not facts:
            P.append(f"“{by['film'].name}” can't be read as a video. It may be damaged, or still exporting.")
        else:
            plan["film"] = facts
            if not facts["sound"]:
                W.append(f"“{by['film'].name}” has no sound. If that is on purpose, carry on.")
            tall = facts["height"] > facts["width"]
            if shape == "9:16" and not tall:
                W.append(f"{T} is going on a Wander shelf, which hangs tall posters, but the film itself is wide. It will look small on a phone. Now showing may suit it better.")
            if shape in ("2:3", "16:9") and tall and shelf:
                W.append(f"{T} is a tall film going on the “{pretty_shelf(shelf)}” shelf, which is mostly wide films. Check that is the shelf you meant.")
    if "trailer" in by:
        facts = video_facts(by["trailer"])
        if not facts:
            P.append(f"“{by['trailer'].name}” can't be read as a video.")
        else:
            plan["trailer"] = facts

    # Pictures
    if "poster" in by:
        size = image_size(by["poster"])
        if not size:
            P.append(f"“{by['poster'].name}” can't be read as a picture.")
        else:
            plan["poster"] = size
            if shape:
                want, got = SHAPES[shape], size[0] / size[1]
                if abs(got - want) / want > 0.04:
                    W.append(f"The poster is {size[0]} × {size[1]}. The “{pretty_shelf(shelf)}” shelf hangs {shape} posters (for example {SHAPE_EXAMPLE[shape]}), so the edges will be cropped to fit.")
            if min(size) < 600:
                W.append(f"The poster is small ({size[0]} × {size[1]}) and may look soft on a big screen.")
    if "still" in by:
        size = image_size(by["still"])
        if not size:
            P.append(f"“{by['still'].name}” can't be read as a picture.")
        else:
            plan["still"] = size
            film = plan.get("film") if isinstance(plan.get("film"), dict) else {}
            cover = size[1] > size[0] and film.get("height", 0) > film.get("width", 0)  # a tall cover for a tall film
            if not cover and abs(size[0] / size[1] - 16 / 9) / (16 / 9) > 0.04:
                W.append(f"The still is {size[0]} × {size[1]}. Link previews want 16:9 (for example 1920 × 1080), so it will be cropped when shared.")
    if "captions" in by:
        body = by["captions"].read_text(encoding="utf-8-sig", errors="replace")
        if "-->" not in body:
            P.append(f"“{by['captions'].name}” doesn't look like captions. I found no timings in it.")

    # The recommendation, and the making-of link
    known = set(films) | {name}
    for key, label in (("next", "Next"), ("goes_with", "Goes with")):
        target = (text.get(key) or "").strip()
        if not target:
            continue
        if target not in known:
            hint = " It is in the drop too, so publish that one first." if target in others else ""
            P.append(f"“{label}: {target}” points at a film that isn't on the site.{hint} Use the film's address, like “puppy-saves-the-night”.")
    if text.get("next") and plan["new"] and not (text.get("next_by") and text.get("next_line")):
        P.append("A “Next:” line needs its two friends: “Next by:” (who recommends it) and “Next line:” (what they say).")
    for c in text.get("comment", []):
        if len([x for x in c.split("|")]) != 3:
            P.append(f"This comment needs three parts with | between them (who | where they are from | what they say): “{c[:60]}”")
    for pair in [x for x in (text.get("credits") or "").split(";") if x.strip()]:
        if "=" not in pair:
            P.append(f"This credit needs an = in it (like “Music = Matt Darbro”): “{pair.strip()[:60]}”")
    if text.get("youtube") and not re.fullmatch(r"[A-Za-z0-9_-]{11}", text["youtube"]):
        P.append(f"“Youtube: {text['youtube']}” should be just the eleven-character id from the link, like ZwuuvJCXtQc.")

    # An update has to change something
    if not plan["new"] and not (set(by) - {"text"}) and not any(v for k, v in text.items() if k != "comment") and not text["comment"]:
        P.append("Nothing in this folder would change anything.")

    # In plain words, what this folder will do
    C = plan["changes"]
    if plan["new"]:
        C.append(f"Add a new film, “{T}”, at /watch/{name}" + (f", on the “{pretty_shelf(shelf)}” shelf" if shelf else ""))
    if "film" in by and "film" in plan:
        f = plan["film"]
        was = films.get(name, {})
        if not plan["new"]:
            C.append("Replace the film file" + (" (it plays from YouTube today; after this it plays from our own copy)" if was.get("youtube") and not was.get("mp4") else ""))
        C.append(f"Film: {clock(f['seconds'])}, {f['width']} × {f['height']}")
    if "poster" in by:
        C.append("Swap the poster" if films.get(name, {}).get("poster") else "Hang a real poster" + ("" if plan["new"] else " in place of the lettered still"))
    if "still" in by:
        C.append("Set the still used for link previews")
    if "trailer" in by:
        C.append("Upload a trailer")
    if "captions" in by:
        C.append("Add captions")
    if not plan["new"]:
        named = [k for k in ("title", "kind", "when", "blurb", "credits", "note", "next", "genre", "style", "world", "youtube") if text.get(k)]
        if text["comment"]:
            named.append("comments")
        if named:
            C.append("Change the " + ", ".join(named))
        if text.get("shelf") and shelf and shelf != shelf_of(shelves, name):
            C.append(f"Move it to the “{pretty_shelf(shelf)}” shelf")
    return plan


def clock(s: float) -> str:
    s = int(round(s))
    h, m, x = s // 3600, (s % 3600) // 60, s % 60
    return (f"{h}:{m:02d}" if h else str(m)) + f":{x:02d}"


def drop_folders() -> list:
    if not DROP.is_dir():
        return []
    return [p for p in sorted(DROP.iterdir()) if p.is_dir() and not p.name.startswith(("_", "."))]


def read_drop(only=None):
    films, shelves = site_films(), site_shelves()
    folders = drop_folders()
    names = {f.name for f in folders}
    if only:
        missing = [s for s in only if s not in names]
        if missing:
            raise Stop(f"There is no folder called “{missing[0]}” in the drop ({DROP}). In it now: {', '.join(sorted(names)) or 'nothing'}.")
        folders = [f for f in folders if f.name in only]
    return films, shelves, [read_folder(f, films, shelves, names - {f.name}) for f in folders]


# ── Preparing: hashes, web copies, pictures ─────────────────────────────────


def _hash_cache() -> dict:
    try:
        return json.loads((WORK / "hashes.json").read_text())
    except (OSError, ValueError):
        return {}


def sha8(path: Path) -> str:
    """First eight characters of the file's sha256. Cached by path, size and date."""
    st = path.stat()
    key = f"{path}|{st.st_size}|{int(st.st_mtime)}"
    cache = _hash_cache()
    if key in cache:
        return cache[key]
    h = hashlib.sha256()
    with open(path, "rb") as fh:
        for chunk in iter(lambda: fh.read(4 << 20), b""):
            h.update(chunk)
    cache[key] = h.hexdigest()[:8]
    WORK.mkdir(parents=True, exist_ok=True)
    (WORK / "hashes.json").write_text(json.dumps(cache, indent=1))
    return cache[key]


def web_copy(src: Path, facts: dict, out: Path):
    """H.264 + AAC, yuv420p, up to 1080p and never bigger than the original, moov atom first."""
    if out.exists():
        made = video_facts(out)
        if made and abs(made["seconds"] - facts["seconds"]) < 1.5:
            return
        out.unlink()
    out.parent.mkdir(parents=True, exist_ok=True)
    w, h = facts["width"], facts["height"]
    short = min(w, h)
    k = min(1.0, 1080 / short)
    tw, th = int(w * k) // 2 * 2, int(h * k) // 2 * 2
    part = out.with_suffix(".part.mp4")
    cmd = [
        "ffmpeg", "-y", "-v", "error", "-stats", "-i", str(src),
        "-map", "0:v:0", "-map", "0:a:0?", "-sn", "-dn", "-map_metadata", "-1",
        "-vf", f"scale={tw}:{th}:flags=lanczos,setsar=1",
        "-c:v", "libx264", "-preset", "medium", "-crf", "20", "-profile:v", "high",
        "-maxrate", "9M", "-bufsize", "18M", "-pix_fmt", "yuv420p",
        "-force_key_frames", "expr:gte(t,n_forced*2)",
        "-c:a", "aac", "-b:a", "192k", "-ac", "2", "-ar", "48000",
        "-movflags", "+faststart", str(part),
    ]
    say(f"   making the web copy ({tw} × {th}). A long film takes a while…")
    r = subprocess.run(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE, text=True)
    if r.returncode != 0:
        part.unlink(missing_ok=True)
        raise Stop(f"The web copy of {src.name} could not be made:\n{r.stderr.strip()[-600:]}")
    made = video_facts(part)
    if not made or abs(made["seconds"] - facts["seconds"]) > 1.5:
        part.unlink(missing_ok=True)
        raise Stop(f"The web copy of {src.name} came out the wrong length, so I threw it away. Nothing was uploaded.")
    part.rename(out)


def web_image(src: Path, out: Path, max_w: int):
    out.parent.mkdir(parents=True, exist_ok=True)
    run(["ffmpeg", "-y", "-v", "error", "-i", str(src), "-vf", f"scale='min({max_w},iw)':-2:flags=lanczos",
         "-frames:v", "1", "-update", "1", "-q:v", "3", "-pix_fmt", "yuvj420p", str(out)])


def grab_frame(src: Path, facts: dict, out: Path):
    out.parent.mkdir(parents=True, exist_ok=True)
    at = max(0.0, min(facts["seconds"] * 0.22, facts["seconds"] - 1))
    k = min(1.0, 1280 / max(facts["width"], facts["height"]))
    tw, th = int(facts["width"] * k) // 2 * 2, int(facts["height"] * k) // 2 * 2
    run(["ffmpeg", "-y", "-v", "error", "-ss", f"{at:.2f}", "-i", str(src), "-vf", f"thumbnail=90,scale={tw}:{th}",
         "-frames:v", "1", "-update", "1", "-q:v", "3", "-pix_fmt", "yuvj420p", str(out)])


def to_vtt(src: Path, out: Path):
    out.parent.mkdir(parents=True, exist_ok=True)
    if src.suffix.lower() == ".vtt":
        shutil.copyfile(src, out)
    else:
        run(["ffmpeg", "-y", "-v", "error", "-i", str(src), "-f", "webvtt", str(out)])


# ── R2 ──────────────────────────────────────────────────────────────────────


def r2_client():
    try:
        import boto3
        from botocore.config import Config
    except ImportError:
        raise Stop("This needs the boto3 library. Run it with the drop's own Python (see tools/DROP.md).")
    key = ENV.get("FILMS_R2_ACCESS_KEY_ID") or ENV.get("R2_ACCESS_KEY_ID")
    secret = ENV.get("FILMS_R2_SECRET_ACCESS_KEY") or ENV.get("R2_SECRET_ACCESS_KEY")
    endpoint = (ENV.get("FILMS_R2_ENDPOINT") or ENV.get("R2_ENDPOINT") or ENV.get("R2_ACCOUNT_ID") or "").strip().rstrip("/")
    if not (key and secret and endpoint):
        raise Stop("I can't find the R2 key. It belongs in ~/.config/pipchi-drop/env (FILMS_R2_ACCESS_KEY_ID, FILMS_R2_SECRET_ACCESS_KEY, FILMS_R2_ENDPOINT).")
    if not endpoint.startswith("http"):
        endpoint = f"https://{endpoint}.r2.cloudflarestorage.com"
    return boto3.client("s3", endpoint_url=endpoint, aws_access_key_id=key, aws_secret_access_key=secret,
                        region_name="auto", config=Config(signature_version="s3v4", retries={"max_attempts": 8, "mode": "adaptive"}))


def upload(local: Path, key: str) -> str:
    """Put one web copy on R2 unless it is already there, then prove a stranger can fetch it."""
    from botocore.exceptions import ClientError
    from boto3.s3.transfer import TransferConfig

    c, size = r2_client(), local.stat().st_size
    url = f"{PUBLIC_BASE}/{key}"
    there = None
    try:
        there = c.head_object(Bucket=BUCKET, Key=key)["ContentLength"]
    except ClientError as e:
        if e.response["Error"]["Code"] not in ("404", "NoSuchKey", "NotFound"):
            raise Stop(f"R2 would not answer about {key}: {e}")
    if there == size:
        say(f"   already on R2: {key}")
    else:
        say(f"   uploading {size / 1e6:.0f} MB to R2…")
        c.upload_file(str(local), BUCKET, key,
                      ExtraArgs={"ContentType": "video/mp4", "CacheControl": "public, max-age=31536000, immutable"},
                      Config=TransferConfig(multipart_threshold=64 << 20, multipart_chunksize=32 << 20, max_concurrency=4))
        if c.head_object(Bucket=BUCKET, Key=key)["ContentLength"] != size:
            raise Stop(f"The upload of {key} came out the wrong size. Run it again.")
    # Can the public reach it, and can a player skip through it?
    req = urllib.request.Request(url, headers={"Range": "bytes=0-1023", "User-Agent": "pipchi-drop/1.0"})
    try:
        # Straight after a very big upload the first answer can be the whole file (200). It settles in seconds.
        for wait in (3, 10, 20, 0):
            with urllib.request.urlopen(req, timeout=30) as r:
                status = r.status
            if status == 206:
                break
            time.sleep(wait)
        else:
            raise Stop(f"{url} answers, but not in pieces (status {status}), so skipping through the film would not work.")
    except urllib.error.URLError as e:
        raise Stop(f"The file is on R2 but {url} is not reachable from outside: {e}")
    return url


# ── Turning a folder into changes in the repo ───────────────────────────────


def prepare(plan: dict, films: dict) -> dict:
    """Make every web-ready piece for one folder. Returns what to write, and where."""
    slug, files = plan["slug"], {k: Path(v) for k, v in plan["files"].items()}
    was = films.get(slug, {})
    prep: dict = {"slug": slug, "set": {}, "copy": [], "fingerprint": {}}
    S = prep["set"]
    for role, p in files.items():
        prep["fingerprint"][role] = sha8(p)
    tall = was.get("tall", False)
    size = image_size(files["still"]) if "still" in files else None
    tall_still = bool(size and size[1] > size[0])

    if "film" in files:
        f, h = plan["film"], sha8(files["film"])
        out = WORK / "web" / f"{slug}.{h}.mp4"
        web_copy(files["film"], f, out)
        S["mp4"] = upload(out, f"{PREFIX}{slug}/{slug}.{h}.mp4")
        made = video_facts(out)
        S.update(seconds=int(round(made["seconds"])), width=made["width"], height=made["height"], version=h)
        tall = made["height"] > made["width"]
        if tall:
            S["tall"] = True
        elif was.get("tall"):
            S["tall"] = None
        # A new film with no still gets a frame from the film. Matt sees it in the preview.
        if plan["new"] and ("still" not in files or (tall and not tall_still)):
            frame = WORK / "img" / f"{slug}.{h}.frame.jpg"
            grab_frame(files["film"], f, frame)
            S["still"] = f"/images/house/films/{slug}.{h}.jpg"
            prep["copy"].append((str(frame), S["still"].lstrip("/")))
            prep["frame"] = str(frame)
    if "still" in files:
        h = sha8(files["still"])
        img = WORK / "img" / f"{slug}.{h}.still.jpg"
        web_image(files["still"], img, 1280)
        # A tall film keeps a tall picture on its screen: a tall still is its cover, a 16:9 one is only for link previews.
        card = tall and not tall_still
        field = "card" if card else "still"
        S[field] = f"/images/house/films/{slug}.{h}.{'card.' if card else ''}jpg"
        prep["copy"].append((str(img), S[field].lstrip("/")))
    if "poster" in files:
        h = sha8(files["poster"])
        img = WORK / "img" / f"{slug}.{h}.poster.jpg"
        web_image(files["poster"], img, 1200)
        S["poster"] = f"/images/house/posters/{slug}.{h}.jpg"
        prep["copy"].append((str(img), S["poster"].lstrip("/")))
    if "captions" in files:
        h = sha8(files["captions"])
        vtt = WORK / "img" / f"{slug}.{h}.vtt"
        to_vtt(files["captions"], vtt)
        S["captions"] = f"/captions/{slug}.{h}.vtt"
        prep["copy"].append((str(vtt), S["captions"].lstrip("/")))
    if "trailer" in files:
        h = sha8(files["trailer"])
        out = WORK / "web" / f"{slug}.trailer.{h}.mp4"
        web_copy(files["trailer"], plan["trailer"], out)
        S["trailer"] = upload(out, f"{PREFIX}{slug}/trailer.{h}.mp4")

    t = plan["text"]
    for k in ("title", "kind", "when", "blurb", "note", "genre", "style", "world", "youtube"):
        if t.get(k):
            S[k] = t[k]
    if t.get("credits"):
        S["credits"] = [[a.strip(), b.strip()] for a, b in (x.split("=", 1) for x in t["credits"].split(";") if x.strip())]
    if t.get("comment"):
        S["comments"] = [dict(zip(("who", "from", "says"), (x.strip() for x in c.split("|")))) for c in t["comment"]]
    if t.get("next") or t.get("next_by") or t.get("next_line"):
        nxt = dict(was.get("next") or {})
        for src, dst in (("next", "slug"), ("next_by", "by"), ("next_line", "line")):
            if t.get(src):
                nxt[dst] = t[src].strip()
        S["next"] = nxt
    prep["goes_with"] = (t.get("goes_with") or "").strip() or None
    prep["shelf"] = plan["shelf"] if (plan["new"] or t.get("shelf")) else None
    prep["new"] = plan["new"]
    return prep


def ordered(film: dict) -> dict:
    return {k: film[k] for k in sorted(film, key=lambda k: KEY_ORDER.index(k) if k in KEY_ORDER else 99)}


def write_json(path: Path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def owned():
    if not (REPO / OWNED_MARK).exists():
        raise Stop(f"{REPO} is not the drop's own working copy, so I won't rewrite it. See tools/DROP.md, “Setting it up”.")


def apply(prep: dict, branch: str, message: str, start: str | None = None):
    """Start from the site's branch as it is right now (or from `start`, the film before this one in the
    same batch), lay the folder's changes on top, build, commit."""
    owned()
    start = start or base_ref()
    git("checkout", "--quiet", "--force", "-B", branch, start)
    git("clean", "--quiet", "-fd")
    slug = prep["slug"]
    path = REPO / "films" / f"{slug}.json"
    film = json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}
    old = dict(film)
    for k, v in prep["set"].items():
        if v is None:
            film.pop(k, None)
        else:
            film[k] = v
    for src, dst in prep["copy"]:
        (REPO / dst).parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(src, REPO / dst)
    # A picture this run replaced is taken down, so the repo doesn't fill with old posters.
    for k in ("poster", "still", "card", "captions"):
        a, b = old.get(k), film.get(k)
        if a and a != b and re.search(rf"/{re.escape(slug)}\.[0-9a-f]{{8}}\.", a):
            (REPO / a.lstrip("/")).unlink(missing_ok=True)
    write_json(path, ordered(film))

    spath = REPO / "films" / "_shelves.json"
    shelves = json.loads(spath.read_text(encoding="utf-8"))
    if prep["shelf"]:
        for where, _s, _f in SHELVES.values():
            lst = shelf_list(shelves, where)
            if slug in lst:
                lst.remove(slug)
        where, _shape, first = SHELVES[prep["shelf"]]
        lst = shelf_list(shelves, where)
        lst.insert(0, slug) if first else lst.append(slug)
    if prep["goes_with"]:
        ppath = REPO / "films" / f"{prep['goes_with']}.json"
        parent = json.loads(ppath.read_text(encoding="utf-8"))
        parent["makingOf"] = slug
        write_json(ppath, ordered(parent))
    write_json(spath, shelves)

    radio = REPO / "wireless" / "index.html"  # there is no such page while the Wireless is closed
    before = radio.read_text(encoding="utf-8") if radio.exists() else None
    r = run(["node", "tools/build.mjs"], cwd=REPO, check=False)
    if r.returncode != 0:
        git("checkout", "--quiet", "--force", "-B", branch, start)
        git("clean", "--quiet", "-fd")
        raise Stop(f"The site would not build with this folder in it, so nothing was changed:\n{(r.stderr or r.stdout).strip()[-600:]}")
    # The build also refreshes the podcast list on the Wireless. That is not this folder's business.
    strip = lambda html: re.sub(r'<script type="application/json" id="wireless-data">.*?</script>', "", html, flags=re.S)
    if before is not None and strip(before) == strip(radio.read_text(encoding="utf-8")):
        git("checkout", "--quiet", "--", "wireless/index.html")
    git("add", "-A")
    if git("diff", "--cached", "--quiet", check=False).returncode == 0:
        return None
    git("-c", "user.name=Pipchi Drop", "-c", "user.email=drop@pipchi.com", "commit", "--quiet", "-m", message)
    return git("rev-parse", "HEAD").stdout.strip()


# ── Vercel: the preview link ────────────────────────────────────────────────


def vercel_preview(sha: str, wait: int = 240):
    token, project = ENV.get("VERCEL_TOKEN"), ENV.get("PIPCHI_VERCEL_PROJECT", "pipchi-com")
    if not token:
        return None, "no Vercel token here, so I can't look the link up"
    q = f"https://api.vercel.com/v6/deployments?projectId={project}&sha={sha}&limit=3"
    if ENV.get("PIPCHI_VERCEL_TEAM"):
        q += f"&teamId={ENV['PIPCHI_VERCEL_TEAM']}"
    deadline, last = time.time() + wait, "not started"
    while time.time() < deadline:
        try:
            req = urllib.request.Request(q, headers={"Authorization": f"Bearer {token}"})
            with urllib.request.urlopen(req, timeout=20) as r:
                deps = json.loads(r.read()).get("deployments", [])
        except (urllib.error.URLError, ValueError) as e:
            return None, f"Vercel did not answer ({e})"
        if deps:
            d = deps[0]
            last = d.get("state") or d.get("readyState") or "?"
            if last == "READY":
                return f"https://{d['url']}", "ready"
            if last in ("ERROR", "CANCELED"):
                return f"https://{d['url']}", f"the preview build ended as {last}"
        time.sleep(6)
    return None, f"the preview was still {last} after {wait} seconds"


# ── State: what has been previewed, and what it looked like then ────────────


def state_path(slug: str) -> Path:
    return WORK / "state" / f"{slug}.json"


def load_state(slug: str):
    try:
        return json.loads(state_path(slug).read_text())
    except (OSError, ValueError):
        return None


def fingerprint(plan: dict) -> dict:
    return {role: sha8(Path(p)) for role, p in plan["files"].items()}


def still_stands(st: dict) -> bool:
    """True when the preview branch is still on GitHub as we left it, sitting on top of the site as it is now."""
    remote = git("rev-parse", "--verify", "--quiet", f"origin/{st['branch']}", check=False).stdout.strip()
    tip = st.get("tip") or st.get("commit")
    if remote != tip or not st.get("preview"):
        return False
    return git("merge-base", "--is-ancestor", base_ref(), tip, check=False).returncode == 0



class Lock:
    def __enter__(self):
        WORK.mkdir(parents=True, exist_ok=True)
        self.fh = open(WORK / "lock", "w")
        try:
            fcntl.flock(self.fh, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except OSError:
            raise Stop("Another drop run is going right now (a long film can take a while). Try again when it finishes.")
        return self

    def __exit__(self, *a):
        self.fh.close()


# ── The commands ────────────────────────────────────────────────────────────


def report(plan: dict, state=None):
    head = f"{plan['slug']}  —  " + ("a new film" if plan["new"] else f"update to “{plan.get('title', plan['slug'])}”")
    say(head)
    for c in plan["changes"]:
        say(f"   • {c}")
    for p in plan["problems"]:
        say(f"   ✗ {p}")
    for w in plan["warnings"]:
        say(f"   ! {w}")
    if plan["problems"]:
        say("   → Not ready. Nothing will change until this is fixed.")
    elif state and state.get("fingerprint") == fingerprint(plan):
        say(f"   → Previewed {state['when']}: {state.get('preview') or '(link not found: ' + state.get('preview_note', '') + ')'}")
        say("     Waiting for Matt's yes.")
    elif state:
        say("   → The folder has changed since its last preview. Preview it again.")
    else:
        say("   → Ready to preview.")


def cmd_check(args):
    fetch()
    _films, _shelves, plans = read_drop(args.slugs)
    if not plans:
        say(f"The drop is empty ({DROP}).")
        return 0
    for p in plans:
        report(p, load_state(p["slug"]))
        say()
    return 1 if any(p["problems"] for p in plans) else 0


def shelf_page(plan: dict) -> str:
    shape = SHELVES[plan["shelf"]][1] if plan["shelf"] else ""
    return "/theatre/wander" if shape == "9:16" else "/theatre"


def cmd_preview(args):
    with Lock():
        fetch()
        owned()
        films, _shelves, plans = read_drop()
        if args.slugs:
            read_drop(args.slugs)  # says so if a name is not in the drop
        if not plans:
            say(f"The drop is empty ({DROP}). Nothing to do.")
            return 0
        asked = [p for p in plans if not args.slugs or p["slug"] in args.slugs]
        bad = [p for p in asked if p["problems"]]
        for p in bad:
            report(p)
            say()
        good = [p for p in asked if not p["problems"]]
        if not good:
            return 1
        if args.slugs:  # named folders go on their shelf in the order they were named
            good.sort(key=lambda p: args.slugs.index(p["slug"]))

        current = {}  # slug -> state, for folders that have not changed since their preview
        for p in plans:
            st = None if p["problems"] else load_state(p["slug"])
            if st and st.get("fingerprint") == fingerprint(p):
                current[p["slug"]] = st
        if all(p["slug"] in current and still_stands(current[p["slug"]]) for p in good):
            for p in good:
                st = current[p["slug"]]
                say(f"{p['slug']}: already previewed {st['when']}, and neither the folder nor the site has changed since.")
                say(f"   PREVIEW  {st['preview']}")
            say("\nWaiting for Matt's yes. Then:  drop.py publish <name> [<name> ...] --matt-said-yes")
            return 0

        # Films still waiting from an earlier preview come along, so the one new link shows everything.
        names = {p["slug"] for p in good}
        along = [p for p in plans if p["slug"] in current and p["slug"] not in names]
        along.sort(key=lambda p: state_path(p["slug"]).stat().st_mtime_ns)  # keep the order they were first previewed in
        if along:
            say(f"Also in this preview, still waiting for a yes: {', '.join(p['slug'] for p in along)}\n")

        built, failed, tip = [], [], None
        for plan in along + good:
            slug = plan["slug"]
            say(f"{slug}: preparing")
            for w in plan["warnings"]:
                say(f"   ! {w}")
            what = "; ".join(plan["changes"]) or "update"
            try:  # one film that will not go does not hold up the others
                prep = prepare(plan, films)
                sha = apply(prep, WAITING, f"drop: {slug} — {what}\n\nFrom the Pipchi drop folder. Preview only; not on the site until Matt says yes.", tip)
            except Stop as e:
                say(f"   ✗ Left out of this preview: {e}")
                failed.append(slug)
                continue
            if not sha:
                say("   Nothing here differs from what is already on the site. Nothing to preview.")
                continue
            tip = sha
            built.append((plan, prep, sha))
        if not built:
            git("checkout", "--quiet", "--force", "--detach", base_ref())
            return 1 if bad or failed else 0

        git("push", "--quiet", "--force", "origin", f"{tip}:refs/heads/{WAITING}")
        say(f"\nPushed {len(built)} film{'s' if len(built) != 1 else ''} together. Waiting for the one preview to build…")
        url, note = vercel_preview(tip)
        for plan, prep, sha in built:
            slug = plan["slug"]
            st = {
                "slug": slug, "when": datetime.now().strftime("%Y-%m-%d %H:%M"), "branch": WAITING, "commit": sha, "tip": tip,
                "fingerprint": prep["fingerprint"], "preview": f"{url}/watch/{slug}" if url else None, "preview_note": note,
                "changes": plan["changes"], "mp4": prep["set"].get("mp4"),
            }
            state_path(slug).parent.mkdir(parents=True, exist_ok=True)
            state_path(slug).write_text(json.dumps(st, indent=1))
            say(f"\n{slug}")
            for c in plan["changes"]:
                say(f"   • {c}")
            if prep.get("frame"):
                shown = DROP / "_previews" / f"{slug} - still taken from the film.jpg"
                shown.parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(prep["frame"], shown)
                say(f"   No still was given, so I took a frame from the film: {shown}")
                say("   If Matt wants a different one, he adds still.jpg to the folder and we preview again.")
            if url:
                say(f"   PREVIEW  {url}/watch/{slug}")
                say(f"   SHELF    {url}{shelf_page(plan)}")
        if not url:
            say(f"\nThe branch {WAITING} is pushed, but I could not get the link: {note}.")
        say("\nNot on the site yet. Matt can say yes to all of them or only some:")
        say(f"   drop.py publish {' '.join(p['slug'] for p, _, _ in built)} --matt-said-yes")
        git("checkout", "--quiet", "--force", "--detach", base_ref())
        return 1 if bad or failed else 0


def cmd_publish(args):
    slugs = list(dict.fromkeys(args.slugs))
    if not args.matt_said_yes:
        raise Stop("Publishing puts it on the site. Only do it after Matt has said yes to the preview of every film named, and then add --matt-said-yes.")
    with Lock():
        fetch()
        films, _shelves, plans = read_drop(slugs)
        states = {}
        for plan in plans:  # every folder has to pass before any of them goes up
            slug = plan["slug"]
            if plan["problems"]:
                report(plan)
                raise Stop(f"“{slug}” has a problem now, so nothing was published.")
            st = load_state(slug)
            if not st:
                raise Stop(f"“{slug}” has not been previewed yet, so nothing was published. Run preview first and show Matt the link.")
            if st["fingerprint"] != fingerprint(plan):
                raise Stop(f"The “{slug}” folder has changed since Matt saw the preview, so nothing was published. Preview it again first.")
            states[slug] = st
        preps = [prepare(p, films) for p in plans]  # everything is cached and already on R2; this only re-reads it
        for attempt in (1, 2):
            tip = None
            for plan, prep in zip(plans, preps):
                slug, st = plan["slug"], states[plan["slug"]]
                what = "; ".join(plan["changes"]) or "update"
                sha = apply(prep, "drop-publish", f"drop: {slug} — {what}\n\nFrom the Pipchi drop folder. Matt approved the preview ({st.get('preview') or st['commit'][:7]}).", tip)
                if not sha:
                    say(f"The site already has all of “{slug}”. Filing the folder under _done.")
                tip = sha or tip
            if not tip:
                break
            r = git("push", "--quiet", "origin", f"{tip}:refs/heads/{BASE}", check=False)  # one push, so one new copy of the site
            if r.returncode == 0:
                break
            if attempt == 2:
                raise Stop(f"GitHub would not take the push to {BASE}:\n{r.stderr.strip()[-400:]}")
            fetch()  # someone else pushed in the meantime: start again from the newer site
        fetch()
        git("checkout", "--quiet", "--force", "--detach", base_ref())
        for plan in plans:
            slug = plan["slug"]
            dest = DROP / "_done" / f"{slug} {datetime.now().strftime('%Y-%m-%d %H%M')}"
            dest.parent.mkdir(parents=True, exist_ok=True)
            shutil.move(str(DROP / slug), str(dest))
            state_path(slug).unlink(missing_ok=True)
            (DROP / "_previews" / f"{slug} - still taken from the film.jpg").unlink(missing_ok=True)
            say(f"Published “{plan.get('title', slug)}” to the {BASE} branch. The folder is filed at: {dest}")
        # A preview branch goes once no film still waits on it.
        still_used = {(load_state(f.name) or {}).get("branch") for f in drop_folders()}
        for branch in {st["branch"] for st in states.values()} - still_used:
            if branch.startswith("drop/"):
                git("push", "--quiet", "origin", "--delete", branch, check=False)
        if BASE == "main":
            say("Vercel puts main live in about a minute:")
            for plan in plans:
                say(f"   {LIVE_SITE}/watch/{plan['slug']}")
            say("Check there before telling Matt it is done.")
        else:
            url, note = vercel_preview(tip) if tip else (None, "")
            say(f"Note: {BASE} is not what www.pipchi.com serves. Its own address: {url or '(' + note + ')'}")
    return 0


def cmd_status(args):
    fetch()
    films, shelves, plans = read_drop()
    rows, yt, no_poster, no_captions = [], [], [], []
    order = []
    for label, (where, _shape, _f) in SHELVES.items():
        for s in shelf_list(json.loads(json.dumps(shelves)), where):
            if isinstance(s, str) and s not in order:
                order.append((s, label))
    seen = {s for s, _ in order}
    order += [(s, None) for s in films if s not in seen]
    for slug, label in order:
        f = films.get(slug)
        if not f:
            continue
        if f.get("mp4", "").startswith(f"{PUBLIC_BASE}/{PREFIX}"):
            src = "our copy (R2)"
        elif f.get("mp4"):
            src = "our copy (R2, older place)"
        else:
            src = "YouTube"
            yt.append(slug)
        if not f.get("poster"):
            no_poster.append(slug)
        rows.append((slug, pretty_shelf(label), clock(f.get("seconds", 0)), src, "poster" if f.get("poster") else "lettered still", "captions" if f.get("captions") else "-"))

    if args.json:
        print(json.dumps({
            "branch": BASE, "drop": str(DROP),
            "films": [dict(zip(("slug", "shelf", "runtime", "plays_from", "poster", "captions"), r)) for r in rows],
            "waiting": [{**p, "state": load_state(p["slug"])} for p in plans],
        }, indent=1))
        return 0

    say(f"ON THE SITE  (branch {BASE}" + ("" if BASE == "main" else "; www.pipchi.com still serves main, without the Theatre") + ")")
    w = [max(len(str(r[i])) for r in rows + [("film", "shelf", "length", "plays from", "poster", "captions")]) for i in range(6)]
    for r in [("film", "shelf", "length", "plays from", "poster", "captions")] + rows:
        say("  " + "  ".join(str(c).ljust(w[i]) for i, c in enumerate(r)))
    say()
    say(f"IN THE DROP  ({DROP})")
    if not plans:
        say("  Nothing waiting.")
    for p in plans:
        say()
        report(p, load_state(p["slug"]))
    done = sorted((DROP / "_done").iterdir(), key=lambda p: p.stat().st_mtime, reverse=True)[:5] if (DROP / "_done").is_dir() else []
    if done:
        say()
        say("LATELY PUBLISHED")
        for d in done:
            say(f"  {d.name}")
    say()
    say("WHAT NEEDS DOING")
    todo, ready = [], []
    for p in plans:
        st = load_state(p["slug"])
        if p["problems"]:
            todo.append(f"Matt: fix the “{p['slug']}” folder ({p['problems'][0]})")
        elif st and st.get("fingerprint") == fingerprint(p):
            todo.append(f"Matt: look at the “{p['slug']}” preview and say yes or no — {st.get('preview') or 'link not found'}")
        else:
            ready.append(p["slug"])
    if ready:
        todo.append(f"Marconi: preview {', '.join(ready)} together, in one run (drop.py preview {' '.join(ready)})")
    if yt:
        todo.append(f"{len(yt)} films still play from YouTube and want their film file dropped: {', '.join(yt)}")
    if no_poster:
        todo.append(f"{len(no_poster)} films have no real poster yet: {', '.join(no_poster)}")
    for t in todo or ["Nothing. The drop is empty and every film has its own copy and its poster."]:
        say(f"  • {t}")
    return 0


def main():
    ap = argparse.ArgumentParser(description="The Pipchi drop folder: a film in a folder goes on the site.")
    sub = ap.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("status", help="what is on the site, what is waiting, what to do next")
    s.add_argument("--json", action="store_true")
    s.set_defaults(fn=cmd_status)
    s = sub.add_parser("check", help="read the folders and report. Changes nothing.")
    s.add_argument("slugs", nargs="*")
    s.set_defaults(fn=cmd_check)
    s = sub.add_parser("preview", help="check, prepare, upload, and build one preview for everything waiting")
    s.add_argument("slugs", nargs="*")
    s.set_defaults(fn=cmd_preview)
    s = sub.add_parser("publish", help="put previewed folders on the site, together (only after Matt's yes to each)")
    s.add_argument("slugs", nargs="+")
    s.add_argument("--matt-said-yes", action="store_true")
    s.set_defaults(fn=cmd_publish)
    args = ap.parse_args()
    try:
        sys.exit(args.fn(args))
    except Stop as e:
        say(f"\nSTOPPED: {e}")
        sys.exit(2)


if __name__ == "__main__":
    main()
