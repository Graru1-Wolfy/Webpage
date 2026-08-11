/* Jump HUB — Learn / Mechanics / Resources content data */

/** @typedef {{ title: string, blurb: string, href: string, meta?: string, accent?: string, disciplines?: string[], startHere?: boolean }} LearnItem */
/** @typedef {{ id: string, title: string, blurb: string, items: LearnItem[] }} LearnTrack */

/** Sequenced Learn tracks (paths, not a flat dump). */
export const LEARN_TRACKS = [
  {
    id: "soldier",
    title: "Soldier path",
    blurb: "Basic rocket jump → wallclimbs → habits. Start here if you are new to Sol.",
    items: [
      {
        title: "Soldier beginner path",
        blurb: "Basic rocket jump → wallclimbs → first Tempus beginner maps.",
        href: "https://jump.tf/tf2-jump-tutorial-1-soldier-jumping-the-basic-rocket-jump/",
        meta: "Path · Rocket",
        accent: "sol",
        disciplines: ["rocket"],
        startHere: true,
      },
      {
        title: "Wallclimbs & wallshots",
        blurb: "Climb faces and punch off walls once the basic jump feels reliable.",
        href: "https://jump.tf/tf2-soldier-jumping-tutorial-2-wallclimbs-and-wallshots/",
        meta: "Tutorial · Rocket",
        accent: "sol",
        disciplines: ["rocket"],
      },
      {
        title: "Rocket Jumping 101",
        blurb: "Classic jump.tf overview covering aim, crouch timing, and early habits.",
        href: "https://jump.tf/tf2-rocket-jumping-101/",
        meta: "Guide · Rocket",
        accent: "sol",
        disciplines: ["rocket"],
      },
    ],
  },
  {
    id: "demo",
    title: "Demo path",
    blurb: "Sticky fundamentals, then a broader technique catalog.",
    items: [
      {
        title: "Demo sticky intro",
        blurb: "Place, arm, crouch-jump into det. Height, horizontal speed, and sticky count trade-offs.",
        href: "https://jump.tf/tf2-jump-tutorial-1-demo-jumping-basic-sticky-jumps/",
        meta: "Path · Demo",
        accent: "demo",
        disciplines: ["demo"],
        startHere: true,
      },
      {
        title: "Every jump catalog",
        blurb: "Steam guide covering soldier and demo techniques with examples and practice maps.",
        href: "https://steamcommunity.com/sharedfiles/filedetails/?id=2252621895",
        meta: "Guide · Rocket · Demo",
        accent: "overall",
        disciplines: ["rocket", "demo"],
      },
    ],
  },
  {
    id: "practice",
    title: "Practice & hubs",
    blurb: "Watch runs, join friendly servers, keep a wiki tab open.",
    items: [
      {
        title: "Reading a Tempus demo",
        blurb: "Find a run on Tempus Demos, watch route choice, then recreate on an empty server.",
        href: "https://tempus-demos.xyz/",
        meta: "Practice · Rocket · Demo",
        accent: "overall",
        disciplines: ["rocket", "demo"],
      },
      {
        title: "Jump Academy",
        blurb: "Community hub with news, practice servers, and a friendly on-ramp for new jumpers.",
        href: "https://jumpacademy.tf/",
        meta: "Hub · All",
        accent: "overall",
        disciplines: ["rocket", "demo", "mapping"],
      },
      {
        title: "TF2 Wiki — Jumping",
        blurb: "Official wiki reference for rocket jumps, sticky jumps, crouch, and class quirks.",
        href: "https://wiki.teamfortress.com/wiki/Jumping",
        meta: "Reference · All",
        accent: "overall",
        disciplines: ["rocket", "demo"],
      },
    ],
  },
  {
    id: "mapping",
    title: "Mapping path",
    blurb: "Hammer jump-map on-ramps after you can play the game you want to build.",
    items: [
      {
        title: "Jump mapping tutorials",
        blurb: "Afterglow’s beginner Hammer series and other jump.tf mapping write-ups.",
        href: "https://jump.tf/category/mapping-tutorials/",
        meta: "Path · Mapping",
        accent: "overall",
        disciplines: ["mapping"],
      },
    ],
  },
];

