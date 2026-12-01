import { handleRequest } from "../relay/worker.mjs";

var failed = 0;

function assert(name, condition) {
  if (!condition) {
    console.error("FAIL " + name);
    failed = 1;
  }
}

function request(method, url, origin, body) {
  return new Request(url, {
    method: method,
    headers: origin ? { Origin: origin, "Content-Type": "application/json" } : { "Content-Type": "application/json" },
    body: method === "GET" || method === "OPTIONS" ? undefined : body
  });
}

function jsonResponse(body, status) {
  return Promise.resolve(new Response(JSON.stringify(body), {
    status: status || 200,
    headers: { "Content-Type": "application/json" }
  }));
}

var calls = [];
function fetchOk(url) {
  var target = String(url);
  calls.push(target);
  if (target.endsWith("/players/181188/all-records")) {
    return jsonResponse([
      { map_name: "jump_beef", map_id: 1, class: "soldier", type: "map", index: null, duration: 10, rank: 20, completion_count: 100, points: 1, placement: 15, tier: 1, rating: 1, name: "secret", demo_id: 9 },
      { map_name: "jump_beef", map_id: 1, class: "demoman", type: "map", index: null, duration: 12, placement: 1, points: 1001, tier: 1, rating: 1, rank: 1, completion_count: 50 },
      { map_name: "jump_bottom", map_id: 2, class: "soldier", type: "map", index: null, duration: 4, placement: 15, points: 2.5, tier: 2, rating: 4, rank: 8, completion_count: 8 },
      { map_name: "jump_open", class: "soldier", type: "map", duration: null },
      { map_name: "../etc", class: "soldier", type: "map", duration: 1 },
      { map_name: "jump_course", map_id: 3, zone_id: 9, class: "soldier", type: "course", index: 1, duration: 1, placement: 11, points: 0.5, tier: 1, rating: 4, rank: 3, completion_count: 9 },
      { map_name: "jump_bonus", map_id: 4, zone_id: 11, class: "demoman", type: "bonus", index: 2, duration: 2, placement: 15, points: 0.2, tier: 1, rating: 4, rank: 40, completion_count: 40 }
    ]);
  }
  if (target === "https://api.tempusplaza.com/maps/courses") {
    return jsonResponse([
      {
        id: 2, index: 1, map_id: 1, map_name: "jump_beef",
        soldier_tier: 1, demoman_tier: 1, soldier_rating: 1, demoman_rating: 3,
        soldier_completion_count: 10, demoman_completion_count: 4, intended_class: 3
      }
    ]);
  }
  if (target === "https://api.tempusplaza.com/maps/bonuses") {
    return jsonResponse([
      {
        id: 11, index: 1, map_id: 1, map_name: "jump_beef",
        soldier_tier: 1, demoman_tier: 1, soldier_rating: 2, demoman_rating: 4,
        soldier_completion_count: 8, demoman_completion_count: 3, intended_class: 3
      }
    ]);
  }
  if (target.endsWith("/players/181188/ranks")) {
    return jsonResponse([{ soldier_rank: 4, soldier_points: 10.5, demoman_rank: 1, demoman_points: 3, overall_rank: 2 }]);
  }
  if (target === "https://api.tempusplaza.com/maps") {
    return jsonResponse([{
      name: "jump_beef",
      soldier_tier: 1,
      demoman_tier: 1,
      soldier_rating: 1,
      demoman_rating: 3,
      authors: "hidden",
      tags: [
        { id: 1, name: "Mixed", color: "#fff", class: "both" },
        { name: "<script>", class: "soldier" }
      ]
    }]);
  }
  if (target === "https://api.tempusplaza.com/players/data/points/total/points/2/1") {
    return jsonResponse([
      [{ amount: 12.5, name: "neighbor", steam_avatar: "https://example.invalid/secret.png" }],
      [{ amount: 1, name: "other" }],
      []
    ]);
  }
  return jsonResponse({ error: "unexpected " + target }, 404);
}

