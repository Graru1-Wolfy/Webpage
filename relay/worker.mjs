// Forwards one player's finished Tempus Plaza runs and the public map tags.
// The player id stays in the request body so the URL path is not a lookup list.
// Tempus server snapshots (HTTP statusList → roster) are stored in KV on a cron.
// Steam A2S is UDP and cannot run in Workers; Academy still uses Pages A2S JSON.

var PLAZA = "https://api.tempusplaza.com/";
var TEMPUS = "https://tempus2.xyz/api/v0";
var TEMPUS_SNAPSHOT_KEY = "tempus-servers";

var ALLOWED_ORIGINS = {
  "https://graru1-wolfy.github.io": true
};

function allowedOrigin(origin) {
  if (ALLOWED_ORIGINS[origin]) return true;
  try {
    var url = new URL(origin);
    return url.protocol === "http:" && (url.hostname === "localhost" || url.hostname === "127.0.0.1");
  } catch (error) {
    return false;
  }
}

function corsHeaders(origin) {
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Accept",
    "Access-Control-Max-Age": "600",
    "Vary": "Origin"
  };
}

function reply(body, status, origin) {
  var headers = {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff"
  };
  if (origin && allowedOrigin(origin)) {
    Object.assign(headers, corsHeaders(origin));
  }
  return new Response(JSON.stringify(body), { status: status, headers: headers });
}

function playerId(value) {
  var id = String(value == null ? "" : value).trim();
  return /^[1-9][0-9]{0,9}$/.test(id) ? id : "";
}

function groupName(placement) {
  var value = Math.floor(Number(placement));
  if (value === 1) return "WR";
  if (value >= 2 && value <= 10) return "TT";
  if (value >= 11 && value <= 15) return "G" + (value - 10);
  return "";
}

function wholeNumber(value, min, max) {
  if (typeof value !== "number" || !isFinite(value)) return null;
  var number = Math.floor(value);
  if (number < min || number > max) return null;
  return number;
}

function pointsNumber(value) {
  return typeof value === "number" && isFinite(value) ? value : null;
}

function finishedRuns(rows) {
  if (!Array.isArray(rows)) return null;
  var records = [];
  for (var i = 0; i < rows.length; i++) {
    var row = rows[i];
    if (!row || (row.type !== "map" && row.type !== "course" && row.type !== "bonus")) continue;
    if (row.class !== "soldier" && row.class !== "demoman") continue;
    if (typeof row.duration !== "number") continue;
    if (typeof row.map_name !== "string" || !/^[A-Za-z0-9_]+$/.test(row.map_name)) continue;
    var placement = wholeNumber(row.placement, 1, 15);
    var duration = typeof row.duration === "number" && isFinite(row.duration) && row.duration >= 0 && row.duration < 100000
      ? row.duration
      : null;
    if (duration == null) continue;
    records.push({
      map: row.map_name,
      class: row.class,
      type: row.type,
      tier: wholeNumber(row.tier, 1, 10),
      rating: wholeNumber(row.rating, 1, 4),
      placement: placement,
      group: groupName(placement),
      bottom: typeof row.rank === "number" && typeof row.completion_count === "number" && row.rank === row.completion_count,
      points: pointsNumber(row.points),
      duration: duration
    });
  }
  return records;
}