/** Flat list kept for any legacy consumers / tests. */
export const LEARN = LEARN_TRACKS.flatMap((t) => t.items);

export const MECHANICS = [
  {
    id: "bounce",
    title: "Bounce",
    blurb: "Land the same tick rocket damage applies so vertical speed carries instead of a hard stop.",
    detail:
      "Edges, C-taps, and hull size change the bounce window. Height setups are often built around a known bounce height — use a bounce checker, then test the same numbers on a live map. Prefer Gunboats while learning so self-damage does not hide timing mistakes.",
    meta: "Rocket",
    accent: "sol",
    disciplines: ["rocket"],
    links: [
      { label: "Fancy BCheck", href: "https://bjorn-martinsson.github.io/Fancy-BCheck/index.html" },
      { label: "TF2Simulator", href: "https://github.com/bjorn-martinsson/TF2Simulator" },
      { label: "Jump HUB Bounce tool", href: "#tools", nav: "tools", tool: "bounce" },
    ],
  },
  {
    id: "ctap",
    title: "C-tap",
    blurb: "Brief crouch near landing to shrink hull / adjust collision into bounces and tight heights.",
    detail:
      "The crouch window is short — tap, do not hold forever. Used into bounces, edgebugs, and height setups where standing collision would miss. Practice on beef-tier maps until the timing is muscle memory, then bring it into harder routes.",
    meta: "Rocket",
    accent: "sol",
    disciplines: ["rocket"],
    links: [
      { label: "TF2Simulator", href: "https://github.com/bjorn-martinsson/TF2Simulator" },
      { label: "Wiki — Jumping", href: "https://wiki.teamfortress.com/wiki/Jumping" },
    ],
  },
  {
    id: "pogo",
    title: "Pogo & speedshot",
    blurb: "Keep vertical or horizontal speed with chained rocket hits — the backbone of Sol movement.",
    detail:
      "Pogo keeps you airborne with timed shots under or behind you. Speedshots punch horizontal velocity for skips and sync setups. Aim and crouch timing matter more than spam — watch a Tempus demo of a map you play, then recreate one pogo sequence on an empty server.",
    meta: "Rocket",
    accent: "sol",
    disciplines: ["rocket"],
    links: [
      { label: "Rocket Jumping 101", href: "https://jump.tf/tf2-rocket-jumping-101/" },
      { label: "Tempus Demos", href: "https://tempus-demos.xyz/" },
    ],
  },
  {
    id: "wallclimb",
    title: "Wallclimb",
    blurb: "Climb vertical faces with wallshots — the second Soldier milestone after the basic jump.",
    detail:
      "Fire into the wall as you approach so the blast lifts you up the face. Wallshots (punching off the wall) set up skips and syncs. Learn on dedicated wallclimb maps before forcing climbs into full routes.",
    meta: "Rocket",
    accent: "sol",
    disciplines: ["rocket"],
    links: [
      {
        label: "Wallclimbs & wallshots",
        href: "https://jump.tf/tf2-soldier-jumping-tutorial-2-wallclimbs-and-wallshots/",
      },
      { label: "Every jump catalog", href: "https://steamcommunity.com/sharedfiles/filedetails/?id=2252621895" },
    ],
  },
  {
    id: "cjump",
    title: "C-jump & sync pairing",
    blurb: "Crouch-jump into a sync or bounce so hull and timing line up with the blast.",
    detail:
      "C-jump (jump + crouch) changes collision and often pairs with sync rockets or sticky stacks. Think of it as setting your body into the damage window — not a separate magic button. Practice the same sync with and without crouch to feel the difference.",
    meta: "Rocket · Demo",
    accent: "overall",
    disciplines: ["rocket", "demo"],
    links: [
      { label: "Wiki — Jumping", href: "https://wiki.teamfortress.com/wiki/Jumping" },
      { label: "Tempus Demos", href: "https://tempus-demos.xyz/" },
    ],
  },
  {
    id: "sync",
    title: "Sync",
    blurb: "Two damage sources land close enough to stack impulse — rockets or stickies.",
    detail:
      "Early learning: loud double detonations with clear feedback. Later routes may use quieter timings or different sticky counts. Sol syncs are usually double rockets; demo syncs stack sticky blasts (and sometimes pipes). Watch a Tempus demo of the map before inventing your own sync from scratch.",
    meta: "Rocket · Demo",
    accent: "overall",
    disciplines: ["rocket", "demo"],
    links: [
      { label: "Tempus Demos", href: "https://tempus-demos.xyz/" },
      { label: "Every jump catalog", href: "https://steamcommunity.com/sharedfiles/filedetails/?id=2252621895" },
    ],
  },
  {
    id: "sticky",
    title: "Sticky jump basics",
    blurb: "Place, arm, jump+crouch into det. Height and speed trade with sticky count and delay.",
    detail:
      "Standing on the sticky sends you up; offsetting gives horizontal travel. Crouch before det for much more distance. Pipe jumps are the other half of demo movement — learn both. Sticky Jumper removes self-damage for practice, but fall damage and timing still matter.",
    meta: "Demo",
    accent: "demo",
    disciplines: ["demo"],
    links: [
      { label: "jump.tf sticky intro", href: "https://jump.tf/tf2-jump-tutorial-1-demo-jumping-basic-sticky-jumps/" },
      { label: "Wiki — Jumping", href: "https://wiki.teamfortress.com/wiki/Jumping" },
    ],
  },
  {
    id: "sticky-spam",
    title: "Sticky spam & saturation",
    blurb: "Multiple stickies arm and det as a stack — height, saturation, and sync fuel for Demo.",
    detail:
      "Spam places a carpet or pile; saturation keeps enough stickies live for a route. Too many stickies waste ammo and clutter timing — learn clean 2–4 sticky patterns first, then watch demos for map-specific stacks. Charge delay and crouch still decide height.",
    meta: "Demo",
    accent: "demo",
    disciplines: ["demo"],
    links: [
      { label: "jump.tf sticky intro", href: "https://jump.tf/tf2-jump-tutorial-1-demo-jumping-basic-sticky-jumps/" },
      { label: "Tempus Demos", href: "https://tempus-demos.xyz/" },
    ],
  },
  {
    id: "cvars",
    title: "CVars & net",
    blurb: "Interp, rate, and HUD cvars change feel and feedback — verify names before shipping a cfg.",
    detail:
      "Bad interp or rate settings can make landings feel late or early. Prefer known jump / comfig baselines, then tweak one thing at a time. Use Jump HUB’s CFG tab for binds and runtest notes; use the comfig list when you are unsure a command exists.",
    meta: "Reference · All",
    accent: "overall",
    disciplines: ["mapping", "rocket", "demo"],
    links: [
      { label: "comfig CVar list", href: "https://docs.comfig.app/latest/tf2/cvarlist_win/" },
      { label: "Jump HUB CFG", href: "#cfg", nav: "cfg" },
    ],
  },
];

