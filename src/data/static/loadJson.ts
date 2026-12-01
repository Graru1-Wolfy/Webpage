import { publicUrl } from "../../shared/publicUrl";

/** Load a JSON file from `public/` (e.g. `data/academy-servers.json`). */
export async function loadPublicJson<T>(relativePath: string): Promise<T> {
  const res = await fetch(publicUrl(relativePath));
  if (!res.ok) throw new Error(`Failed to load ${relativePath} (${res.status})`);
  return (await res.json()) as T;
}
