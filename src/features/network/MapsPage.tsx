import { MapsGallery } from "./MapsGallery";
import { RecommendPanel } from "./RecommendPanel";

export function MapsPage() {
  return (
    <div className="surface-dense">
      <header className="page-head">
        <h1>Maps</h1>
        <p>Tempus catalog with Plaza backgrounds when available, plus recommendations.</p>
      </header>
      <MapsGallery />
      <RecommendPanel />
    </div>
  );
}
