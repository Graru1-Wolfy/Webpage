/* Jump HUB CFG — default structure / starter packs */

const TF2_CLASSES = [
  "scout", "soldier", "pyro", "demoman", "heavyweapons",
  "engineer", "medic", "sniper", "spy",
];

function seedCfgText() {
  return [
    "// Jump HUB CFG editor",
    "// Lint updates as you type. Console tab dry-runs commands (does not launch TF2).",
    "",
    'bind SPACE "+jump"',
    'bind CTRL "+duck"',
    "",
    'echo "Jump HUB cfg loaded."',
  ].join("\n");
}

function starterHeader(title, extraLines) {
  const lines = [
    `// ${title}`,
    "// TEMPLATE — Jump HUB community starter (not a Valve proprietary dump).",
    "// Browser virtual file only — does not launch TF2.",
    "",
  ];
  if (extraLines && extraLines.length) lines.push(...extraLines, "");
  return lines.join("\n");
}

function buildStarterFileBodies() {
  const autoexec = {
    path: "/autoexec.cfg",
    content: starterHeader("autoexec.cfg", [
      "// Runs on game launch (after valve.rc).",
      "exec jump.cfg",
      "",
      "// Class configs (scout.cfg … spy.cfg) load automatically when you switch class.",
      "// Put class-specific binds / notes in those root-level files — not a subfolder.",
      "",
      "// --- Network / interp (placeholders — tune for your setup) ---",
      "// cl_cmdrate 66",
      "// cl_updaterate 66",
      "// cl_interp 0",
      "// cl_interp_ratio 1",
      "",
      "// --- View ---",
      "// fov_desired 90",
      "// cl_showfps 1",
      "",
      "// --- Core movement binds ---",
      'bind SPACE "+jump"',
      'bind CTRL "+duck"',
      'bind MWHEELUP "+jump"',
      "",
      'echo "autoexec.cfg loaded."',
    ]),
  };

  const jump = {
    path: "/jump.cfg",
    content: starterHeader("jump.cfg", [
      "// Jump-specific aliases / practice helpers.",
      "// Loaded from autoexec via: exec jump.cfg",
      "",
      'alias +rj "+jump; +duck; +attack"',
      'alias -rj "-attack; -duck; -jump"',
      'alias +cjump "+jump; +duck"',
      'alias -cjump "-duck; -jump"',
      '// bind MOUSE2 "+rj"',
      "",
      'echo "jump.cfg loaded."',
    ]),
  };

  const classFiles = TF2_CLASSES.map((cls) => {
    const pretty = cls.replace("heavyweapons", "heavy");
    const extras = [
      `// Loaded when you play as ${pretty} (tf/cfg/${cls}.cfg — root of cfg/, not a subfolder).`,
      "// Add class-specific binds / sensitivity below.",
      "",
    ];
    if (cls === "soldier" || cls === "demoman") {
      extras.push("// Common jump helpers (aliases come from jump.cfg via autoexec):");
      extras.push(cls === "soldier" ? '// bind MOUSE2 "+rj"' : '// bind MOUSE2 "+cjump"');
      extras.push("");
    }
    extras.push(`echo "Loaded ${cls}.cfg"`);
    return {
      path: `/${cls}.cfg`,
      content: starterHeader(`${cls}.cfg`, extras),
    };
  });

  const listenserver = {
    path: "/listenserver.cfg",
    content: starterHeader("listenserver.cfg", [
      "// Applied when hosting a listen server.",
      "// sv_cheats 0",
      "// mp_timelimit 0",
      "// mp_disable_respawn_times 1",
      "",
      'echo "listenserver.cfg loaded."',
    ]),
  };

  const config = {
    path: "/config.cfg",
    content: starterHeader("config.cfg", [
      "// CAUTION: TF2 rewrites config.cfg. Prefer autoexec.cfg for custom binds.",
      "// Keep this file minimal or omit it from your real install.",
      "",
      'echo "config.cfg placeholder (Jump HUB)."',
    ]),
  };

  const jumphub = {
    path: "/jumphub.cfg",
    content: seedCfgText() + "\n",
  };

  return { autoexec, jump, classFiles, listenserver, config, jumphub };
}

function buildInitPacks() {
  const { autoexec, jump, classFiles, listenserver, config, jumphub } = buildStarterFileBodies();
  const defaultFiles = [autoexec, jump, ...classFiles, listenserver];

  return [
    {
      id: "default",
      label: "Default structure",
      desc: "Jump HUB TF2/jump layout: autoexec.cfg (exec jump.cfg), jump.cfg, class cfgs, listenserver.cfg, binds/.",
      checked: true,
      primary: true,
      dirs: ["/binds"],
      files: defaultFiles,
    },
    {
      id: "autoexec",
      label: "autoexec.cfg only",
      desc: "Startup skeleton alone: exec jump.cfg + network/view placeholders + jump/duck binds.",
      checked: false,
      files: [autoexec],
    },
    {
      id: "jump",
      label: "jump.cfg + binds/",
      desc: "Jump aliases (+rj / +cjump) plus empty binds/ for snippets.",
      checked: false,
      dirs: ["/binds"],
      files: [jump],
    },
    {
      id: "class",
      label: "Class configs only",
      desc: "Root-level scout.cfg … spy.cfg (TF2 auto-loads by class).",
      checked: false,
      files: classFiles,
    },
    {
      id: "listenserver",
      label: "listenserver.cfg only",
      desc: "Listen-server / local host tweaks template.",
      checked: false,
      files: [listenserver],
    },
    {
      id: "config",
      label: "config.cfg (caution)",
      desc: "Optional placeholder — TF2 rewrites this; prefer autoexec for custom binds.",
      checked: false,
      caution: true,
      files: [config],
    },
    {
      id: "jumphub",
      label: "jumphub.cfg (minimal scratch)",
      desc: "Tiny Jump HUB scratch file — not the full default structure.",
      checked: false,
      files: [jumphub],
    },
  ];
}

export {
  starterHeader,
  buildStarterFileBodies,
  buildInitPacks,
  seedCfgText,
};
