import type { TokenContext } from "./editorContext";

type Props = {
  ctx: TokenContext | null;
  onOpenReference?: (name: string) => void;
};

export function ContextStrip({ ctx, onOpenReference }: Props) {
  if (!ctx?.token) {
    return (
      <div className="cfg-context muted" aria-live="polite">
        Select a symbol for docs
      </div>
    );
  }

  return (
    <div className="cfg-context" aria-live="polite">
      <span className={`cfg-context-badge is-${ctx.kind || "meta"}`}>
        {ctx.kind || "meta"}
      </span>
      <button
        type="button"
        className="cfg-context-name"
        onClick={() => onOpenReference?.(ctx.token)}
        title="Open in Reference"
      >
        <code>{ctx.token}</code>
        {ctx.args ? <span className="muted"> {ctx.args}</span> : null}
      </button>
      <span className="cfg-context-desc muted">{ctx.desc}</span>
    </div>
  );
}
