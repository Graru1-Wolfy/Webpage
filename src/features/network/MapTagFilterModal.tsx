import { PLAZA_TAG_GROUPS } from "../../lib/plazaMaps";

type Props = {
  open: boolean;
  plazaTags: string[];
  onChangePlaza: (tags: string[]) => void;
  onClose: () => void;
};

function toggle(list: string[], tag: string) {
  return list.includes(tag) ? list.filter((t) => t !== tag) : [...list, tag];
}

export function MapTagFilterModal({ open, plazaTags, onChangePlaza, onClose }: Props) {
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
          Gameplay tags from Tempus Plaza (when the Plaza relay is allowed). Not every map is tagged
          yet.
        </p>

        {PLAZA_TAG_GROUPS.map((group) => (
          <section key={group.id} className="tag-modal-section">
            <h3 className={`tag-modal-section-title accent-${group.accent}`}>{group.label}</h3>
            <div className="tag-modal-chips">
              {group.tags.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  className={`tag-pill accent-${group.accent}${plazaTags.includes(tag) ? " active" : ""}`}
                  onClick={() => onChangePlaza(toggle(plazaTags, tag))}
                >
                  {tag}
                </button>
              ))}
            </div>
          </section>
        ))}

        <footer className="tag-modal-foot">
          <button type="button" className="btn" onClick={() => onChangePlaza([])}>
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
