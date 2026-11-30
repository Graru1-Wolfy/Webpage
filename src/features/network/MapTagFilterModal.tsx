import { PLAZA_TAG_GROUPS } from "../../lib/plazaMaps";
import { JumpHubTags } from "../../lib/map-tags.js";

type Props = {
  open: boolean;
  plazaTags: string[];
  localTags: string[];
  onChangePlaza: (tags: string[]) => void;
  onChangeLocal: (tags: string[]) => void;
  onClose: () => void;
};

function toggle(list: string[], tag: string) {
  return list.includes(tag) ? list.filter((t) => t !== tag) : [...list, tag];
}

export function MapTagFilterModal({
  open,
  plazaTags,
  localTags,
  onChangePlaza,
  onChangeLocal,
  onClose,
}: Props) {
  if (!open) return null;

  const localSuggested: string[] = JumpHubTags.SUGGESTED || [];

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
          <h2 id="tag-modal-title">Filter by Tags</h2>
          <button type="button" className="btn" onClick={onClose} aria-label="Close">
            ×
          </button>
        </header>
        <p className="tag-modal-note">
          Filter by Plaza gameplay tags and local Jump HUB tags. Not every map has Plaza tags yet —
          local tags are stored in this browser.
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

        <section className="tag-modal-section">
          <h3 className="tag-modal-section-title">Local Jump HUB</h3>
          <div className="tag-modal-chips">
            {localSuggested.map((tag: string) => (
              <button
                key={tag}
                type="button"
                className={`tag-pill${localTags.includes(tag) ? " active" : ""}`}
                onClick={() => onChangeLocal(toggle(localTags, tag))}
              >
                {tag}
              </button>
            ))}
          </div>
        </section>

        <footer className="tag-modal-foot">
          <button
            type="button"
            className="btn"
            onClick={() => {
              onChangePlaza([]);
              onChangeLocal([]);
            }}
          >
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