/** Display order + one-line blurbs for Resources groups. */
export const RESOURCE_GROUPS = [
  { id: "Network", blurb: "Live Tempus rankings, maps, servers, and demos." },
  { id: "Community", blurb: "Sites, forums, and practice hubs." },
  { id: "Docs", blurb: "Wiki, mapping write-ups, and command references." },
  { id: "Tools", blurb: "Bounce checkers, simulators, and editors." },
  { id: "Encyclopedia", blurb: "Jump Encyclopedia sheet links merged into Jump HUB." },
  { id: "Mapping", blurb: "Mapper-focused links from the community sheet." },
  { id: "Discord", blurb: "Community Discord invites from the encyclopedia." },
];

export const RESOURCE_TYPE_ORDER = RESOURCE_GROUPS.map((g) => g.id);

export const RESOURCES = [
  {
    title: "Tempus Network",
    blurb: "Official rankings, maps, servers, and profiles.",
    href: "https://tempus2.xyz/",
    meta: "Live",
    type: "Network",
    accent: "overall",
    disciplines: ["rocket", "demo"],
  },
  {
    title: "Tempus Plaza",
    blurb: "Maps, points, popularity, tier changes — companion view of the network.",
    href: "https://tempusplaza.com/",
    meta: "Browse",
    type: "Network",
    accent: "overall",
    disciplines: ["rocket", "demo"],
  },
  {
    title: "Tempus Demos",
    blurb: "Browse recorded demos, servers, and map runs across Tempus.",
    href: "https://tempus-demos.xyz/",
    meta: "Demos",
    type: "Network",
    accent: "overall",
    disciplines: ["rocket", "demo"],
  },
  {
    title: "jump.tf",
    blurb: "Tutorials, news, and the long-running TF2 jump community site.",
    href: "https://jump.tf/",
    meta: "Hub",
    type: "Community",
    accent: "overall",
    disciplines: ["rocket", "demo", "mapping"],
  },
  {
    title: "jump.tf forum",
    blurb: "Guides, mapping talk, Jump Jam, and resource megathreads.",
    href: "https://jump.tf/forum/index.php",
    meta: "Forum",
    type: "Community",
    accent: "overall",
    disciplines: ["rocket", "demo", "mapping"],
  },
  {
    title: "Jump Academy",
    blurb: "Practice servers, announcements, and community on-ramp.",
    href: "https://jumpacademy.tf/",
    meta: "Servers",
    type: "Community",
    accent: "overall",
    disciplines: ["rocket", "demo", "mapping"],
  },
  {
    title: "TF2 Wiki — Jumping",
    blurb: "Class jump rules, sticky / rocket notes, and crouch behavior.",
    href: "https://wiki.teamfortress.com/wiki/Jumping",
    meta: "Wiki",
    type: "Docs",
    accent: "overall",
    disciplines: ["rocket", "demo"],
  },
  {
    title: "Mapping tutorials",
    blurb: "jump.tf category — Afterglow series and Hammer jump-map write-ups.",
    href: "https://jump.tf/category/mapping-tutorials/",
    meta: "Mapping",
    type: "Docs",
    accent: "overall",
    disciplines: ["mapping"],
  },
  {
    title: "Mapping resource megathread",
    blurb: "Prefabs, Hammer++, asset packs, and mapper links on the jump.tf forum.",
    href: "https://jump.tf/forum/index.php/topic,3249.0.html",
    meta: "Mapping",
    type: "Docs",
    accent: "overall",
    disciplines: ["mapping"],
  },
  {
    title: "comfig CVar list",
    blurb: "Windows TF2 console variable reference — verify names before you ship a cfg.",
    href: "https://docs.comfig.app/latest/tf2/cvarlist_win/",
    meta: "CFG",
    type: "Docs",
    accent: "overall",
    disciplines: ["mapping", "rocket", "demo"],
  },
  {
    title: "Fancy BCheck",
    blurb: "Live bounce checker with height search and ranking preferences.",
    href: "https://bjorn-martinsson.github.io/Fancy-BCheck/index.html",
    meta: "Bounce",
    type: "Tools",
    accent: "sol",
    disciplines: ["rocket"],
  },
  {
    title: "TF2Simulator",
    blurb: "Python soldier simulation for movement bugs, C-taps, and bounce research.",
    href: "https://github.com/bjorn-martinsson/TF2Simulator",
    meta: "Research",
    type: "Tools",
    accent: "sol",
    disciplines: ["rocket"],
  },
  {
    title: "Hammer++",
    blurb: "Modern Hammer fork — preferred editor for many jump mappers.",
    href: "https://ficool2.github.io/HammerPlusPlus-Website/index.html",
    meta: "Mapping",
    type: "Tools",
    accent: "overall",
    disciplines: ["mapping"],
  },
  {
    title: "Jump Encyclopedia (ShadowOfLight)",
    blurb:
      "Community spreadsheet — soldier/demo map lists, binds, commands, guides, links, strats, and mapping refs. Bundled into Jump HUB data + CFG Library packs.",
    href: "https://docs.google.com/spreadsheets/d/1kL76rEPL2AtMSu5RWI2VtW5ZJ2QIQx61BNowdfN-09M/edit",
    meta: "Source",
    type: "Encyclopedia",
    accent: "overall",
    disciplines: ["rocket", "demo", "mapping"],
  },
];