function publicMaps(rows) {
  if (!Array.isArray(rows)) return [];
  var maps = [];
  for (var i = 0; i < rows.length; i++) {
    var map = rows[i];
    if (!map || typeof map.name !== "string" || !/^[A-Za-z0-9_]+$/.test(map.name)) continue;
    var tags = [];
    var source = Array.isArray(map.tags) ? map.tags : [];
    for (var t = 0; t < source.length; t++) {
      var tag = source[t];
      var name = tag && typeof tag.name === "string" ? tag.name.trim() : "";
      if (!name || name.length > 40 || !/^[A-Za-z0-9][A-Za-z0-9 .'+_-]*$/.test(name)) continue;
      var tagClass = tag.class === "soldier" || tag.class === "demoman" || tag.class === "both" || tag.class === "extra" ? tag.class : "";
      var color = tag && typeof tag.color === "string" && /^#[0-9A-Fa-f]{6}$/.test(tag.color) ? tag.color : "";
      var tagEntry = { name: name };
      if (tagClass) tagEntry.class = tagClass;
      if (color) tagEntry.color = color;
      tags.push(tagEntry);
    }
    var entry = {
      name: map.name,
      soldier_tier: wholeNumber(map.soldier_tier, 1, 10),
      demoman_tier: wholeNumber(map.demoman_tier, 1, 10),
      soldier_rating: wholeNumber(map.soldier_rating, 1, 4),
      demoman_rating: wholeNumber(map.demoman_rating, 1, 4),
      tags: tags
    };
    var id = wholeNumber(map.id, 1, 10000000);
    if (id) entry.id = id;
    var intended = wholeNumber(map.intended_class, 1, 9);
    if (intended) entry.intended_class = intended;
    var courses = wholeNumber(map.course_count, 0, 100000);
    var bonuses = wholeNumber(map.bonus_count, 0, 100000);
    if (courses != null) entry.course_count = courses;
    if (bonuses != null) entry.bonus_count = bonuses;
    var solCompletions = wholeNumber(map.soldier_completion_count, 0, 10000000);
    var demCompletions = wholeNumber(map.demoman_completion_count, 0, 10000000);
    if (solCompletions != null) entry.soldier_completions = solCompletions;
    if (demCompletions != null) entry.demoman_completions = demCompletions;
    if (typeof map.date_added === "number" && isFinite(map.date_added) && map.date_added > 0) {
      entry.date_added = Math.floor(map.date_added);
    }
    if (Array.isArray(map.authors)) {
      var authors = [];
      for (var a = 0; a < map.authors.length; a++) {
        var author = map.authors[a];
        if (author && typeof author.name === "string" && author.name.trim()) authors.push(author.name.trim());
      }
      if (authors.length) entry.authors = authors;
    }
    var groups = ["1", "2", "3", "4"];
    for (var g = 0; g < groups.length; g++) {
      var soldierCut = wholeNumber(map["soldier_group_" + groups[g] + "_cutoff"], 1, 10000000);
      var demomanCut = wholeNumber(map["demoman_group_" + groups[g] + "_cutoff"], 1, 10000000);
      if (soldierCut) entry["soldier_g" + groups[g]] = soldierCut;
      if (demomanCut) entry["demoman_g" + groups[g]] = demomanCut;
    }
    maps.push(entry);
  }
  return maps;
}

function classStanding(body, rankKey, pointsKey) {
  var row = Array.isArray(body) ? body[0] : null;
  if (!row) return null;
  var rank = wholeNumber(row[rankKey], 1, 10000000);
  var points = pointsNumber(row[pointsKey]);
  if (rank == null || points == null) return null;
  return { rank: rank, points: points, next_points: null };
}

async function readJson(fetchImpl, url, limit) {
  try {
    var response = await fetchImpl(url, {
      method: "GET",
      headers: {
        Accept: "application/json",
        "Cache-Control": "no-store",
        "User-Agent": "tf2-hub-relay/1.0"
      },
      cf: { cacheTtl: 0, cacheEverything: false }
    });
    if (!response || !response.ok) return null;
    var text = await response.text();
    if (text.length > limit) return null;
    return JSON.parse(text);
  } catch (error) {
    return null;
  }
}

function groupCuts(raw) {
  var body;
  try {
    body = JSON.parse(raw);
  } catch (error) {
    return null;
  }
  var jumpClass = body && (body.class === "soldier" || body.class === "demoman") ? body.class : "";
  var list = body && Array.isArray(body.cuts) ? body.cuts : null;
  if (!jumpClass || !list) return null;
  var cuts = [];
  var seen = Object.create(null);
  for (var i = 0; i < list.length && cuts.length < 40; i++) {
    var row = list[i];
    var id = wholeNumber(row && row.id, 1, 10000000);
    var rank = wholeNumber(row && row.rank, 1, 10000000);
    if (!id || !rank) continue;
    var key = id + ":" + rank;
    if (seen[key]) continue;
    seen[key] = true;
    cuts.push({ id: id, rank: rank });
  }
  return { class: jumpClass, cuts: cuts };
}

async function groupTimes(fetchImpl, raw, origin) {
  var parsed = groupCuts(raw);
  if (!parsed) return reply({ error: "Expected group cutoffs." }, 400, origin);
  var times = [];
  var index = 0;
  async function next() {
    while (index < parsed.cuts.length) {
      var cut = parsed.cuts[index++];
      var data = await readJson(
        fetchImpl,
        PLAZA + "maps/" + cut.id + "/null/records/" + parsed.class + "/" + (cut.rank - 1) + "/6",
        100000
      );
      if (!Array.isArray(data)) continue;
      var duration = null;
      for (var i = 0; i < data.length; i++) {
        var row = data[i];
        if (!row || row.rank !== cut.rank || typeof row.duration !== "number" || !isFinite(row.duration)) continue;
        duration = row.duration;
        break;
      }
      if (duration == null) continue;
      times.push({ id: cut.id, rank: cut.rank, duration: duration });
    }
  }
  var workers = [];
  for (var n = 0; n < 6; n++) workers.push(next());
  await Promise.all(workers);
  return reply({ times: times }, 200, origin);
}

async function nextPoints(fetchImpl, rank, classIndex) {
  if (typeof rank !== "number" || rank <= 1) return null;
  var offset = Math.floor(rank) - 2;
  if (offset < 0) return null;
  var data = await readJson(
    fetchImpl,
    PLAZA + "players/data/points/total/points/" + offset + "/1",
    200000
  );
  var list = data && data[classIndex];
  var row = list && list[0];
  return row && typeof row.amount === "number" ? row.amount : null;
}

async function publicMapCatalog(fetchImpl, origin) {
  var data = await readJson(fetchImpl, PLAZA + "maps", 4000000);
  if (!Array.isArray(data)) {
    return reply({ error: "Tempus Plaza did not return maps." }, 502, origin);
  }
  return reply({ maps: publicMaps(data) }, 200, origin);
}

function normalizeAddress(host, port) {
  if (typeof host !== "string" || !host || typeof port !== "number" || !isFinite(port)) return "";
  var cleaned = host.trim();
  if (!/^[A-Za-z0-9.-]+$/.test(cleaned)) return "";
  var p = Math.floor(port);
  if (p < 1 || p > 65535) return "";
  return cleaned + ":" + p;
}

function tempusPlayerList(users) {
  if (!Array.isArray(users)) return [];
  var list = [];
  for (var i = 0; i < users.length; i++) {
    var user = users[i];
    var name = user && typeof user.name === "string" ? user.name.replace(/\s+/g, " ").trim() : "";
    if (!name) continue;
    list.push({ name: name.slice(0, 64) });
  }
  return list;
}

function tempusServerRows(servers) {
  if (!Array.isArray(servers)) return null;
  var rows = [];
  var seen = Object.create(null);
  for (var i = 0; i < servers.length; i++) {
    var item = servers[i];
    var info = item && item.server_info;
    if (!info || typeof info !== "object" || info.hidden) continue;
    var address = normalizeAddress(info.ipAddr || info.addr, info.port);
    if (!address || seen[address]) continue;
    seen[address] = true;
    var game = item.game_info;
    var country = typeof info.country === "string" ? info.country : "";
    var fallbackName = typeof info.name === "string" ? info.name : address;
    if (!game || typeof game !== "object") {
      rows.push({
        name: fallbackName,
        address: address,
        map: "",
        players: 0,
        maxPlayers: null,
        online: false,
        password: null,
        playerList: [],
        country: country,
        location: ""
      });
      continue;
    }
    var playerList = tempusPlayerList(game.users);
    var players = wholeNumber(game.playerCount, 0, 128);
    if (players == null) players = playerList.length;
    rows.push({
      name: typeof game.hostname === "string" && game.hostname.trim() ? game.hostname.trim() : fallbackName,
      address: address,
      map: typeof game.currentMap === "string" ? game.currentMap : "",
      players: players,
      maxPlayers: wholeNumber(game.maxPlayers, 0, 128),
      online: true,
      password: null,
      playerList: playerList,
      country: country,
      location: ""
    });
  }
  return rows.length >= 5 ? rows : null;
}

function isoNow() {
  return new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
}

async function buildTempusSnapshot(fetchImpl) {
  var servers = await readJson(fetchImpl, TEMPUS + "/servers/statusList", 2000000);
  var rows = tempusServerRows(servers);
  if (!rows) return null;
  return {
    source: TEMPUS + "/servers/statusList",
    query: "tempus-statusList",
    retrieved: isoNow(),
    note: "Map, counts, and player names from Tempus statusList (HTTP). Refreshed by the Jump HUB Cloudflare Worker cron. Steamids are not included.",
    servers: rows
  };
}

async function refreshTempusSnapshot(env, fetchImpl) {
  if (!env || !env.SNAPSHOTS) throw new Error("SNAPSHOTS binding missing");
  var payload = await buildTempusSnapshot(fetchImpl);
  if (!payload) throw new Error("Tempus statusList invalid");
  await env.SNAPSHOTS.put(TEMPUS_SNAPSHOT_KEY, JSON.stringify(payload));
  return payload;
}

async function readTempusSnapshot(env, fetchImpl, refreshIfMissing) {
  if (!env || !env.SNAPSHOTS) return null;
  var raw = await env.SNAPSHOTS.get(TEMPUS_SNAPSHOT_KEY);
  if (raw) {
    try {
      var parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.servers) && parsed.servers.length >= 5) return parsed;
    } catch (error) {
      /* refresh below */
    }
  }
  if (!refreshIfMissing) return null;
  try {
    return await refreshTempusSnapshot(env, fetchImpl);
  } catch (error) {
    return null;
  }
}

