/* Jump HUB CFG — Library custom cvars / commands persistence */
import { JumpHubCfgDict } from "./data/dict.js";

const Dict = () => JumpHubCfgDict || null;
const CUSTOM_CVARS_KEY = "jumphub.cfg.customCvars.v1";
const CUSTOM_CVARS_SEED_FLAG = "jumphub.cfg.customCvars.seeds.sm.v1";
const CUSTOM_COMMANDS_KEY = "jumphub.cfg.customCommands.v1";

function loadCustomCvarsState() {
  try {
    const raw = localStorage.getItem(CUSTOM_CVARS_KEY);
    if (raw == null) return null; // never initialized
    const data = JSON.parse(raw);
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

function persistCustomCvarsState(list) {
  const d = Dict();
  const normalized = d?.setCustomCvars ? d.setCustomCvars(list) : list;
  try {
    localStorage.setItem(CUSTOM_CVARS_KEY, JSON.stringify(normalized));
    return { ok: true, data: normalized };
  } catch {
    return { ok: false, data: normalized };
  }
}

function mergeCustomCvarSeeds(list, seeds) {
  const byLow = new Map();
  (Array.isArray(list) ? list : []).forEach((c) => {
    if (!c || !c.name) return;
    byLow.set(String(c.name).toLowerCase(), {
      name: c.name,
      value: c.value == null ? "" : String(c.value),
      desc: c.desc == null ? "" : String(c.desc),
    });
  });
  (Array.isArray(seeds) ? seeds : []).forEach((s) => {
    if (!s || !s.name) return;
    const low = String(s.name).toLowerCase();
    if (byLow.has(low)) return;
    byLow.set(low, {
      name: s.name,
      value: s.value == null ? "" : String(s.value),
      desc: s.desc == null ? "" : String(s.desc),
    });
  });
  return Array.from(byLow.values()).sort((a, b) => a.name.localeCompare(b.name));
}

function syncCustomCvarsToDict() {
  const d = Dict();
  let list = loadCustomCvarsState();
  let seedFlag = false;
  try {
    seedFlag = localStorage.getItem(CUSTOM_CVARS_SEED_FLAG) === "1";
  } catch {
    seedFlag = false;
  }
  // First visit, or one-time merge of SM/jump setinfo seeds into existing libraries
  if (list == null || !seedFlag) {
    const seeds = d?.defaultCustomCvarSeeds ? d.defaultCustomCvarSeeds() : [];
    list = mergeCustomCvarSeeds(list == null ? [] : list, seeds);
    persistCustomCvarsState(list);
    try {
      localStorage.setItem(CUSTOM_CVARS_SEED_FLAG, "1");
    } catch {
      /* ignore */
    }
    return;
  }
  if (d?.setCustomCvars) d.setCustomCvars(list);
}

function loadCustomCommandsState() {
  try {
    const raw = localStorage.getItem(CUSTOM_COMMANDS_KEY);
    if (raw == null) return null; // never initialized
    const data = JSON.parse(raw);
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

function persistCustomCommandsState(list) {
  const d = Dict();
  const normalized = d?.setCustomCommands ? d.setCustomCommands(list) : list;
  try {
    localStorage.setItem(CUSTOM_COMMANDS_KEY, JSON.stringify(normalized));
    return { ok: true, data: normalized };
  } catch {
    return { ok: false, data: normalized };
  }
}

function syncCustomCommandsToDict() {
  const d = Dict();
  let list = loadCustomCommandsState();
  if (list == null) {
    list = d?.defaultCustomCommandSeeds ? d.defaultCustomCommandSeeds() : [];
    persistCustomCommandsState(list);
  }
  if (d?.setCustomCommands) d.setCustomCommands(list);
}

function buildCommandsSharePayload(commands) {
  return {
    jumphubCustomCommands: 1,
    exportedAt: new Date().toISOString(),
    commands: (commands || []).map((c) => ({
      id: c.id,
      name: c.name,
      desc: c.desc || "",
      body: c.body || "",
      tags: c.tags || [],
    })),
  };
}

function parseCommandsSharePayload(raw) {
  let data = raw;
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    // Allow bare base64 JSON
    try {
      data = JSON.parse(trimmed);
    } catch {
      try {
        const b64 = trimmed.replace(/^jumphub-cmd:/i, "");
        const decoded = decodeURIComponent(escape(atob(b64)));
        data = JSON.parse(decoded);
      } catch {
        return null;
      }
    }
  }
  if (!data || typeof data !== "object") return null;
  const list = Array.isArray(data.commands)
    ? data.commands
    : Array.isArray(data)
      ? data
      : data.id || data.name
        ? [data]
        : null;
  if (!list) return null;
  return list
    .map((c) => ({
      id: c.id || c.name,
      name: c.name || c.id,
      desc: c.desc || "",
      body: c.body || "",
      tags: Array.isArray(c.tags) ? c.tags : [],
    }))
    .filter((c) => c.id || c.name);
}

export {
  loadCustomCvarsState,
  persistCustomCvarsState,
  mergeCustomCvarSeeds,
  syncCustomCvarsToDict,
  loadCustomCommandsState,
  persistCustomCommandsState,
  syncCustomCommandsToDict,
  buildCommandsSharePayload,
  parseCommandsSharePayload,
};
