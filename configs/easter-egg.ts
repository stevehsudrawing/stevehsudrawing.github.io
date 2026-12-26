/**
 * Easter-egg config — the profile's "major color" and the secret
 * sticker-trigger hashes.  Single source of truth: consumed by
 * app/layouts/default.vue (secret-hash sticker trigger) and by the About page,
 * which shows and copies the same value.
 */

/** The profile's major color, shown on the About page. */
export const MAJOR_COLORS = ["#47c4ee"] as const;

/**
 * URL hashes that directly open the sticker modal (shareable easter-egg
 * link).  Values include the leading "#" to match vue-router's
 * `route.hash` format.  Typed as `readonly string[]` so callers can use
 * `.includes()` with a plain string.
 */
export const STICKER_TRIGGER_HASHES: readonly string[] = MAJOR_COLORS;
