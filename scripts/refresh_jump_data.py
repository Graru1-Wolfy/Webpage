#!/usr/bin/env python3
"""Refresh Tempus fallback JSON and Jump Academy Steam A2S snapshots.

Tempus server rosters for the live site are refreshed every ~10 minutes by the
Cloudflare Worker (HTTP statusList → KV). This script still writes a Tempus
HTTP snapshot under public/data/tempus-a2s.json as a Pages fallback, and runs
Steam A2S_INFO + A2S_PLAYER only for Jump Academy (Workers cannot send UDP).
"""

import json
import re
import socket
import struct
import sys
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data"
PUBLIC_DATA = ROOT / "public" / "data"
TEMPUS = "https://tempus2.xyz/api/v0"
ACADEMY_SITE = "https://jumpacademy.tf/"
SEED_PATH = PUBLIC_DATA / "academy-servers.json"
PRIOR_PATHS = (DATA / "jump-academy.json", PUBLIC_DATA / "jump-academy.json")
PAUSE_SECONDS = 1.1
ADDRESS_RE = re.compile(r"^[A-Za-z0-9.-]+:\d{1,5}$")


def fetch(url):
    request = urllib.request.Request(url, headers={"User-Agent": "tf2-hub-snapshot"})
    with urllib.request.urlopen(request, timeout=30) as response:
        if response.status != 200:
            raise RuntimeError("%s returned %s" % (url, response.status))
        content_type = response.headers.get("Content-Type", "")
        body = response.read()
    return content_type, body


def fetch_json(url):
    content_type, body = fetch(url)
    if "json" not in content_type:
        raise RuntimeError("%s returned %s" % (url, content_type or "no content type"))
    return json.loads(body.decode("utf-8"))


def require_maps(maps):
    if not isinstance(maps, list) or len(maps) < 100:
        raise RuntimeError("Tempus map list is missing or too short")
    for item in maps:
        if not isinstance(item.get("id"), int) or not isinstance(item.get("name"), str):
            raise RuntimeError("Tempus map list has an invalid record")
        if not isinstance(item.get("tier_info"), dict):
            raise RuntimeError("Tempus map %s has no tier info" % item.get("name"))


def require_activity(activity):
    expected = ("map_wrs", "course_wrs", "bonus_wrs", "trick_wrs", "map_tops")
    if not isinstance(activity, dict) or any(key not in activity for key in expected):
        raise RuntimeError("Tempus activity is missing a record list")
    for key in expected:
        if not isinstance(activity[key], list) or not activity[key]:
            raise RuntimeError("Tempus activity list %s is empty" % key)


def require_ranks(ranks):
    if not isinstance(ranks, dict) or not isinstance(ranks.get("players"), list) or not ranks["players"]:
        raise RuntimeError("Tempus rank list is empty")
    if not isinstance(ranks.get("count"), int):
        raise RuntimeError("Tempus rank list has no player count")


def require_servers(servers):
    if not isinstance(servers, list) or len(servers) < 10:
        raise RuntimeError("Tempus server list is missing or too short")
    for item in servers:
        info = item.get("server_info") if isinstance(item, dict) else None
        if not isinstance(info, dict) or not isinstance(info.get("name"), str):
            raise RuntimeError("Tempus server list has an invalid record")


def read_json_file(path):
    if not path.is_file():
        return None
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None


def normalize_address(value):
    text = str(value or "").strip()
    if not ADDRESS_RE.match(text):
        return ""
    host, port_text = text.rsplit(":", 1)
    port = int(port_text)
    if port < 1 or port > 65535:
        return ""
    return "%s:%s" % (host, port)


def blank_a2s_row(address, name="", country="", location=""):
    return {
        "name": name or address,
        "address": address,
        "map": "",
        "players": 0,
        "maxPlayers": None,
        "online": False,
        "password": None,
        "playerList": [],
        "country": country or "",
        "location": location or "",
    }


def load_academy_address_list():
    """Union of prior A2S snapshot addresses and the static seed host:port list."""
    by_address = {}

    for path in PRIOR_PATHS:
        data = read_json_file(path)
        if not data or not isinstance(data.get("servers"), list):
            continue
        for item in data["servers"]:
            if not isinstance(item, dict):
                continue
            address = normalize_address(item.get("address"))
            if not address:
                continue
            row = blank_a2s_row(
                address,
                name=item.get("name") if isinstance(item.get("name"), str) else "",
                country=item.get("country") if isinstance(item.get("country"), str) else "",
                location=item.get("location") if isinstance(item.get("location"), str) else "",
            )
            by_address[address] = row

    seed = read_json_file(SEED_PATH)
    if seed and isinstance(seed.get("servers"), list):
        for item in seed["servers"]:
            if not isinstance(item, dict):
                continue
            host = item.get("host")
            port = item.get("port")
            if not isinstance(host, str) or not isinstance(port, int):
                continue
            address = normalize_address("%s:%s" % (host, port))
            if not address:
                continue
            name = item.get("name") if isinstance(item.get("name"), str) else ""
            region = item.get("region") if isinstance(item.get("region"), str) else ""
            if address not in by_address:
                by_address[address] = blank_a2s_row(address, name=name, location=region, country=region)
            elif name and by_address[address]["name"] == address:
                by_address[address]["name"] = name

    servers = list(by_address.values())
    if len(servers) < 10:
        raise RuntimeError("Jump Academy address list is too short (%s)" % len(servers))
    return servers


