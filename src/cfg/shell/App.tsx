import { useCallback, useEffect, useMemo, useState } from "react";
import { VERSION } from "../../core/util.js";
import { AuxPanel, type AuxTab } from "../AuxPanel";
import { BindDialog, type BindDialogSeed } from "../BindDialog";
import { CfgEditor } from "../CfgEditor";
import { ChromeBar, type ChromeBarProps } from "../ChromeBar";
import { ContextStrip } from "../ContextStrip";
import {
  formatContextStatus,
  type TokenContext,
} from "../editorContext";
import {
  getBindReplaceLine,
  getEditorBridge,
  setBindReplaceLine,
} from "../editorApi";
import { FileTree } from "../FileTree";
import { InitPacksDialog } from "../InitPacksDialog";
import { analyzeBindLine } from "../lang/bind";
import { collectLocalAliases } from "../lang/parse";
import { LibCreateDialog, type LibCreateSeed } from "../LibCreateDialog";
import {
  LibraryDialog,
  resolveLibraryPackBody,
  type LibraryModuleId,
} from "../LibraryPanel";
import { ReferenceDialog } from "../ReferenceDialog";
import { useLayout } from "../useLayout";
import { useVfs } from "../useVfs";
import { listVfsFiles } from "../vfs";
import { readHashView, type View } from "./nav";

export type CfgAppProps = {
  /** When true, hub owns the URL hash; CFG uses local view state. */
  embedded?: boolean;
  /** Leave CFG and return to hub home (`#home`). */
  onExitToHub?: () => void;
};

function HomeView({
  onOpenEditor,
  onAbout,
}: {
  onOpenEditor: () => void;
  onAbout: () => void;
}) {
  return (
    <div className="home-layer surface-airy">
      <div className="home-stub">
        <h1 className="home-brand">
          Jump <span>HUB</span>
          <span className="home-brand-sub">CFG</span>
        </h1>
        <p className="hero-sub">
          Unofficial TF2 jump config editor — files stay in this browser.
        </p>
        <div className="home-actions">
          <button type="button" className="btn btn-primary" onClick={onOpenEditor}>
            Open CFG editor
          </button>
          <button type="button" className="btn btn-ghost" onClick={onAbout}>
            About
          </button>
        </div>
      </div>
      <p className="phase-note home-phase-note">
        Local browser storage · Library &amp; Reference open from the editor
      </p>
    </div>
  );
}

function AboutView() {
  return (
    <div className="about-layer surface-airy">
      <div className="placeholder-view">
        <h2>About</h2>
        <p>
          Jump HUB CFG is an unofficial, client-side TF2 jump config editor with
          lint, autocomplete, reference, library, runtest, and a console simulator.
          Data stays in your browser.
        </p>
        <p>
          Not affiliated with, endorsed by, or sponsored by Valve Corporation or
          Tempus.
        </p>
        <p className="phase-note">
          MIT · see Privacy and License in the status bar · VFS key{" "}
          <code>jumphub.cfg.vfs.v1</code>
        </p>
      </div>
    </div>
  );
}

function BindNudge({
  info,
  onFix,
}: {
  info: ReturnType<typeof analyzeBindLine>;
  onFix: () => void;
}) {
  if (!info?.isIncomplete) return null;
  const text = info.needsKeyPrompt
    ? "Incomplete bind — missing key."
    : `Incomplete bind — missing action for ${info.key}.`;
  const btn = info.needsKeyPrompt ? "Pick key…" : "Pick action…";
  return (
    <p className="cfg-bind-nudge muted" role="status">
      <span>{text}</span>
      <button type="button" className="btn btn-ghost btn-small" onClick={onFix}>
        {btn}
      </button>
    </p>
  );
}

