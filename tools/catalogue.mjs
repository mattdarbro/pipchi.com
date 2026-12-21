/**
 * THE CATALOGUE: everything the Theatre, the Library and the Wireless show.
 *
 * ── HOW TO CHANGE THINGS ────────────────────────────────────────────────────
 * 1. Edit this file.
 * 2. Run:  node tools/build.mjs
 * 3. Commit what changed (this file and the pages it rewrote).
 *
 * A FILM needs: slug (its address, /watch/<slug>), title, kind, seconds, a
 * still at /images/house/films/<slug>.jpg (16:9), a line of blurb, and where
 * the picture comes from: either `youtube: "<video id>"` or `mp4: "<address>"`.
 *
 * Optional, and each one simply stays off the page until it is filled in:
 *   poster    a real 2:3 poster image, used instead of the cropped still
 *   credits   rows for the credits, e.g. [["Music", "Little Crooked Town"]]
 *   note      the maker's note, two or three sentences in Matt's voice
 *   makingOf  slug of the making-of film on the Maker tab
 *   souvenir  { kind, text, cta, href, image }  one small thing to take home
 *   comments  [{ who, from, says }]  a word from the characters
 *   next      { slug, by, line }  the ONE recommendation
 *
 * A film that is not out yet goes on a shelf as { soon: true, title, kind }.
 * ─────────────────────────────────────────────────────────────────────────────
 */

const SMS = "https://music.pipchi.com/SMS/";
const NA = "https://music.pipchi.com/NoAgenda/";

