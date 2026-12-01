// Jump HUB Plaza relay — CORS-safe proxy for Tempus Plaza (+ Academy via GameTracker).
// Player id stays in the POST body (not the URL). No KV / D1 / Cache API writes.
//
// Sections:
//   1. CORS / replies
//   2. Shared parsers
//   3. Player records + ranks
//   4. Public maps / courses / bonuses
//   5. Group-time cutoffs
//   6. Jump Academy (GameTracker)
//   7. Request router

var PLAZA = "https://api.tempusplaza.com/";

var ALLOWED_ORIGINS = {
  "https://graru1-wolfy.github.io": true
};

// --- 1. CORS / replies ---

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

// --- 2. Shared parsers ---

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

// --- 3. Player records + ranks ---

function finishedRuns(rows) {
  if (!Array.isArray(rows)) return null;
  var best = Object.create(null);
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
    var zoneIndex = row.type === "map" ? null : wholeNumber(row.index, 1, 100);
    if (row.type !== "map" && zoneIndex == null) continue;
    var mapId = wholeNumber(row.map_id, 1, 10000000);
    var zoneId = wholeNumber(row.zone_id, 1, 10000000);
    var entry = {
      map: row.map_name,
      class: row.class,
      type: row.type,
      index: zoneIndex,
      tier: wholeNumber(row.tier, 1, 10),
      rating: wholeNumber(row.rating, 1, 4),
      placement: placement,
      group: groupName(placement),
      bottom: typeof row.rank === "number" && typeof row.completion_count === "number" && row.rank === row.completion_count,
      points: pointsNumber(row.points),
      duration: duration
    };
    if (mapId) entry.map_id = mapId;
    if (zoneId) entry.zone_id = zoneId;
    var key = entry.map + "|" + entry.type + "|" + (entry.index == null ? "0" : entry.index) + "|" + entry.class;
    var prev = best[key];
    if (!prev) {
      best[key] = entry;
      continue;
    }
    var prevPlace = typeof prev.placement === "number" ? prev.placement : 99;
    var nextPlace = typeof entry.placement === "number" ? entry.placement : 99;
    if (nextPlace < prevPlace || (nextPlace === prevPlace && entry.duration < prev.duration)) {
      best[key] = entry;
    }
  }
  var records = [];
  for (var keyName in best) {
    if (Object.prototype.hasOwnProperty.call(best, keyName)) records.push(best[keyName]);
  }
  return records;
}

// --- 4. Public maps / courses / bonuses ---

function publicZones(rows, zoneType) {
  if (!Array.isArray(rows)) return [];
  var zones = [];
  for (var i = 0; i < rows.length; i++) {
    var row = rows[i];
    if (!row || typeof row.map_name !== "string" || !/^[A-Za-z0-9_]+$/.test(row.map_name)) continue;
    var index = wholeNumber(row.index, 1, 100);
    var mapId = wholeNumber(row.map_id, 1, 10000000);
    if (!index || !mapId) continue;
    var entry = {
      type: zoneType,
      name: row.map_name,
      map_id: mapId,
      index: index,
      soldier_tier: wholeNumber(row.soldier_tier, 1, 10),
      demoman_tier: wholeNumber(row.demoman_tier, 1, 10),
      soldier_rating: wholeNumber(row.soldier_rating, 1, 4),
      demoman_rating: wholeNumber(row.demoman_rating, 1, 4)
    };
    var id = wholeNumber(row.id, 1, 10000000);
    if (id) entry.id = id;
    var intended = wholeNumber(row.intended_class, 1, 9);
    if (intended) entry.intended_class = intended;
    var solCompletions = wholeNumber(row.soldier_completion_count, 0, 10000000);
    var demCompletions = wholeNumber(row.demoman_completion_count, 0, 10000000);
    if (solCompletions != null) entry.soldier_completions = solCompletions;
    if (demCompletions != null) entry.demoman_completions = demCompletions;
    var groups = ["1", "2", "3", "4"];
    for (var g = 0; g < groups.length; g++) {
      var soldierCut = wholeNumber(row["soldier_group_" + groups[g] + "_cutoff"], 1, 10000000);
      var demomanCut = wholeNumber(row["demoman_group_" + groups[g] + "_cutoff"], 1, 10000000);
      if (soldierCut) entry["soldier_g" + groups[g]] = soldierCut;
      if (demomanCut) entry["demoman_g" + groups[g]] = demomanCut;
    }
    zones.push(entry);
  }
  return zones;
}

