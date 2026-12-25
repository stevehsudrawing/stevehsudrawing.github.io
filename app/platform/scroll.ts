/**
 * Scroll primitives shared by the router policy and in-page controls.
 *
 * This module measures the document and performs explicit scrolls. It never
 * owns history and attaches no listeners.
 */

/** Offset, in CSS pixels, that keeps a landing heading below the fixed navbar. */
export const NAVBAR_SCROLL_OFFSET = 64;

/** Latest navigation generation, advanced by the first router guard. */
let navigationGeneration = 0;

/** Full path of the latest destination that began a navigation generation. */
let navigationDestination = "";

/**
 * Begin a new navigation generation for router-owned scroll waits.
 *
 * @param destination - `to.fullPath` of the navigation that is starting.
 */
export function beginScrollNavigation(destination: string): void {
  navigationGeneration += 1;
  navigationDestination = destination;
}

/**
 * Read the current navigation generation.
 *
 * @returns The monotonic generation number.
 */
export function getScrollNavigationGeneration(): number {
  return navigationGeneration;
}

/**
 * Check whether a scroll wait still belongs to the latest navigation.
 *
 * @param generation - Generation captured when the wait began.
 * @param destination - `to.fullPath` of the destination being awaited.
 * @returns Whether both still match the latest navigation.
 */
export function isCurrentScrollNavigation(
  generation: number,
  destination: string,
): boolean {
  return (
    generation === navigationGeneration && destination === navigationDestination
  );
}

/**
 * Resolve a hash fragment to its element by id rather than by a selector.
 *
 * @param hash - Hash fragment with or without its leading `#`.
 * @returns The target element, or null when the id is empty or absent.
 */
export function getHashTarget(hash: string): HTMLElement | null {
  const id = hash.startsWith("#") ? hash.slice(1) : hash;
  return id ? document.getElementById(id) : null;
}

/**
 * Compute the document position where a hash target should land.
 *
 * @param target - The element the hash names.
 * @returns A nonnegative vertical scroll position below the fixed navbar.
 */
export function getHashScrollTop(target: HTMLElement): number {
  const targetTop = target.getBoundingClientRect().top + window.scrollY;
  return Math.max(0, targetTop - NAVBAR_SCROLL_OFFSET);
}

/**
 * Scroll the page to an element identified by a hash fragment.
 *
 * @param hash - The hash fragment with or without a leading `#`.
 * @param instant - Whether to scroll immediately instead of smoothly.
 * @returns Whether an element was found and a scroll was requested.
 */
export function scrollToHashTarget(hash: string, instant = false): boolean {
  const target = getHashTarget(hash);
  if (!target) return false;
  window.scrollTo({
    top: getHashScrollTop(target),
    behavior: instant ? "instant" : "smooth",
  });
  return true;
}

/**
 * Read the greatest vertical position the document can currently reach.
 *
 * @returns The document's current maximum scroll position in CSS pixels.
 */
export function getMaxScrollTop(): number {
  return Math.max(
    0,
    document.documentElement.scrollHeight - window.innerHeight,
  );
}

/**
 * Check whether the document is tall enough for a saved position.
 *
 * @param top - Desired vertical scroll position in CSS pixels.
 * @returns Whether the current scroll range can reach that position.
 */
export function canReachScrollTop(top: number): boolean {
  return getMaxScrollTop() + 0.5 >= top;
}
