/**
 * Bounce physics notes ported from Playground (engine-fast constants).
 * Used for UI tips only — Jump HUB still scores setups from bounce-setups.json.
 *
 * Source inspiration: Workspace/Playground-main/packages/engine-fast
 */

/** Source tick length (s) at 66 tick. */
export const TICK = 1 / 66;

/** Hull / pose offsets commonly applied before bounce window tests (HU). */
export const OFFSET = {
  crouched: 20,
  ceiling: 4,
};

/**
 * Short tip for the bounce tool chrome — keeps Playground teleheight intuition
 * without embedding the full sim.
 */
export function bouncePhysicsTip() {
  return (
    `Physics note (Playground-aligned): tick=${TICK.toFixed(4)}s · ` +
    `crouch offset ≈ ${OFFSET.crouched} HU · ceiling trim ≈ ${OFFSET.ceiling} HU. ` +
    `Jumpbug windows often start near teleheight − 283×tick.`
  );
}
