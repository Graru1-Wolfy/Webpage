import { MapsGallery } from "../features/maps/MapsGallery";

export function MapsPage() {
  return (
    <div className="surface-dense">
      <header className="page-head">
        <h1>Maps</h1>
        <p>Tempus catalog with Plaza backgrounds, filters, and recommendations.</p>
      </header>
      <MapsGallery />
    </div>
  );
}
