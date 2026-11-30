/** Class pixel icons (public/). */
export const SOLDIER_ICON = `${import.meta.env.BASE_URL}icon-soldier.png`;
export const DEMOMAN_ICON = `${import.meta.env.BASE_URL}icon-demoman.png`;

export function classIconSrc(jumpClass: "soldier" | "demoman") {
  return jumpClass === "demoman" ? DEMOMAN_ICON : SOLDIER_ICON;
}

/** Plaza/Tempus intended_class: 3 = Soldier, 4 = Demoman; anything else = both/unspecified. */
export type IntendedClass = "soldier" | "demoman" | "both";

export function intendedFromPlaza(value: number | null | undefined): IntendedClass {
  if (value === 3) return "soldier";
  if (value === 4) return "demoman";
  return "both";
}
