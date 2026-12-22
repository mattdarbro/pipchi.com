/**
 * THE CATALOGUE: everything the Theatre, the Library and the Wireless show.
 *
 * ── WHERE THINGS LIVE ───────────────────────────────────────────────────────
 * FILMS are data, one file each:  films/<slug>.json   (the file name is the
 * film's address, /watch/<slug>). The shelves and the order the posters hang
 * in are in  films/_shelves.json.
 *
 * Nobody edits those by hand as a rule. A film goes up from the drop folder:
 *   python3 tools/drop.py status      what is on the site and what is waiting
 *   python3 tools/drop.py preview     check, prepare, upload, build a preview
 *   python3 tools/drop.py publish <slug>     only after Matt says yes
 * See tools/DROP.md.
 *
 * What a film file can hold (drop.py writes all of it):
 *   title, kind, seconds, blurb        always
 *   mp4       the film's address on R2. When it is set, the page plays it.
 *   youtube   a YouTube id. Played only when there is no mp4; otherwise kept
 *             as a record of where else the film is.
 *   tall      true for a 9:16 film
 *   still     the picture on the screen before it plays (default
 *             /images/house/films/<slug>.jpg)
 *   card      a 16:9 picture for link previews, when the still is not 16:9
 *   poster    a real poster. It carries its own title, so nothing is lettered
 *             over it.
 *   captions  a .vtt file, same site
 *   trailer   the film's trailer on R2
 *   credits   [["Music", "Little Crooked Town"]]
 *   note      the maker's note, two or three sentences in Matt's voice
 *   makingOf  slug of the making-of film on the Maker tab
 *   souvenir  { kind, text, cta, href, image }  one small thing to take home
 *   comments  [{ who, from, says }]  a word from the characters
 *   next      { slug, by, line }  the ONE recommendation
 *   genre, style, world, width, height, version   kept, not shown yet
 *
 * A film that is not out yet sits on a shelf in _shelves.json as
 * { soon: true, title, kind }. The card leaves by itself when a film (or a
 * series) with the same title arrives.
 *
 * BOOKS and the writing desk are still below, edited by hand. After any
 * change:  node tools/build.mjs  and commit what it rewrote.
 * ─────────────────────────────────────────────────────────────────────────────
 */
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const FILMS = join(dirname(fileURLToPath(import.meta.url)), "..", "films");
const read = (name) => {
  try {
    return JSON.parse(readFileSync(join(FILMS, name), "utf8"));
  } catch (e) {
    throw new Error(`films/${name} could not be read: ${e.message}`);
  }
};

export const films = readdirSync(FILMS)
  .filter((n) => n.endsWith(".json") && !n.startsWith("_"))
  .sort()
  .map((n) => ({ slug: n.slice(0, -5), ...read(n) }));

// ── The shelves, in the order they hang ─────────────────────────────────────
export const { shows, shorts, maker } = read("_shelves.json");

// ── The Library ─────────────────────────────────────────────────────────────
export const books = [
  {
    title: "Table Seven",
    line: "A Mr. Chester mystery · Book one",
    cover: "/images/house/books/table-seven.jpg",
    href: "https://www.amazon.com/dp/B0HMSDWM18",
    links: [
      ["On Amazon", "https://www.amazon.com/dp/B0HMSDWM18"],
      ["Audiobook", "https://books.apple.com/us/audiobook/table-seven/id6839667281"],
    ],
  },
  {
    title: "Solve for X",
    line: "A Mr. Chester mystery · Book two",
    cover: "/images/house/books/solve-for-x.jpg",
    href: "https://www.amazon.com/dp/B0HMSDWM18",
    links: [["On Amazon", "https://www.amazon.com/dp/B0HMSDWM18"]],
  },
  {
    title: "The Keeper at Bellweather",
    line: "Novella · goes with the film Bellweather",
    cover: "/images/house/books/bellweather.jpg",
    href: "/bellweather",
    links: [
      ["The book", "/bellweather"],
      ["Audiobook", "https://books.apple.com/us/audiobook/the-keeper-at-bellweather/id6839667735"],
    ],
  },
  {
    title: "Admit It",
    line: "The Strange Tale of Depsey the Rabbit",
    cover: "/images/house/books/admit-it.jpg",
    href: "https://www.amazon.com/dp/B0HDWQ7JL1",
    links: [
      ["Kindle", "https://www.amazon.com/dp/B0HDWQ7JL1"],
      ["Paperback", "https://www.amazon.com/dp/B0HF822DQ3"],
      ["Audiobook", "https://books.apple.com/us/audiobook/admit-it/id6839667032"],
    ],
  },
];

export const desk = [
  { title: "The Restoration Wing", line: "A novel, and a film to go with it" },
  { title: "The next Mr. Chester mystery", line: "Book three" },
  { title: "Hope in the Ink", line: "A companion to Admit It" },
  { title: "The Friends of George Washington's Father", line: "The next novel. The room is set.", href: "/george-washingtons-father" },
];

// ── Which doors are open ────────────────────────────────────────────────────
// A closed door shows on the front page as "Coming soon" and its pages are not
// built. Turn one to true, run the build, and that part of the site goes up.
export const open = { theatre: false, library: false, wireless: false, rides: false };

// ── Open now ────────────────────────────────────────────────────────────────
// The rooms that were already up before the new front door. They keep their
// addresses; this list is how a visitor finds them while the rest is built.
export const rooms = [
  { title: "Written On Me", line: "A short film. Watched by itself, in the dark.", href: "/writtenonme", go: "Watch" },
  { title: "Save My Shorts", line: "A little picture house. Short films, danced in.", href: "/save-my-shorts", go: "Step in" },
  { title: "No Agenda", line: "Four people arguing about Pipchi. LLM Larry too.", href: "/no-agenda", go: "Sit in" },
  { title: "Thirty Minutes Away", line: "A podcast. One short story, read out loud, and the talk around it.", href: "/thirty-minutes-away", go: "Listen" },
  { title: "3580", line: "Tallwood's record shop: music, videos, The Coat, Walt Is Here.", href: "/3580", go: "Browse" },
  { title: "Found Universes", line: "Dr. Wally Boffin's three volumes: Italy, Brazil and Victorian lo-fi.", href: "/found-universes", go: "Open the door" },
  { title: "The Keeper at Bellweather", line: "A crooked little town. The book and the film.", href: "/bellweather", go: "Visit" },
  { title: "The Friends of George Washington's Father", line: "The next novel, in the works now. The room is set.", href: "/george-washingtons-father", go: "Step inside" },
  { title: "Pipchi Park", line: "A little dark ride through the worlds. The poster is up.", href: "/park", go: "See the poster" },
];