async function serveTempusSnapshot(env, fetchImpl, origin) {
  var payload = await readTempusSnapshot(env, fetchImpl, true);
  if (!payload) return reply({ error: "Tempus server snapshot unavailable." }, 503, origin);
  var headers = {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "public, max-age=60",
    "X-Content-Type-Options": "nosniff"
  };
  if (origin && allowedOrigin(origin)) Object.assign(headers, corsHeaders(origin));
  return new Response(JSON.stringify(payload), { status: 200, headers: headers });
}

export async function handleRequest(request, fetchImpl, env) {
  var origin = request.headers.get("Origin") || "";
  var allowed = allowedOrigin(origin);
  if (request.method === "OPTIONS") {
    if (!allowed) return new Response(null, { status: 403 });
    return new Response(null, { status: 204, headers: corsHeaders(origin) });
  }
  var path = new URL(request.url).pathname;
  if (
    path !== "/player-records" &&
    path !== "/group-times" &&
    path !== "/maps" &&
    path !== "/servers/tempus"
  ) {
    return reply({ error: "Not found." }, 404, origin);
  }
  if (!allowed) return reply({ error: "Origin not allowed." }, 403, "");

  // GET /maps avoids CORS preflight for the public catalog.
  if (path === "/maps" && (request.method === "GET" || request.method === "POST")) {
    return publicMapCatalog(fetchImpl, origin);
  }
  if (path === "/servers/tempus" && request.method === "GET") {
    return serveTempusSnapshot(env, fetchImpl, origin);
  }
  if (request.method !== "POST") return reply({ error: "Method not allowed." }, 405, origin);

  var raw;
  try {
    raw = await request.text();
  } catch (error) {
    return reply({ error: "Expected a player id." }, 400, origin);
  }
  if (path === "/group-times") {
    if (raw.length > 4000) return reply({ error: "Expected group cutoffs." }, 400, origin);
    return groupTimes(fetchImpl, raw, origin);
  }
  if (raw.length > 64) return reply({ error: "Expected a player id." }, 400, origin);
  var id = "";
  try {
    id = playerId(JSON.parse(raw).id);
  } catch (error) {
    id = "";
  }
  if (!id) return reply({ error: "Expected a player id." }, 400, origin);

  var fetched = await Promise.all([
    readJson(fetchImpl, PLAZA + "players/" + id + "/records", 1500000),
    readJson(fetchImpl, PLAZA + "players/" + id + "/ranks", 200000),
    readJson(fetchImpl, PLAZA + "maps", 4000000)
  ]);
  var records = finishedRuns(fetched[0]);
  if (!records) return reply({ error: "Tempus Plaza did not return records." }, 502, origin);

  var soldier = classStanding(fetched[1], "soldier_rank", "soldier_points");
  var demoman = classStanding(fetched[1], "demoman_rank", "demoman_points");
  if (soldier) soldier.next_points = await nextPoints(fetchImpl, soldier.rank, 0);
  if (demoman) demoman.next_points = await nextPoints(fetchImpl, demoman.rank, 1);

  return reply({
    records: records,
    maps: publicMaps(fetched[2]),
    ranks: {
      soldier: soldier,
      demoman: demoman
    }
  }, 200, origin);
}

export default {
  fetch: function (request, env) {
    return handleRequest(request, fetch, env);
  },
  scheduled: function (event, env, ctx) {
    ctx.waitUntil(
      refreshTempusSnapshot(env, fetch).catch(function (error) {
        console.error("tempus snapshot refresh failed", String(error && error.message ? error.message : error));
      })
    );
  }
};