var allowed = await handleRequest(
  request("POST", "https://relay.example/player-records", "https://graru1-wolfy.github.io", JSON.stringify({ id: 181188 })),
  fetchOk
);
var payload = await allowed.json();
assert("status 200", allowed.status === 200);
assert("no store", allowed.headers.get("Cache-Control") === "private, no-store");
assert("cors origin", allowed.headers.get("Access-Control-Allow-Origin") === "https://graru1-wolfy.github.io");
assert("finished runs keep class group and points", JSON.stringify(payload.records) === JSON.stringify([
  { map: "jump_beef", class: "soldier", type: "map", index: null, tier: 1, rating: 1, placement: 15, group: "G5", bottom: false, points: 1, duration: 10, map_id: 1 },
  { map: "jump_beef", class: "demoman", type: "map", index: null, tier: 1, rating: 1, placement: 1, group: "WR", bottom: false, points: 1001, duration: 12, map_id: 1 },
  { map: "jump_bottom", class: "soldier", type: "map", index: null, tier: 2, rating: 4, placement: 15, group: "G5", bottom: true, points: 2.5, duration: 4, map_id: 2 },
  { map: "jump_course", class: "soldier", type: "course", index: 1, tier: 1, rating: 4, placement: 11, group: "G1", bottom: false, points: 0.5, duration: 1, map_id: 3, zone_id: 9 },
  { map: "jump_bonus", class: "demoman", type: "bonus", index: 2, tier: 1, rating: 4, placement: 15, group: "G5", bottom: true, points: 0.2, duration: 2, map_id: 4, zone_id: 11 }
]));
assert("map tags stripped", JSON.stringify(payload.maps) === JSON.stringify([{
  name: "jump_beef",
  soldier_tier: 1,
  demoman_tier: 1,
  soldier_rating: 1,
  demoman_rating: 3,
  tags: [{ name: "Mixed", class: "both" }]
}]));
assert("next rank is only the points total", JSON.stringify(payload.ranks) === JSON.stringify({
  soldier: { rank: 4, points: 10.5, next_points: 12.5 },
  demoman: { rank: 1, points: 3, next_points: null }
}));
var packed = JSON.stringify(payload);
assert("drops names and demos", packed.indexOf("secret") === -1 && packed.indexOf("neighbor") === -1 && packed.indexOf("demo_id") === -1);
assert("upstream urls", calls.join("\n") === [
  "https://api.tempusplaza.com/players/181188/all-records",
  "https://api.tempusplaza.com/players/181188/ranks",
  "https://api.tempusplaza.com/maps",
  "https://api.tempusplaza.com/players/data/points/total/points/2/1"
].join("\n"));

var evil = await handleRequest(
  request("POST", "https://relay.example/player-records", "https://evil.example", JSON.stringify({ id: 181188 })),
  function () { throw new Error("should not fetch"); }
);
assert("rejects other sites", evil.status === 403 && !evil.headers.get("Access-Control-Allow-Origin"));

var local = await handleRequest(
  request("POST", "https://relay.example/player-records", "http://127.0.0.1:8080", JSON.stringify({ id: "181188" })),
  fetchOk
);
assert("allows local preview", local.status === 200);

var injected = await handleRequest(
  request("POST", "https://relay.example/player-records", "https://graru1-wolfy.github.io", JSON.stringify({ id: "181188/../maps" })),
  function () { throw new Error("should not fetch"); }
);
assert("rejects path injection", injected.status === 400);

var missing = await handleRequest(
  request("GET", "https://relay.example/player-records", "https://graru1-wolfy.github.io"),
  function () { throw new Error("should not fetch"); }
);
assert("rejects get", missing.status === 405);

var preflight = await handleRequest(
  request("OPTIONS", "https://relay.example/player-records", "https://graru1-wolfy.github.io"),
  function () { throw new Error("should not fetch"); }
);
assert("preflight", preflight.status === 204 && preflight.headers.get("Access-Control-Allow-Methods").indexOf("POST") !== -1);

var mapsDown = await handleRequest(
  request("POST", "https://relay.example/player-records", "https://graru1-wolfy.github.io", JSON.stringify({ id: 181188 })),
  function (url) {
    if (String(url) === "https://api.tempusplaza.com/maps") return jsonResponse({ error: "down" }, 500);
    return fetchOk(url);
  }
);
var partial = await mapsDown.json();
assert("records survive a map catalog miss", mapsDown.status === 200 && partial.records.length === 5 && partial.maps.length === 0);

var timed = await handleRequest(
  request("POST", "https://relay.example/group-times", "https://graru1-wolfy.github.io", JSON.stringify({
    class: "soldier",
    cuts: [{ id: 7, rank: 11 }, { id: 7, rank: 11 }, { id: "no", rank: 3 }]
  })),
  function (url) {
    var target = String(url);
    if (target !== "https://api.tempusplaza.com/maps/7/null/records/soldier/10/6") throw new Error("unexpected " + target);
    return jsonResponse([
      { rank: 11, duration: 40.5, name: "hidden", placement: 11 },
      { rank: 12, duration: 41, name: "other" }
    ]);
  }
);
var times = await timed.json();
assert("group time is the cutoff rank only", timed.status === 200 && JSON.stringify(times) === JSON.stringify({
  times: [{ id: 7, rank: 11, duration: 40.5 }]
}));
assert("group time drops names", JSON.stringify(times).indexOf("hidden") === -1 && JSON.stringify(times).indexOf("other") === -1);

