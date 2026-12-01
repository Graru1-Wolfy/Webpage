import { PLAZA_TAG_GROUPS } from "../../data/plaza/plazaMaps";
import { cycleTagLists } from "../../shared/filterTriState";

type Props = {
  open: boolean;
  plazaTags: string[];
  plazaTagsExclude: string[];
  tagCounts: Record<string, number>;
  onChangePlaza: (include: string[], exclude: string[]) => void;
  onClose: () => void;
};

export function MapTagFilterModal({
  open,
  plazaTags,
  plazaTagsExclude,
  tagCounts,
  onChangePlaza,
  onClose,
}: Props) {
  if (!open) return null;

  return (
    <div className="tag-modal-root" role="presentation" onClick={onClose}>
      <div
        className="tag-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="tag-modal-title"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="tag-modal-head">
          <h2 id="tag-modal-title">Filter by Plaza tags</h2>
          <button type="button" className="btn" onClick={onClose} aria-label="Close">
            ×
          </button>
        </header>
        <p className="tag-modal-note">
          Click cycles: none → include (green) → exclude (strikethrough) → none. Counts follow the
          current Maps filters and Recommend mode.
        </p>

        {PLAZA_TAG_GROUPS.map((group) => (
          <section key={group.id} className="tag-modal-section">
            <h3 className={`tag-modal-section-title accent-${group.accent}`}>{group.label}</h3>
            <div className="tag-modal-chips">
              {group.tags.map((tag) => {
                const count = tagCounts[tag] ?? 0;
                const included = plazaTags.includes(tag);
                const excluded = plazaTagsExclude.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    className={`tag-pill accent-${group.accent}${included ? " active filter-include" : ""}${excluded ? " filter-tag-exclude" : ""}`}
                    onClick={() => {
                      const next = cycleTagLists(plazaTags, plazaTagsExclude, tag);
                      onChangePlaza(next.include, next.exclude);
                    }}
                    disabled={count === 0 && !included && !excluded}
                  >
                    {tag} · {count}
                  </button>
                );
              })}
            </div>
          </section>
        ))}

        <footer className="tag-modal-foot">
          <button type="button" className="btn" onClick={() => onChangePlaza([], [])}>
            Clear tags
          </button>
          <button type="button" className="btn btn-cta" onClick={onClose}>
            Done
          </button>
        </footer>
      </div>
    </div>
  );
}