async function publicZoneCatalog(fetchImpl, zoneType, origin) {
  var path = zoneType === "bonus" ? "maps/bonuses" : "maps/courses";
  var data = await readJson(fetchImpl, PLAZA + path, 4000000);
  if (!Array.isArray(data)) {
    return reply({ error: "Tempus Plaza did not return " + zoneType + " zones." }, 502, origin);
  }
  var key = zoneType === "bonus" ? "bonuses" : "courses";
  var body = {};
  body[key] = publicZones(data, zoneType);
  return reply(body, 200, origin);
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

// --- 5. Group-time cutoffs ---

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
    var zoneType = row && (row.type === "course" || row.type === "bonus") ? row.type : "map";
    var zoneIndex = zoneType === "map" ? null : wholeNumber(row.index, 1, 100);
    if (zoneType !== "map" && zoneIndex == null) continue;
    var key = zoneType + ":" + id + ":" + (zoneIndex == null ? "0" : zoneIndex) + ":" + rank;
    if (seen[key]) continue;
    seen[key] = true;
    cuts.push({ id: id, rank: rank, type: zoneType, index: zoneIndex });
  }
  return { class: jumpClass, cuts: cuts };
}

function groupCutoffUrl(jumpClass, cut) {
  var offset = cut.rank - 1;
  if (cut.type === "course" && cut.index != null) {
    return PLAZA + "maps/" + cut.id + "/null/course/" + jumpClass + "/" + cut.index + "/records/" + offset + "/6";
  }
  if (cut.type === "bonus" && cut.index != null) {
    return PLAZA + "maps/" + cut.id + "/null/bonus/" + jumpClass + "/" + cut.index + "/records/" + offset + "/6";
  }
  return PLAZA + "maps/" + cut.id + "/null/records/" + jumpClass + "/" + offset + "/6";
}