export const films = [
  // ── Shows ────────────────────────────────────────────────────────────────
  {
    slug: "bellweather",
    title: "Bellweather",
    kind: "Feature",
    seconds: 3492,
    youtube: "IZgmxBtOVfc",
    blurb:
      "A surveyor who can't leave a crooked thing alone comes to a village built wrong on purpose, and moves the one stone everyone warned him never to touch. It keeps coming back.",
    credits: [["Closing song", "Little Crooked Town"]],
    souvenir: {
      kind: "The book",
      image: "/images/house/books/bellweather.jpg",
      text: "The Keeper at Bellweather is a book as well. Take the crooked little town home and read it by a lamp.",
      cta: "Take it home",
      href: "/bellweather",
    },
    comments: [
      { who: "Mr. Chester", from: "The Mr. Chester Mysteries", says: "A fine piece of work. I should like a word with whoever rang that bell, purely as a formality." },
      { who: "Inspector Ambrose Fitch", from: "Ravensmoor", says: "I solved it in the first minute. I was wrong, naturally, but I did solve it." },
      { who: "Otto", from: "Rooftop pigeon, Otto at the Cinema", says: "Watched it through the projection window. Twice. The second time on purpose." },
    ],
    next: { slug: "the-muster-bell", by: "Mr. Chester", line: "If Bellweather stayed with you, this is the second bell. One suggestion, and only the one." },
  },
  {
    slug: "the-muster-bell",
    title: "The Muster Bell",
    kind: "Story",
    seconds: 857,
    youtube: "rsF8sE-DQn8",
    blurb:
      "Halloween night, 1931. Corra Ashworth came home to Blackdamp Hollow to bury her father and be gone by noon. There are eleven names to read aloud before the church bell strikes twelve.",
    souvenir: {
      kind: "A story, read aloud",
      text: "The Muster Bell began as a short story. Hear the whole of it read out loud on Thirty Minutes Away.",
      cta: "Take it home",
      href: "/thirty-minutes-away",
    },
    comments: [
      { who: "Mr. Chester", from: "The Mr. Chester Mysteries", says: "Eleven names before midnight. I counted along, and I would not have cared to be the twelfth." },
      { who: "Otto", from: "Rooftop pigeon, Otto at the Cinema", says: "I do not care for bells as a rule. This one I will allow." },
    ],
    next: { slug: "otto-at-the-cinema", by: "Mr. Chester", line: "After a night like that one, something small and warm. A pigeon, a projector and a little snow." },
  },
  {
    slug: "otto-at-the-cinema",
    title: "Otto at the Cinema",
    kind: "Story",
    seconds: 319,
    youtube: "ZwuuvJCXtQc",
    blurb:
      "Every night a pigeon named Otto watches the picture through the skylight of a little cinema he is quite certain he owns. Then one snowy evening the screen goes dark halfway through.",
    comments: [
      { who: "Otto", from: "Rooftop pigeon, and the owner", says: "A fair likeness. The cinema is mine, as the picture makes perfectly clear." },
      { who: "Inspector Ambrose Fitch", from: "Ravensmoor", says: "A projectionist goes missing and nobody sends for me. I have made a note of it." },
    ],
    next: { slug: "puppy-saves-the-night", by: "Otto", line: "A dog, I am told. I have agreed to overlook it. He keeps a good watch." },
  },
  {
    slug: "puppy-saves-the-night",
    title: "Puppy Saves the Night",
    kind: "Story",
    seconds: 844,
    youtube: "aFUsapf8nPM",
    blurb:
      "Every night Puppy walks the perimeter. Tonight something has come down into the yard that doesn't smell like anything on this earth, and he's the only one in the house who's noticed.",
    credits: [["From the short story by", "S. Robert Darbro"]],
    comments: [
      { who: "Inspector Ambrose Fitch", from: "Ravensmoor", says: "The dog noticed first. I noticed second, which in my line of work is very nearly the same thing." },
      { who: "Mr. Chester", from: "The Mr. Chester Mysteries", says: "One dog, one yard, one thing that does not belong. Simple arithmetic, and he was the only one who did it." },
    ],
    next: { slug: "autumn-lasted-all-year-long", by: "Mr. Chester", line: "The yard is safe. Now a song, and one more evening before the cold comes in." },
  },
  {
    slug: "autumn-lasted-all-year-long",
    title: "Autumn Lasted All Year Long",
    kind: "Story",
    seconds: 224,
    youtube: "V6aGnNQz3mk",
    blurb:
      "Return to Bellweather with a song. Cider at the stall, dancing in the leaves, and one more evening before the cold comes in.",
    comments: [
      { who: "Otto", from: "Rooftop pigeon, Otto at the Cinema", says: "The leaves come down and nobody sweeps them. Of this I approve." },
      { who: "Pirou", from: "Save My Shorts", says: "I danced in the aisle for this one. I dance for all of them, but for this one I meant it." },
    ],
    next: { slug: "bellweather", by: "Otto", line: "The song comes from a crooked little town. This is the town, and the whole hour of it." },
  },

  // ── Thursday Night Videos ────────────────────────────────────────────────
  {
    slug: "christmas-in-nairobi",
    title: "Christmas in Nairobi",
    kind: "Music video",
    seconds: 216,
    youtube: "uVztVAR2DTg",
    blurb:
      "Two men dressed as gorillas, one who forgot his costume and one real gorilla, all trying to play a Christmas carol. Only one of them thinks the song is about the bells.",
    credits: [
      ["Arranged, performed and recorded by", "Matt Darbro"],
      ["Jingle Bells", "James Lord Pierpont, 1857"],
      ["With a bow to", "Ernie Kovacs and the Nairobi Trio"],
    ],
    comments: [
      { who: "Tallwood", from: "Proprietor, 3580", says: "Three gorillas and a carol. I have sold worse records to better people." },
      { who: "Mr. Chester", from: "The Mr. Chester Mysteries", says: "Four players, and one of them is counting the bells. I know exactly how he feels." },
    ],
    next: { slug: "dial-it-up", by: "Tallwood", line: "Same fellow, a much older song. It waited twenty-one years for its picture." },
  },
  {
    slug: "dial-it-up",
    title: "Dial It Up",
    kind: "Music video",
    seconds: 121,
    youtube: "mYGpBsLJsQg",
    blurb:
      "On the surface it's a list song, one thing after another. But every line is a request, and by the end it isn't a list at all. It's a petition.",
    credits: [["Written, performed and produced by", "Matt Darbro"]],
    comments: [
      { who: "Tallwood", from: "Proprietor, 3580", says: "It's a list. Then it isn't. I would tell you more, but the index is two dollars." },
      { who: "Mr. Chester", from: "The Mr. Chester Mysteries", says: "I counted the words. I shall keep the total to myself." },
    ],
    next: { slug: "wife-of-my-youth", by: "Tallwood", line: "The staff had opinions about this next one. They were wrong. It's a love song and it means it." },
  },
  {
    slug: "wife-of-my-youth",
    title: "Wife of My Youth",
    kind: "Music video",
    seconds: 174,
    youtube: "6NBYYWS-29M",
    blurb: "A pop song about marriage and growing old together, shot like a classic epic.",
    credits: [["Song by", "Matt Darbro"]],
    comments: [
      { who: "Tallwood", from: "Proprietor, 3580", says: "The staff roasted it. I let them. Then I played it again after closing." },
      { who: "Pirou", from: "Save My Shorts", says: "A slow dance. Even I can manage a slow dance." },
    ],
    next: { slug: "bleach", by: "Tallwood", line: "I keep a projector in the back for this one. Sit with it." },
  },
  {
    slug: "bleach",
    title: "Bleach",
    kind: "Music video",
    seconds: 266,
    youtube: "WsD9gm6zUkQ",
    blurb:
      "A musical witness. Filmed in Palos Verdes, California, bleached out until there is nothing left to look at but the creatures we share the place with.",
    credits: [
      ["Written, produced and performed by", "Matt Darbro, 2014"],
      ["Filmed in", "Palos Verdes, California"],
    ],
    comments: [
      { who: "Tallwood", from: "Proprietor, 3580", says: "Some things you can't put on a record. Sit with it. Let it run twice if you need to." },
    ],
    next: { slug: "christmas-in-nairobi", by: "Tallwood", line: "And now for something with gorillas in it." },
  },

  // ── Shorts: No Agenda ────────────────────────────────────────────────────
  {
    slug: "annie-vs-old-guys-rule",
    title: "Annie vs. Old Guys Rule",
    kind: "No Agenda · Episode 1",
    seconds: 174,
    tall: true,
    mp4: NA + "annie-vs-old-guys-rule.mp4",
    still: "/images/no-agenda/annie-vs-old-guys-rule.jpg",
    blurb:
      "Somebody on the bench floated the idea that the old guys still run the show. Annie had thoughts. Several of them. Out loud.",
    comments: [{ who: "The control room", from: "No Agenda", says: "This is the one where the room finds out exactly where she stands, and nobody walks it back." }],
    next: { slug: "llm-larry-vs-the-vending-machine", by: "The control room", line: "Episode two. A language model meets a machine that takes cash only." },
  },
  {
    slug: "llm-larry-vs-the-vending-machine",
    title: "LLM Larry vs. The Vending Machine",
    kind: "No Agenda · Episode 2",
    seconds: 176,
    tall: true,
    mp4: NA + "llm-larry-vs-the-vending-machine.mp4",
    still: "/images/no-agenda/llm-larry-vs-the-vending-machine.jpg",
    blurb:
      "LLM Larry can summarize the internet, but he cannot get the machine to drop a bag of chips. A one-sided rivalry with a coil that won't spin.",
    comments: [{ who: "The control room", from: "No Agenda", says: "The bench does not help. The bench never helps." }],
    next: { slug: "matt-vs-the-ai-song-challenge", by: "The control room", line: "Episode three. The founder takes on his own machines." },
  },
  {
    slug: "matt-vs-the-ai-song-challenge",
    title: "M@ vs. The AI Song Challenge",
    kind: "No Agenda · Episode 3",
    seconds: 179,
    tall: true,
    mp4: NA + "matt-vs-the-ai-song-challenge.mp4",
    still: "/images/no-agenda/matt-vs-the-ai-song-challenge.jpg",
    blurb:
      "M@ runs a house full of AI tools, so the bench dares him to win a song challenge against one. Pride is on the line.",
    comments: [{ who: "The control room", from: "No Agenda", says: "Chad cheers for the machine just to watch M@ squirm, and LLM Larry offers to judge, which helps no one." }],
    next: { slug: "matt-vs-laptop", by: "The control room", line: "He did it again, on purpose, with a Launchpad. Seven minutes, one take." },
  },

  // ── Shorts: one-offs ─────────────────────────────────────────────────────
  {
    slug: "intentionally-wrong-machines",
    title: "Intentionally Wrong Machines",
    kind: "Short",
    seconds: 127,
    tall: true,
    mp4: SMS + "intentionally-wrong-machines.mp4",
    still: "/images/save-my-shorts/intentionally-wrong-machines.jpg",
    blurb: "A gaslit alley, gear-strapped dancers, sparks underfoot. Nothing here runs to spec.",
    comments: [{ who: "Pirou", from: "Save My Shorts", says: "Build it a little wrong on purpose and watch it move. Precision keeps time; the wrong machines keep the party." }],
    next: { slug: "he-stopped-drawing", by: "Pirou", line: "One more from my little picture house. It argues with quitting." },
  },
  {
    slug: "he-stopped-drawing",
    title: "He Stopped Drawing",
    kind: "Short",
    seconds: 163,
    tall: true,
    mp4: SMS + "he-stopped-drawing.mp4",
    still: "/images/save-my-shorts/he-stopped-drawing.jpg",
    blurb: "He put the pencil down. The sketchbook kept going without him.",
    comments: [{ who: "Pirou", from: "Save My Shorts", says: "I love this one because it argues with quitting. You can stop. The thing you started might keep going anyway." }],
    next: { slug: "table-12", by: "Pirou", line: "The best reservations are the ones somebody kept for you." },
  },
  {
    slug: "table-12",
    title: "Table 12",
    kind: "Short",
    seconds: 234,
    mp4: SMS + "table-12.mp4",
    still: "/images/save-my-shorts/table-12.jpg",
    blurb: "A woman in burgundy walks the length of a grand dining room toward one reserved table.",
    comments: [{ who: "Pirou", from: "Save My Shorts", says: "Most shorts are a single held breath; this one's a whole walk. Stay in your seat for it." }],
    next: { slug: "a-door-that-remembers", by: "Pirou", line: "Three doors in a row. None of them are exits." },
  },
  {
    slug: "a-door-that-remembers",
    title: "A Door That Remembers",
    kind: "Short",
    seconds: 244,
    mp4: SMS + "a-door-that-remembers.mp4",
    still: "/images/save-my-shorts/a-door-that-remembers.jpg",
    blurb: "Three doors, three worlds: a rain-slick alley, a steaming stone bath, a warm little pantry. Step through and the house remembers you back.",
    comments: [{ who: "Pirou", from: "Save My Shorts", says: "That's a thing worth saving: a little film that treats a door like it has a heart." }],
    next: { slug: "intentionally-wrong-machines", by: "Pirou", line: "And if you want to dance on the way out, this is basically my anthem." },
  },

  // ── Maker ────────────────────────────────────────────────────────────────
  {
    slug: "matt-vs-laptop",
    title: "Matt vs. Laptop",
    kind: "Explainer",
    seconds: 420,
    youtube: "UGb5_oNWVaE",
    blurb:
      "A laptop fills a grid with thirty-two sounds Matt has never heard. The screen faces you, not him. He has to find them and make a song, live, in one take.",
    comments: [
      { who: "Tallwood", from: "Proprietor, 3580", says: "A machine picked the sounds and a man had to go and find them. That's every session I ever sat in on." },
    ],
    next: { slug: "dial-it-up", by: "Tallwood", line: "Now hear one he wrote the slow way, in 2005." },
  },
];