function EditorStage({
  vfs,
  showSide,
  showAux,
  auxTab,
  onAuxTab,
  onLintCount,
  onTipsCount,
  onOpenLibrary,
  onLibCreate,
  onOpenReference,
  bindNudge,
  onBindNudgeFix,
  onCursorActivity,
  onTokenContext,
  tokenCtx,
  localAliases,
}: {
  vfs: ReturnType<typeof useVfs>;
  showSide: boolean;
  showAux: boolean;
  auxTab: AuxTab;
  onAuxTab: (t: AuxTab) => void;
  onLintCount: (n: number) => void;
  onTipsCount: (n: number) => void;
  onOpenLibrary: (tab?: "commands" | "aliases") => void;
  onLibCreate: (seed: LibCreateSeed) => void;
  onOpenReference: (name?: string) => void;
  bindNudge: ReturnType<typeof analyzeBindLine>;
  onBindNudgeFix: () => void;
  onCursorActivity: () => void;
  onTokenContext: (ctx: TokenContext) => void;
  tokenCtx: TokenContext | null;
  localAliases: string[];
}) {
  const vfsFiles = useMemo(() => listVfsFiles(vfs.state), [vfs.state]);

  return (
    <div id="tool-cfg" className="tool-panel active" role="main" aria-label="CFG editor">
      <div className={`cfg-workspace${showSide ? "" : " is-side-hidden"}`}>
        {showSide ? (
          <div className="cfg-side-stack">
            <FileTree vfs={vfs} />
          </div>
        ) : null}
        <div className="cfg-center-pane">
          <BindNudge info={bindNudge} onFix={onBindNudgeFix} />
          {vfs.state.active ? (
            <CfgEditor
              path={vfs.state.active}
              value={vfs.activeContent}
              onChange={vfs.setActiveContent}
              vfsFiles={vfsFiles}
              localAliases={localAliases}
              onLintCount={onLintCount}
              onCursorActivity={onCursorActivity}
              onTokenContext={onTokenContext}
            />
          ) : (
            <div className="cfg-stage-placeholder">
              <h2>No file open</h2>
              <p>
                Blank project by default. Use Setup → Create default structure, or New
                file in the tree.
              </p>
            </div>
          )}
          <ContextStrip
            ctx={tokenCtx}
            onOpenReference={(name) => onOpenReference(name)}
          />
          {showAux ? (
            <AuxPanel
              vfs={vfs}
              tab={auxTab}
              onTab={onAuxTab}
              onTipsCount={onTipsCount}
              onOpenLibrary={onOpenLibrary}
              onImportPack={resolveLibraryPackBody}
              onLibCreate={onLibCreate}
            />
          ) : null}
        </div>
      </div>
    </div>
  );
}

function StatusBar({
  activeFile,
  lintCount,
  tipsCount,
  cursorHelp,
  onAbout,
  onLint,
  onTips,
}: {
  activeFile: string;
  lintCount: number;
  tipsCount: number;
  cursorHelp: string;
  onAbout: () => void;
  onLint: () => void;
  onTips: () => void;
}) {
  return (
    <footer
      className="site-footer site-footer-global cfg-statusbar"
      id="site-footer"
      role="contentinfo"
      aria-label="Status bar"
    >
      <div className="cfg-statusbar-left">
        <span className="cfg-statusbar-ver" aria-label="Version">
          v{VERSION}
        </span>
        <span className="cfg-statusbar-sep" aria-hidden="true">
          ·
        </span>
        <span className="cfg-statusbar-file" title="Active file">
          {activeFile || "No file"}
        </span>
        {cursorHelp ? (
          <>
            <span className="cfg-statusbar-sep" aria-hidden="true">
              ·
            </span>
            <span className="cfg-statusbar-help muted" title={cursorHelp}>
              {cursorHelp}
            </span>
          </>
        ) : null}
      </div>
      <div className="cfg-statusbar-right">
        <button type="button" className="cfg-statusbar-lint" onClick={onLint}>
          Lint {lintCount}
        </button>
        <button type="button" className="cfg-statusbar-tips" onClick={onTips}>
          Tips {tipsCount}
        </button>
        <span className="cfg-statusbar-sep" aria-hidden="true">
          ·
        </span>
        <a className="footer-link" href="#about" onClick={(e) => { e.preventDefault(); onAbout(); }}>
          About
        </a>
        <a className="footer-link" href="/PRIVACY.md" target="_blank" rel="noopener noreferrer">
          Privacy
        </a>
        <a className="footer-link" href="/LICENSE" target="_blank" rel="noopener noreferrer">
          License
        </a>
      </div>
    </footer>
  );
}

