# The Pipchi drop folder

A film goes on the site from a folder. Nobody edits code.

## What Matt does

Open the `drop` share on falcon and go into **Pipchi Drop**. Make one folder per film. The folder's name becomes the film's address, so `otto-at-the-cinema` is `/watch/otto-at-the-cinema`. Small letters and dashes only.

```
Pipchi Drop/
  otto-at-the-cinema/
    film.mp4        or .mov, any size
    poster.png      2:3 for Shows, 9:16 for Wander, 16:9 for Maker Videos
    film.txt        the details, below
    still.jpg       optional, 16:9, for link previews (for a tall film, a tall still is its cover)
    trailer.mp4     optional
    captions.srt    optional (.vtt works too)
```

`film.txt`. Only the first four lines are needed for a new film:

```
Title: Otto at the Cinema
Kind: Story
Shelf: Now showing
Blurb: Every night a pigeon named Otto watches the picture through the skylight.

Credits: Music = Matt Darbro; Voices = ...
Note: Two or three sentences in Matt's voice on how it was made.
Next: puppy-saves-the-night
Next by: Otto
Next line: A dog, I am told. I have agreed to overlook it.
Comment: Otto | Rooftop pigeon | A fair likeness.
Genre: comedy, winter
Style: black and white
World: Pipchi Stories
Youtube: ZwuuvJCXtQc
Goes with: bellweather
When: Coming early 2027
```

- **Shelves:** Now showing, Coming attractions, Music Videos, 3580, Dr. Boffin, WPIP, Little Folk: Big Country, No Agenda, As Is, Dr. Rhythm, Detours, Explainers, The making of.
- **Comment** can appear several times, one line per character.
- **Youtube** is only a record of where else the film is. The page plays our own copy.
- **Goes with** is for a making-of: it names the film it is about.
- **Explainers** and **The making of** both hang on one shelf at the foot of the Shows page, “From the workbench”. Use `Kind: Maker Video`. The shelf is hidden until there is a film on it.
- **Wander** (`/theatre/wander`) plays tall films full screen, one after another. Every film there has one home: a series (No Agenda, As Is, Dr. Rhythm) or **Detours**, for stories that stand alone. Use `Kind: Microstory`, or `Kind: Loop` for a short moody one that Get Lost spaces out between stories. Every film there loops until the visitor moves on. **Get Lost** shuffles everything by itself. **Moods** are put together by hand in `films/_shelves.json` under `shorts.moods`: `{ "title": "Rain", "line": "...", "items": ["slug", "slug"] }`. A series marked `inOrder` only offers its first episode to Get Lost.
- **When** is for a trailer: it shows under the poster and on the trailer's page.
- Genre, Style and World are kept but not shown yet.

**A trailer for something still being made** is a folder of its own ending in `-trailer`, like `little-folk-big-country-trailer`, so the show's own address stays free. The trailer is `film.mp4`, with `Kind: Trailer`, `Shelf: Coming attractions` and the show's own title. It leaves the shelf by itself when a film with the same title goes up; its page stays. The shelf is hidden when it is empty.

**A series** has a page of its own, `/series/3580`: the trailer on top, then every episode that is up, in order. Nothing plays until an episode is picked. The shelf's name is the series' name, so `Shelf: 3580` adds an episode to the end of the list. A series shows up with its first episode and stays hidden until then. Its line, and an optional `"poster"` of its own (the first episode's is used otherwise), are in `films/_shelves.json`.

**A trailer for a series** is the same kind of folder as any trailer: `3580-trailer`, holding `film.mp4` and a `film.txt` with `Kind: Trailer`, `Shelf: Coming attractions` and the series' own title, `Title: 3580`. The series page finds it by that title and plays it at the top, quietly, with a button for the sound. Wide (16:9) for a series on the Shows page, tall (9:16) for one in Wander. Until there is one, the poster stands there.

**Changing a film that is already up:** the folder holds only what is changing. A folder called `bellweather` with just `poster.png` in it swaps the poster and touches nothing else. A `film.txt` with only a `Blurb:` line changes only the blurb.

Then tell Marconi it is there, or ask him what is waiting.

## What the command does

On falcon it is `/conductors/marconi/drop`.

| | |
|---|---|
| `drop status` | every film on the site, where it plays from, whether it has a poster; what is in the drop; what needs doing next |
| `drop check [slug]` | reads the folders and says what is wrong in plain words. Changes nothing. |
| `drop preview [slug ...]` | checks, makes the web copies, uploads them to R2, builds the pages for **everything waiting** on one branch and prints one preview, with a link per film. No names means every folder in the drop. |
| `drop publish <slug ...> --matt-said-yes` | puts the named folders on the site's branch in one push and files them under `_done`. Name only the films Matt said yes to; the rest keep waiting. |

What it keeps to:

- A folder that fails its check changes nothing.
- The originals are only read. The web copy is H.264 and AAC, `yuv420p`, up to 1080p and never bigger than the original, with the index at the front so it starts quickly and can be skipped through.
- Video goes to R2 (`pipchi-music`, under `Films/`), never into the repo. Each file's name carries a short fingerprint of the original, so a replaced film is never served from an old cache. Posters, stills and captions go in the repo, named the same way.
- Runtime, width and height come from the file. Nobody types them.
- If there is no still, a frame is taken from the film and a copy is left in `Pipchi Drop/_previews/` for Matt to look at.
- Until `publish`, everything is on one branch called `drop/waiting`, one commit per film. If a run stops halfway, the site has not changed.
- **Films travel together.** Each push makes Vercel keep another whole copy of the site, and the free plan holds 10 GB in all. Ten films previewed one at a time are ten copies; ten in one run are one. So wait until the folders are in, run `preview` once, and `publish` the approved ones in one command.
- A film that will not build is left out and named; the others still get their preview.
- `publish` checks every named folder first. If one fails, none goes up.
- Running anything twice is safe: finished work is recognised and skipped.
- `publish` refuses a folder that was never previewed, or that changed after its preview.
- Nothing is ever deleted from R2 or YouTube.

A new film goes first on its shelf. Episodes of a series (3580, Dr. Boffin, No Agenda and the rest) go last, in order. To change the order, edit `films/_shelves.json`.

## Not done by the command

- The **trailer shelf** on the Shows page is one hand-picked trailer, in `films/_shelves.json` under `shows.trailer`. A dropped `trailer.mp4` is uploaded and its address saved in the film's file; putting it on the shelf is a one-line edit (`"mp4": "<that address>"`).
- **Souvenirs** ("something to take home") are edited in the film's JSON file.
- Books and the writing desk are still in `tools/catalogue.mjs`.

## Setting it up (already done on falcon)

- The drop's own clone of this repo: `/conductors/marconi/sites/pipchi-drop`. It carries the marker file `.git/pipchi-drop-owned`; the command will only rewrite a working copy that has it.
- Its Python (with boto3): `/conductors/marconi/dropvenv`.
- Settings: `~/.config/pipchi-drop/env`. Which folder, which branch is "the site" (`PIPCHI_BASE`), which bucket. The R2 key is read from there (`FILMS_R2_ACCESS_KEY_ID`, `FILMS_R2_SECRET_ACCESS_KEY`), or failing that from `/conductors/.env`. **Keys never go in this repo. It is public.**
- When version one becomes the live site, change `PIPCHI_BASE` to `main`.