// ── The shelves, in the order they hang ─────────────────────────────────────
export const shows = {
  nowShowing: [
    "bellweather",
    "the-muster-bell",
    "otto-at-the-cinema",
    "puppy-saves-the-night",
    "autumn-lasted-all-year-long",
    // A film with a room of its own keeps its room.
    { room: "/writtenonme", title: "Written On Me", kind: "Short film · its own room", still: "/images/writtenonme/hero-watching-room.jpg" },
  ],
  // The trailer shelf: one trailer, playing quietly.
  trailer: {
    youtube: "GRrsm_i3dmg",
    tall: true,
    still: "/images/house/films/the-restoration-wing.jpg",
    title: "The Restoration Wing",
    blurb:
      "In a city where the sick are healed by looking at art, three outcasts who patched themselves together with scrap break into the gallery to ruin its opening night.",
    when: "Coming to the theatre in early 2027",
    // film: "the-restoration-wing",   ← set this once the film has a page, and the "Watch the film" button appears
  },
  thursday: ["christmas-in-nairobi", "dial-it-up", "wife-of-my-youth", "bleach"],
};

export const shorts = {
  series: [
    {
      title: "No Agenda",
      line: "Four people arguing about Pipchi, and LLM Larry too. Start at one.",
      all: { href: "/no-agenda", label: "All the episodes, in order" },
      items: ["annie-vs-old-guys-rule", "llm-larry-vs-the-vending-machine", "matt-vs-the-ai-song-challenge"],
      labels: ["Episode 1", "Episode 2", "Episode 3"],
    },
  ],
  soon: [{ title: "As Is", kind: "A micro drama told in about forty small episodes", pill: "Being made" }],
  oneOffs: ["intentionally-wrong-machines", "he-stopped-drawing", "table-12", "a-door-that-remembers"],
  oneOffsAll: { href: "/save-my-shorts", label: "More at Pirou's picture house" },
};

export const maker = {
  makingOf: [
    { soon: true, title: "The making of Bellweather", kind: "Goes with Bellweather", pill: "On the bench" },
    { soon: true, title: "The making of The Muster Bell", kind: "Goes with The Muster Bell", pill: "On the bench" },
    { soon: true, title: "The making of Merry and Misinterpreted", kind: "Goes with Merry and Misinterpreted", pill: "On the bench" },
  ],
  explainers: ["matt-vs-laptop"],
};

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
      ["The film", "/watch/bellweather"],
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
