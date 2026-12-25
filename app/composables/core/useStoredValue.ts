/**
 * Reactive binding for a stored preference.
 *
 * Wraps a typed storage accessor pair (getStoredX / setStoredX from
 * app/platform/storage.ts) in a Vue ref: the ref writes changes back
 * through the setter.  Module-level singleton per getter function —
 * all callers using the same accessor share the same ref.
 *
 * Hydration safety: localStorage exists only in the browser, so the
 * first render always starts from the default value on both sides.
 * The stored value is read once hydration is complete; reading it any
 * earlier would make the client's first render disagree with the HTML
 * that the server rendered from defaults.
 *
 * MANDATORY: only pass real storage accessors from platform/storage.ts.
 * Never pass ad-hoc lambdas that touch localStorage directly.
 */

import { ref, watch, type Ref } from "vue";
import { tryUseNuxtApp } from "nuxt/app";

// =========================================================================
// Module-level ref cache (getter function -> shared Ref)
// =========================================================================

/** Singleton refs keyed by the accessor's getter function. */
const refCache = new Map<() => unknown, Ref<unknown>>();

// =========================================================================
// Composable
// =========================================================================

/**
 * Bind a stored value to a reactive ref.
 *
 * @param get - Storage getter (e.g. getStoredOpenInNewTab).
 * @param set - Storage setter (e.g. setStoredOpenInNewTab).
 * @param defaultValue - Fallback used when the getter returns null.
 * @returns A mutable ref synced to storage, shared across all callers.
 */
export function useStoredValue<T>(
  get: () => T | null,
  set: (value: T) => void,
  defaultValue: T,
): Ref<T> {
  // Return cached singleton if already created for this accessor
  const cached = refCache.get(get);
  if (cached) return cached as Ref<T>;

  const value = ref<T>(defaultValue) as Ref<T>;

  watch(
    value,
    (newVal) => {
      set(newVal);
    },
    { deep: true },
  );

  const readStored = (): void => {
    const stored = get();
    value.value = stored === null ? defaultValue : stored;
  };

  if (import.meta.client) {
    const nuxtApp = tryUseNuxtApp();
    if (nuxtApp?.isHydrating) {
      // Follow-up read after the initial DOM has been adopted.
      nuxtApp.hooks.hookOnce("app:suspense:resolve", readStored);
    } else if (nuxtApp) {
      readStored();
    } else {
      // Module-scope accessors can run before the Nuxt app context
      // exists; deferring by one task keeps the first render stable.
      setTimeout(readStored, 0);
    }
  }

  refCache.set(get, value);
  return value;
}