async function groupTimes(fetchImpl, raw, origin) {
  var parsed = groupCuts(raw);
  if (!parsed) return reply({ error: "Expected group cutoffs." }, 400, origin);
  var times = [];
  var index = 0;
  async function next() {
    while (index < parsed.cuts.length) {
      var cut = parsed.cuts[index++];
      var data = await readJson(fetchImpl, groupCutoffUrl(parsed.class, cut), 100000);
      if (!Array.isArray(data)) continue;
      var duration = null;
      for (var i = 0; i < data.length; i++) {
        var row = data[i];
        if (!row || row.rank !== cut.rank || typeof row.duration !== "number" || !isFinite(row.duration)) continue;
        duration = row.duration;
        break;
      }
      // Window starts at rank-1; if exact rank is missing, use the first timed row.
      if (duration == null) {
        for (var j = 0; j < data.length; j++) {
          var fallback = data[j];
          if (!fallback || typeof fallback.duration !== "number" || !isFinite(fallback.duration)) continue;
          duration = fallback.duration;
          break;
        }
      }
      if (duration == null) continue;
      var entry = { id: cut.id, rank: cut.rank, duration: duration };
      if (cut.type === "course" || cut.type === "bonus") {
        entry.type = cut.type;
        if (cut.index != null) entry.index = cut.index;
      }
      times.push(entry);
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

// --- 6. Jump Academy (GameTracker) ---

function decodeBasicEntities(text) {
  return String(text || "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, "\"")
    .replace(/&#39;/gi, "'")
    .replace(/&ntilde;/gi, "ñ")
    .replace(/&Ntilde;/gi, "Ñ")
    .replace(/&#(\d+);/g, function (_m, code) {
      var n = Number(code);
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : "";
    })
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeServerAddress(value) {
  var text = String(value || "").trim();
  if (!/^[A-Za-z0-9.-]+:\d{1,5}$/.test(text)) return "";
  var parts = text.split(":");
  var port = Number(parts[1]);
  if (!Number.isFinite(port) || port < 1 || port > 65535) return "";
  return parts[0] + ":" + port;
}

function decodePlayerPathName(encoded) {
  try {
    return decodeURIComponent(String(encoded || "").replace(/\+/g, " ")).trim();
  } catch (error) {
    return "";
  }
}

function parseGameTrackerHtml(html) {
  if (typeof html !== "string" || !html) return null;
  var mapMatch = html.match(/id="HTML_curr_map"[^>]*>\s*([^<\s]+)/i);
  var playersMatch = html.match(/id="HTML_num_players"[^>]*>([^<]+)/i);
  var maxMatch = html.match(/id="HTML_max_players"[^>]*>([^<]+)/i);
  var map = mapMatch ? decodeBasicEntities(mapMatch[1]) : "";
  var players = playersMatch ? wholeNumber(Number(String(playersMatch[1]).trim()), 0, 128) : null;
  var maxPlayers = maxMatch ? wholeNumber(Number(String(maxMatch[1]).trim()), 0, 128) : null;
  var roster = [];
  // Real GameTracker wraps the online table in `<div class="blocknew blocknew666">`.
  // An older stop on `blocknew` cut the roster to empty whitespace before that div.
  // Prefer the ONLINE PLAYERS section and stop before TOP 10 (online+offline) history.
  var start = html.search(/id=["']HTML_online_players["']/i);
  var chunk = "";
  if (start >= 0) {
    var from = html.slice(start);
    var stopAt = from.search(/TOP\s*10\s*PLAYERS/i);
    chunk = stopAt >= 0 ? from.slice(0, stopAt) : from.slice(0, 120000);
  }
  var nameRe = /\/player\/([^\"'\/]+)\/[^\"']*\"[^>]*>\s*([^<]*?)\s*</gi;
  var hit;
  while ((hit = nameRe.exec(chunk)) && roster.length < 64) {
    var name = decodeBasicEntities(hit[2]);
    if (!name || /&[a-zA-Z]+;/.test(name)) {
      var fromPath = decodeBasicEntities(decodePlayerPathName(hit[1]));
      if (fromPath) name = fromPath;
    }
    if (name) roster.push({ name: name.slice(0, 64) });
  }
  if (players == null && !map && !roster.length) return null;
  if (players == null && roster.length) players = roster.length;
  var markedOffline = /Server is currently offline/i.test(html);
  var online = !markedOffline || !!map || (players != null && players > 0) || roster.length > 0;
  return {
    online: online,
    map: map || "",
    players: players == null ? 0 : players,
    maxPlayers: maxPlayers,
    playerList: roster
  };
}

async function fetchGameTrackerStatus(fetchImpl, address) {
  try {
    var response = await fetchImpl("https://www.gametracker.com/server_info/" + address + "/", {
      method: "GET",
      headers: {
        Accept: "text/html",
        "User-Agent": "tf2-hub-relay/1.0",
        "Cache-Control": "no-store"
      },
      cf: { cacheTtl: 0, cacheEverything: false }
    });
    if (!response || !response.ok) return null;
    var html = await response.text();
    if (html.length > 400000) return null;
    return parseGameTrackerHtml(html);
  } catch (error) {
    return null;
  }
}

async function academyStatus(fetchImpl, raw, origin) {
  var body;
  try {
    body = JSON.parse(raw);
  } catch (error) {
    return reply({ error: "Expected academy addresses." }, 400, origin);
  }
  var list = body && Array.isArray(body.addresses) ? body.addresses : null;
  if (!list) return reply({ error: "Expected academy addresses." }, 400, origin);
  var addresses = [];
  var seen = Object.create(null);
  for (var i = 0; i < list.length && addresses.length < 40; i++) {
    var address = normalizeServerAddress(list[i]);
    if (!address || seen[address]) continue;
    seen[address] = true;
    addresses.push(address);
  }
  if (!addresses.length) return reply({ error: "Expected academy addresses." }, 400, origin);

  var servers = [];
  var index = 0;
  async function next() {
    while (index < addresses.length) {
      var address = addresses[index++];
      var live = await fetchGameTrackerStatus(fetchImpl, address);
      if (!live) {
        servers.push({
          address: address,
          online: false,
          map: "",
          players: 0,
          maxPlayers: null,
          playerList: [],
          unavailable: true
        });
        continue;
      }
      servers.push({
        address: address,
        online: !!live.online,
        map: live.map || "",
        players: live.players,
        maxPlayers: live.maxPlayers,
        playerList: live.playerList || [],
        unavailable: false
      });
    }
  }
  var workers = [];
  for (var n = 0; n < 6; n++) workers.push(next());
  await Promise.all(workers);
  return reply({
    source: "https://www.gametracker.com/",
    query: "gametracker-server_info",
    retrieved: new Date().toISOString().replace(/\.\d{3}Z$/, "Z"),
    note: "Live Jump Academy status from GameTracker HTML pages (proxied; not stored).",
    servers: servers
  }, 200, origin);
}

// --- 7. Request router ---

export async function handleRequest(request, fetchImpl) {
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
    path !== "/maps/courses" &&
    path !== "/maps/bonuses" &&
    path !== "/academy-status"
  ) {
    return reply({ error: "Not found." }, 404, origin);
  }
  if (!allowed) return reply({ error: "Origin not allowed." }, 403, "");

  // GET catalog routes avoid CORS preflight for the public lists.
  if (path === "/maps" && (request.method === "GET" || request.method === "POST")) {
    return publicMapCatalog(fetchImpl, origin);
  }
  if (path === "/maps/courses" && (request.method === "GET" || request.method === "POST")) {
    return publicZoneCatalog(fetchImpl, "course", origin);
  }
  if (path === "/maps/bonuses" && (request.method === "GET" || request.method === "POST")) {
    return publicZoneCatalog(fetchImpl, "bonus", origin);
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
  if (path === "/academy-status") {
    if (raw.length > 8000) return reply({ error: "Expected academy addresses." }, 400, origin);
    return academyStatus(fetchImpl, raw, origin);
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
    // all-records includes course/bonus; /records is map-only.
    readJson(fetchImpl, PLAZA + "players/" + id + "/all-records", 5000000),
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
  fetch: function (request) {
    return handleRequest(request, fetch);
  }
};
