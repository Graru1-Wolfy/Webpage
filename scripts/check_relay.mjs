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
  if (target.endsWith("/players/181188/records")) {
    return jsonResponse([
      { map_name: "jump_beef", class: "soldier", type: "map", duration: 10, rank: 20, completion_count: 100, points: 1, placement: 15, tier: 1, rating: 1, name: "secret", demo_id: 9 },
      { map_name: "jump_beef", class: "demoman", type: "map", duration: 12, placement: 1, points: 1001, tier: 1, rating: 1, rank: 1, completion_count: 50 },
      { map_name: "jump_bottom", class: "soldier", type: "map", duration: 4, placement: 15, points: 2.5, tier: 2, rating: 4, rank: 8, completion_count: 8 },
      { map_name: "jump_open", class: "soldier", type: "map", duration: null },
      { map_name: "../etc", class: "soldier", type: "map", duration: 1 },
      { map_name: "jump_course", class: "soldier", type: "course", duration: 1, placement: 11, points: 0.5, tier: 1, rating: 4, rank: 3, completion_count: 9 }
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
  { map: "jump_beef", class: "soldier", type: "map", tier: 1, rating: 1, placement: 15, group: "G5", bottom: false, points: 1, duration: 10 },
  { map: "jump_beef", class: "demoman", type: "map", tier: 1, rating: 1, placement: 1, group: "WR", bottom: false, points: 1001, duration: 12 },
  { map: "jump_bottom", class: "soldier", type: "map", tier: 2, rating: 4, placement: 15, group: "G5", bottom: true, points: 2.5, duration: 4 },
  { map: "jump_course", class: "soldier", type: "course", tier: 1, rating: 4, placement: 11, group: "G1", bottom: false, points: 0.5, duration: 1 }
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
  "https://api.tempusplaza.com/players/181188/records",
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
assert("records survive a map catalog miss", mapsDown.status === 200 && partial.records.length === 4 && partial.maps.length === 0);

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

var badGroup = await handleRequest(
  request("POST", "https://relay.example/group-times", "https://graru1-wolfy.github.io", JSON.stringify({ class: "both", cuts: [] })),
  function () { throw new Error("should not fetch"); }
);
assert("group time rejects an unknown class", badGroup.status === 400);

var kvStore = Object.create(null);
var snapshotEnv = {
  SNAPSHOTS: {
    get: function (key) { return Promise.resolve(kvStore[key] || null); },
    put: function (key, value) { kvStore[key] = value; return Promise.resolve(); }
  }
};
var snapRes = await handleRequest(
  request("GET", "https://relay.example/servers/tempus", "https://graru1-wolfy.github.io"),
  function (url) {
    if (String(url) !== "https://tempus2.xyz/api/v0/servers/statusList") throw new Error("unexpected " + url);
    return jsonResponse([
      {
        server_info: { name: "A", ipAddr: "1.1.1.1", port: 27015, hidden: false, country: "US" },
        game_info: { hostname: "A live", currentMap: "jump_beef", playerCount: 1, maxPlayers: 24, users: [{ name: "alice", steamid: "STEAM" }] }
      },
      {
        server_info: { name: "B", ipAddr: "2.2.2.2", port: 27015, hidden: false },
        game_info: { hostname: "B live", currentMap: "jump_apex", playerCount: 0, maxPlayers: 24, users: [] }
      },
      {
        server_info: { name: "C", ipAddr: "3.3.3.3", port: 27015, hidden: false },
        game_info: null
      },
      {
        server_info: { name: "D", ipAddr: "4.4.4.4", port: 27015, hidden: false },
        game_info: { hostname: "D", currentMap: "jump_x", playerCount: 0, maxPlayers: 24, users: [] }
      },
      {
        server_info: { name: "E", ipAddr: "5.5.5.5", port: 27015, hidden: false },
        game_info: { hostname: "E", currentMap: "jump_y", playerCount: 0, maxPlayers: 24, users: [] }
      },
      {
        server_info: { name: "hidden", ipAddr: "9.9.9.9", port: 27015, hidden: true },
        game_info: { hostname: "nope", currentMap: "jump_z", playerCount: 1, maxPlayers: 24, users: [{ name: "secret" }] }
      }
    ]);
  },
  snapshotEnv
);
var snap = await snapRes.json();
assert("tempus snapshot status", snapRes.status === 200);
assert("tempus snapshot caches", snapRes.headers.get("Cache-Control") === "public, max-age=60");
assert("tempus snapshot size", Array.isArray(snap.servers) && snap.servers.length === 5);
assert("tempus roster names only", snap.servers[0].playerList[0].name === "alice" && JSON.stringify(snap).indexOf("STEAM") === -1);
assert("tempus drops hidden", JSON.stringify(snap).indexOf("9.9.9.9") === -1);
assert("tempus stores kv", typeof kvStore["tempus-servers"] === "string");

if (!failed) console.log("relay checks passed");
process.exitCode = failed;