export function App({ embedded = false, onExitToHub }: CfgAppProps = {}) {
  const [view, setView] = useState<View>(() =>
    embedded ? "editor" : readHashView()
  );
  const navigate = useCallback(
    (next: View) => {
      setView(next);
      if (!embedded && typeof location !== "undefined") {
        const hash = next === "home" ? "home" : next;
        if (location.hash.replace(/^#/, "") !== hash) location.hash = hash;
      }
    },
    [embedded]
  );
  const [lintCount, setLintCount] = useState(0);
  const [tipsCount, setTipsCount] = useState(0);
  const [refOpen, setRefOpen] = useState(false);
  const [libOpen, setLibOpen] = useState(false);
  const [libModule, setLibModule] = useState<LibraryModuleId | null>(null);
  const [initOpen, setInitOpen] = useState(false);
  const [bindOpen, setBindOpen] = useState(false);
  const [bindSeed, setBindSeed] = useState<BindDialogSeed | null>(null);
  const [libCreateOpen, setLibCreateOpen] = useState(false);
  const [libCreateSeed, setLibCreateSeed] = useState<LibCreateSeed | null>(null);
  const [libRefresh, setLibRefresh] = useState(0);
  const [auxTab, setAuxTab] = useState<AuxTab>("lint");
  const [bindNudge, setBindNudge] = useState<ReturnType<typeof analyzeBindLine>>(null);
  const [tokenCtx, setTokenCtx] = useState<TokenContext | null>(null);
  const vfs = useVfs();
  const { layout, toggle } = useLayout();

  const definedAliases = useMemo(() => {
    const text = Object.values(vfs.state.entries)
      .filter((n) => n.type === "file")
      .map((n) => (n.type === "file" ? n.content : ""))
      .join("\n");
    return [...collectLocalAliases(text)];
  }, [vfs.state.entries]);

  const insertLine = useCallback(
    (line: string) => {
      const path = vfs.state.active;
      if (!path || vfs.state.entries[path]?.type !== "file") {
        window.alert("Open a file first, then Insert.");
        navigate("editor");
        return;
      }
      const bridge = getEditorBridge();
      const replace = getBindReplaceLine();
      if (typeof replace === "number" && bridge) {
        bridge.replaceLine(replace, line);
        setBindReplaceLine(null);
      } else if (bridge) {
        bridge.insertAtCursor(line);
      } else {
        const cur = vfs.activeContent;
        const next = cur ? `${cur.replace(/\s*$/, "")}\n${line}\n` : `${line}\n`;
        vfs.setActiveContent(next);
      }
      if (view !== "editor") navigate("editor");
    },
    [vfs, view, navigate]
  );

  const refreshBindNudge = useCallback(() => {
    const cur = getEditorBridge()?.getCursorLine();
    if (!cur) {
      setBindNudge(null);
      return;
    }
    setBindNudge(analyzeBindLine(cur.text));
  }, []);

  const openBind = useCallback((seed?: BindDialogSeed | null) => {
    setBindSeed(seed || null);
    setBindOpen(true);
  }, []);

  const openBindFromNudge = useCallback(() => {
    const cur = getEditorBridge()?.getCursorLine();
    if (!cur) {
      openBind({ capture: true });
      return;
    }
    const info = analyzeBindLine(cur.text);
    if (!info?.isIncomplete) {
      openBind({ capture: true });
      return;
    }
    openBind({
      key: info.key || "",
      action: info.action || "",
      capture: !info.key,
      replaceLine: cur.line,
    });
  }, [openBind]);

  const openLibCreate = useCallback((seed: LibCreateSeed) => {
    setLibCreateSeed(seed);
    setLibCreateOpen(true);
  }, []);

  const openReference = useCallback((name?: string) => {
    if (name) setTokenCtx((prev) => prev ? { ...prev, token: name } : prev);
    setRefOpen(true);
  }, []);

  useEffect(() => {
    document.body.classList.add("cfg-standalone");
    if (embedded) {
      return () => {
        document.body.classList.remove("cfg-standalone");
      };
    }
    if (!location.hash) location.hash = "home";
    const onHash = () => setView(readHashView());
    window.addEventListener("hashchange", onHash);
    return () => {
      window.removeEventListener("hashchange", onHash);
      document.body.classList.remove("cfg-standalone");
    };
  }, [embedded]);

  useEffect(() => {
    if (view !== "editor" || !vfs.state.active) {
      setLintCount(0);
      setTipsCount(0);
      setBindNudge(null);
      setTokenCtx(null);
    }
  }, [view, vfs.state.active]);

  const openAux = (tab: AuxTab) => {
    if (!layout.aux) toggle("aux");
    setAuxTab(tab);
    navigate("editor");
  };

  const openLibrary = (tab?: "commands" | "aliases") => {
    navigate("editor");
    setLibModule(tab === "commands" ? "commands" : tab === "aliases" ? "aliases" : null);
    setLibOpen(true);
  };

  const exitOrCfgHome = () => {
    if (embedded && onExitToHub) onExitToHub();
    else navigate("home");
  };

  const cursorHelp =
    view === "editor" && tokenCtx ? formatContextStatus(tokenCtx) : "";

  const chromeProps: ChromeBarProps = {
    activeFile: vfs.state.active,
    onOpenReference: () => openReference(),
    onOpenLibrary: () => openLibrary(),
    onNewFile: () => vfs.createEntry("file"),
    onNewFolder: () => vfs.createEntry("dir"),
    onRename: () =>
      vfs.renameEntry(vfs.state.active || vfs.state.focusPath || undefined),
    onDelete: () => vfs.deleteEntry(),
    onDownload: () => vfs.downloadActive(),
    onBlankProject: () => vfs.startBlankProject(),
    onInitPacks: () => setInitOpen(true),
    onInsertBind: () => openBind({ capture: true }),
    onToggleSide: () => toggle("side"),
    onToggleAux: () => toggle("aux"),
    onToggleZen: () => toggle("zen"),
    sideVisible: layout.side,
    auxVisible: layout.aux,
    zen: layout.zen,
  };

  return (
    <>
      <a className="skip-link" href="#view-stage">
        Skip to content
      </a>
      <div className="bg-atmosphere" aria-hidden="true" />
      <div className="app-shell" data-view={view}>
        <header className="site-header cfg-app-header" aria-label="Jump HUB CFG">
          <a
            className="brand"
            href="#home"
            aria-label="Jump HUB home"
            onClick={(e) => {
              e.preventDefault();
              exitOrCfgHome();
            }}
          >
            Jump <span>HUB</span> <span className="brand-sub">CFG</span>
          </a>
          {view === "editor" ? <ChromeBar {...chromeProps} /> : null}
          <div className="cfg-app-header-actions">
            {view === "editor" ? (
              <button
                type="button"
                className="btn btn-ghost btn-small"
                onClick={() => navigate("home")}
              >
                CFG home
              </button>
            ) : null}
            {embedded ? (
              <button
                type="button"
                className="btn btn-ghost btn-small"
                onClick={() => onExitToHub?.()}
              >
                Hub
              </button>
            ) : null}
            <button
              type="button"
              className="btn btn-ghost btn-small"
              id="clear-local-data"
              title="Clear local data"
              onClick={() => vfs.clearAllData()}
            >
              Clear data
            </button>
          </div>
        </header>

        <main className="cfg-main" id="view-stage" tabIndex={-1}>
          {view === "home" ? (
            <HomeView
              onOpenEditor={() => navigate("editor")}
              onAbout={() => navigate("about")}
            />
          ) : view === "about" ? (
            <AboutView />
          ) : (
            <EditorStage
              vfs={vfs}
              showSide={layout.side}
              showAux={layout.aux}
              auxTab={auxTab}
              onAuxTab={setAuxTab}
              onLintCount={setLintCount}
              onTipsCount={setTipsCount}
              onOpenLibrary={openLibrary}
              onLibCreate={openLibCreate}
              onOpenReference={openReference}
              bindNudge={bindNudge}
              onBindNudgeFix={openBindFromNudge}
              onCursorActivity={refreshBindNudge}
              onTokenContext={setTokenCtx}
              tokenCtx={tokenCtx}
              localAliases={definedAliases}
            />
          )}
        </main>

        <StatusBar
          activeFile={view === "editor" ? vfs.state.active : ""}
          lintCount={lintCount}
          tipsCount={tipsCount}
          cursorHelp={cursorHelp}
          onAbout={() => navigate("about")}
          onLint={() => openAux("lint")}
          onTips={() => openAux("tips")}
        />
      </div>

      <ReferenceDialog
        open={refOpen}
        onClose={() => setRefOpen(false)}
        definedAliases={definedAliases}
        softSelect={tokenCtx?.token || null}
        onInsert={(line) => {
          insertLine(line);
          setRefOpen(false);
        }}
        onBind={(action) => {
          setRefOpen(false);
          openBind({ action, capture: true });
        }}
      />
      <LibraryDialog
        open={libOpen}
        onClose={() => {
          setLibOpen(false);
          setLibModule(null);
        }}
        definedAliases={definedAliases}
        softSelect={tokenCtx?.token || null}
        refreshKey={libRefresh}
        initialModule={libModule}
        onInsert={(line) => {
          insertLine(line);
          setLibOpen(false);
        }}
        onBind={(action) => {
          setLibOpen(false);
          openBind({ action, capture: true });
        }}
        onLibCreate={(seed) => {
          openLibCreate(seed);
        }}
      />
      <InitPacksDialog
        open={initOpen}
        onClose={() => setInitOpen(false)}
        onApply={(packs, merge) => {
          vfs.applyStructurePacks(packs, { merge });
          navigate("editor");
        }}
      />
      <BindDialog
        open={bindOpen}
        onClose={() => {
          setBindOpen(false);
          setBindSeed(null);
          setBindReplaceLine(null);
        }}
        onInsert={insertLine}
        seed={bindSeed}
        localAliases={definedAliases}
      />
      <LibCreateDialog
        open={libCreateOpen}
        seed={libCreateSeed}
        onClose={() => {
          setLibCreateOpen(false);
          setLibCreateSeed(null);
        }}
        onSaved={({ insertText }) => {
          openLibrary("commands");
          setLibRefresh((n) => n + 1);
          if (insertText) insertLine(insertText);
        }}
      />
    </>
  );
}