var zoneTimed = await handleRequest(
  request("POST", "https://relay.example/group-times", "https://graru1-wolfy.github.io", JSON.stringify({
    class: "demoman",
    cuts: [{ id: 9, rank: 4, type: "course", index: 2 }, { id: 9, rank: 8, type: "bonus", index: 1 }]
  })),
  function (url) {
    var target = String(url);
    if (target === "https://api.tempusplaza.com/maps/9/null/course/demoman/2/records/3/6") {
      return jsonResponse([{ rank: 4, duration: 12.25 }]);
    }
    if (target === "https://api.tempusplaza.com/maps/9/null/bonus/demoman/1/records/7/6") {
      return jsonResponse([{ rank: 8, duration: 33.5 }]);
    }
    throw new Error("unexpected " + target);
  }
);
var zoneTimes = await zoneTimed.json();
assert("group time supports course and bonus cutoffs", zoneTimed.status === 200 && JSON.stringify(zoneTimes) === JSON.stringify({
  times: [
    { id: 9, rank: 4, duration: 12.25, type: "course", index: 2 },
    { id: 9, rank: 8, duration: 33.5, type: "bonus", index: 1 }
  ]
}));

var badGroup = await handleRequest(
  request("POST", "https://relay.example/group-times", "https://graru1-wolfy.github.io", JSON.stringify({ class: "both", cuts: [] })),
  function () { throw new Error("should not fetch"); }
);
assert("group time rejects an unknown class", badGroup.status === 400);

var academy = await handleRequest(
  request("POST", "https://relay.example/academy-status", "https://graru1-wolfy.github.io", JSON.stringify({
    addresses: ["185.107.97.9:27015", "bad", "185.107.97.9:27015"]
  })),
  function (url) {
    var target = String(url);
    if (target !== "https://www.gametracker.com/server_info/185.107.97.9:27015/") throw new Error("unexpected " + target);
    // Mirror real GameTracker markup: online roster lives inside blocknew666;
    // TOP 10 is a separate historical table that must not pollute the live roster.
    return Promise.resolve(new Response(
      '<span id="HTML_num_players">2</span>/<span id="HTML_max_players">24</span>' +
        '<div id="HTML_curr_map">jump_academy2_rc9a</div>' +
        '<div id="HTML_online_players">' +
        '<div class="blocknew blocknew666"><div class="blocknewhdr">ONLINE PLAYERS</div>' +
        '<a href="/player/Alpha/185.107.97.9:27015/">\n\t\tAlpha\n\t</a>' +
        '<a href="/player/Jalape%C3%B1o/185.107.97.9:27015/">Jalape&ntilde;o</a>' +
        "</div></div>" +
        '<div class="blocknew blocknew666"><div class="blocknewhdr">TOP 10 PLAYERS</div>' +
        '<a href="/player/GhostOffline/185.107.97.9:27015/">GhostOffline</a>' +
        "</div>",
      { status: 200, headers: { "Content-Type": "text/html" } }
    ));
  }
);
var academyBody = await academy.json();
assert("academy status 200", academy.status === 200);
assert("academy dedupes addresses", Array.isArray(academyBody.servers) && academyBody.servers.length === 1);
assert("academy map", academyBody.servers[0].map === "jump_academy2_rc9a");
assert(
  "academy roster",
  academyBody.servers[0].playerList.length === 2 &&
    academyBody.servers[0].playerList[0].name === "Alpha" &&
    academyBody.servers[0].playerList[1].name === "Jalapeño"
);
assert("academy query", academyBody.query === "gametracker-server_info");

var courses = await handleRequest(
  request("GET", "https://relay.example/maps/courses", "https://graru1-wolfy.github.io"),
  fetchOk
);
var coursesBody = await courses.json();
assert("courses catalog 200", courses.status === 200);
assert(
  "courses slim rows",
  Array.isArray(coursesBody.courses) &&
    coursesBody.courses.length === 1 &&
    coursesBody.courses[0].type === "course" &&
    coursesBody.courses[0].index === 1 &&
    coursesBody.courses[0].name === "jump_beef"
);

var bonuses = await handleRequest(
  request("GET", "https://relay.example/maps/bonuses", "https://graru1-wolfy.github.io"),
  fetchOk
);
var bonusesBody = await bonuses.json();
assert("bonuses catalog 200", bonuses.status === 200);
assert(
  "bonuses slim rows",
  Array.isArray(bonusesBody.bonuses) &&
    bonusesBody.bonuses.length === 1 &&
    bonusesBody.bonuses[0].type === "bonus" &&
    bonusesBody.bonuses[0].index === 1
);

if (!failed) console.log("relay checks passed");
process.exitCode = failed;