def _cstring(data, index):
    end = data.index(b"\x00", index)
    return data[index:end].decode("utf-8", "replace"), end + 1


def _udp_exchange(sock, host, port, payload):
    sock.sendto(payload, (host, port))
    data, _ = sock.recvfrom(8192)
    return data


def query_a2s_info(address, timeout=2.0):
    host, port_text = address.rsplit(":", 1)
    port = int(port_text)
    request = b"\xFF\xFF\xFF\xFF\x54Source Engine Query\x00"
    sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    sock.settimeout(timeout)
    try:
        data = _udp_exchange(sock, host, port, request)
        if len(data) >= 9 and data[4:5] == b"A":
            data = _udp_exchange(sock, host, port, request + data[5:9])
        if len(data) < 6 or data[4:5] != b"I":
            return None
        index = 6
        name, index = _cstring(data, index)
        map_name, index = _cstring(data, index)
        folder, index = _cstring(data, index)
        _game, index = _cstring(data, index)
        appid = struct.unpack_from("<H", data, index)[0]
        index += 2
        if appid != 440 and folder != "tf":
            return None
        if index + 5 >= len(data):
            return None
        players = data[index]
        max_players = data[index + 1]
        # A2S visibility: 0 is public, 1 means the server asks for a password.
        visibility = data[index + 5]
        return {
            "name": name,
            "map": map_name,
            "players": int(players),
            "maxPlayers": int(max_players),
            "password": visibility == 1,
            "online": True,
        }
    except (socket.timeout, OSError, ValueError, IndexError, UnicodeError):
        return None
    finally:
        sock.close()


def query_a2s_players(address, timeout=2.0):
    """A2S_PLAYER — roster names for expandable server rows."""
    host, port_text = address.rsplit(":", 1)
    port = int(port_text)
    sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    sock.settimeout(timeout)
    try:
        request = b"\xFF\xFF\xFF\xFF\x55" + struct.pack("<i", -1)
        data = _udp_exchange(sock, host, port, request)
        if len(data) >= 9 and data[4:5] == b"A":
            data = _udp_exchange(sock, host, port, b"\xFF\xFF\xFF\xFF\x55" + data[5:9])
        if len(data) < 6 or data[4:5] != b"D":
            return []
        count = data[5]
        index = 6
        players = []
        for _ in range(count):
            if index >= len(data):
                break
            index += 1  # player index byte
            name, index = _cstring(data, index)
            if index + 8 > len(data):
                break
            score = struct.unpack_from("<i", data, index)[0]
            index += 4
            duration = struct.unpack_from("<f", data, index)[0]
            index += 4
            cleaned = re.sub(r"\s+", " ", name).strip()
            if not cleaned:
                continue
            players.append({
                "name": cleaned[:64],
                "score": int(score),
                "duration": float(duration) if duration == duration else 0.0,
            })
        return players
    except (socket.timeout, OSError, ValueError, IndexError, UnicodeError, struct.error):
        return []
    finally:
        sock.close()


def apply_a2s(servers, require_min=5):
    def query_one(server):
        address = server["address"]
        info = query_a2s_info(address)
        if not info:
            return address, None, []
        roster = query_a2s_players(address) if info.get("players", 0) > 0 else []
        return address, info, roster

    answered = 0
    with ThreadPoolExecutor(max_workers=12) as pool:
        for address, info, roster in pool.map(query_one, servers):
            if not info:
                continue
            answered += 1
            for server in servers:
                if server["address"] != address:
                    continue
                server["name"] = info["name"] or server["name"]
                server["map"] = info["map"]
                server["players"] = info["players"]
                server["maxPlayers"] = info["maxPlayers"]
                server["password"] = bool(info["password"])
                server["online"] = True
                server["playerList"] = roster
                break
    if answered < require_min:
        raise RuntimeError("Steam server query answered %s servers (need %s)" % (answered, require_min))
    return answered


def tempus_http_rows(servers):
    """Build a roster snapshot from Tempus statusList (no Steam UDP)."""
    rows = []
    seen = set()
    for item in servers:
        info = item.get("server_info") if isinstance(item, dict) else None
        if not isinstance(info, dict) or info.get("hidden"):
            continue
        host = info.get("ipAddr") or info.get("addr")
        port = info.get("port")
        if not isinstance(host, str) or not isinstance(port, int):
            continue
        if not re.match(r"^[A-Za-z0-9.-]+$", host):
            continue
        address = normalize_address("%s:%s" % (host, port))
        if not address or address in seen:
            continue
        seen.add(address)
        country = info.get("country") if isinstance(info.get("country"), str) else ""
        fallback_name = info.get("name") if isinstance(info.get("name"), str) else address
        game = item.get("game_info") if isinstance(item.get("game_info"), dict) else None
        if not game:
            rows.append(blank_a2s_row(address, name=fallback_name, country=country))
            continue
        player_list = []
        users = game.get("users") if isinstance(game.get("users"), list) else []
        for user in users:
            if not isinstance(user, dict):
                continue
            name = re.sub(r"\s+", " ", str(user.get("name") or "")).strip()
            if name:
                player_list.append({"name": name[:64]})
        players = game.get("playerCount")
        if not isinstance(players, int):
            players = len(player_list)
        max_players = game.get("maxPlayers") if isinstance(game.get("maxPlayers"), int) else None
        hostname = game.get("hostname") if isinstance(game.get("hostname"), str) else ""
        rows.append({
            "name": hostname.strip() or fallback_name,
            "address": address,
            "map": game.get("currentMap") if isinstance(game.get("currentMap"), str) else "",
            "players": players,
            "maxPlayers": max_players,
            "online": True,
            "password": None,
            "playerList": player_list,
            "country": country,
            "location": "",
        })
    return rows


def write_json(path, payload):
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_suffix(path.suffix + ".tmp")
    temporary.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    temporary.replace(path)


def main():
    retrieved = datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")
    maps = fetch_json(TEMPUS + "/maps/detailedList")
    time.sleep(PAUSE_SECONDS)
    activity = fetch_json(TEMPUS + "/activity")
    time.sleep(PAUSE_SECONDS)
    overall = fetch_json(TEMPUS + "/ranks/overall")
    time.sleep(PAUSE_SECONDS)
    soldier = fetch_json(TEMPUS + "/ranks/class/3")
    time.sleep(PAUSE_SECONDS)
    demoman = fetch_json(TEMPUS + "/ranks/class/4")
    time.sleep(PAUSE_SECONDS)
    servers = fetch_json(TEMPUS + "/servers/statusList")
    require_maps(maps)
    require_activity(activity)
    require_ranks(overall)
    require_ranks(soldier)
    require_ranks(demoman)
    require_servers(servers)
    write_json(DATA / "tempus-fallback.json", {
        "source": TEMPUS,
        "docs": "https://tempus2.xyz/apidocs/",
        "retrieved": retrieved,
        "maps": maps,
        "activity": activity,
        "ranks": {"overall": overall, "soldier": soldier, "demoman": demoman},
        "servers": servers,
    })

    academy = load_academy_address_list()
    academy_answered = apply_a2s(academy, require_min=5)
    academy_payload = {
        "source": ACADEMY_SITE,
        "query": "A2S_INFO+A2S_PLAYER",
        "retrieved": retrieved,
        "note": "Addresses come from the prior A2S snapshot plus public/data/academy-servers.json. Name, map, player counts, password, and playerList come from Steam A2S_INFO / A2S_PLAYER.",
        "servers": academy,
    }
    write_json(DATA / "jump-academy.json", academy_payload)
    write_json(PUBLIC_DATA / "jump-academy.json", academy_payload)

    tempus_rows = tempus_http_rows(servers)
    if len(tempus_rows) < 5:
        raise RuntimeError("Tempus HTTP snapshot too short (%s)" % len(tempus_rows))
    tempus_payload = {
        "source": TEMPUS + "/servers/statusList",
        "query": "tempus-statusList",
        "retrieved": retrieved,
        "note": "Pages fallback from Tempus statusList (HTTP). Prefer the Cloudflare Worker /servers/tempus snapshot when available.",
        "servers": tempus_rows,
    }
    write_json(DATA / "tempus-a2s.json", tempus_payload)
    write_json(PUBLIC_DATA / "tempus-a2s.json", tempus_payload)

    # Password flags need Steam A2S; leave the last good file if Academy A2S did not cover Tempus.
    academy_passwords = [
        {"address": row["address"], "password": bool(row["password"])}
        for row in academy
        if row.get("online") and isinstance(row.get("password"), bool)
    ]
    if len(academy_passwords) >= 5:
        write_json(DATA / "server-passwords.json", {
            "source": "A2S_INFO",
            "retrieved": retrieved,
            "note": "password true means the Steam query reported a private Jump Academy server. Tempus passwords are not collected here.",
            "servers": academy_passwords,
        })

    online = sum(1 for server in academy if server["online"])
    locked = sum(1 for server in academy if server.get("password") is True)
    rostered = sum(1 for server in tempus_rows if server.get("playerList"))
    print(
        "Wrote %s maps, %s Tempus API servers, Academy A2S %s/%s online=%s password=%s, Tempus HTTP snapshot %s (%s with rosters)"
        % (
            len(maps),
            len(servers),
            academy_answered,
            len(academy),
            online,
            locked,
            len(tempus_rows),
            rostered,
        )
    )


if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        print("Refresh failed: %s" % error, file=sys.stderr)
        sys.exit(1)
