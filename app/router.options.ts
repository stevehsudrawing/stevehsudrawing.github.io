/**
 * Nuxt router options for history-aware and in-page scrolling.
 *
 * Vue Router alone decides saved positions, hash landings and same-page query
 * preservation. Every asynchronous decision is bounded and tied to the latest
 * navigation generation started by the page-navigation guards.
 */
import {
  START_LOCATION,
  type LocationQuery,
  type RouteLocationNormalized,
  type RouteLocationNormalizedLoaded,
} from "vue-router";
import type { RouterConfig } from "nuxt/schema";
import {
  canReachScrollTop,
  getHashScrollTop,
  getHashTarget,
  getScrollNavigationGeneration,
  isCurrentScrollNavigation,
} from "./platform/scroll";

/** Animation-frame ceiling for both hash targets and saved positions. */
const MAX_SCROLL_WAIT_FRAMES = 60;

/** Same-page query keys whose changes deliberately preserve scroll position. */
const PRESERVED_QUERY_KEYS = ["lang", "picId", "picGroupId"] as const;

/**
 * Whether the first navigation still has Nuxt's initial-route sync to apply.
 *
 * Nuxt first resolves the document route without its query or hash, then
 * synchronizes the full browser location. That second callback belongs to the
 * initial landing, so it must not animate an already-deep destination.
 */
let initialRouteSyncPending = false;

/** A resolved router scroll position, or false to leave scrolling untouched. */
type ScrollOutcome =
  | {
      left: number;
      top: number;
      behavior?: ScrollOptions["behavior"];
    }
  | false;

/**
 * Normalize a path for same-document comparison.
 *
 * @param path - The route path to normalize.
 * @returns The path without trailing slashes, or `/` for the root.
 */
function normalizePath(path: string): string {
  return path.replace(/\/+$/, "") || "/";
}

/**
 * Serialize a route query independently of key insertion order.
 *
 * @param query - The normalized route query.
 * @param omitPreserved - Whether to omit the three scroll-preserving keys.
 * @returns A stable representation suitable for equality comparison.
 */
function serializeQuery(query: LocationQuery, omitPreserved: boolean): string {
  const entries = Object.keys(query)
    .filter(
      (key) =>
        !omitPreserved ||
        !(PRESERVED_QUERY_KEYS as readonly string[]).includes(key),
    )
    .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
    .map((key) => [key, query[key]]);
  return JSON.stringify(entries) ?? "";
}

/**
 * Decide whether a same-path navigation without a destination hash keeps its
 * current scroll position.
 *
 * A preserved query-key change keeps the position. Removing a hash keeps it
 * only when the rest of the query is unchanged, so the secret-hash cleanup
 * cannot also mask an unrelated destination change.
 *
 * @param to - Destination of the same-path navigation.
 * @param from - Current route the navigation starts from.
 * @returns Whether Vue Router should leave the current position untouched.
 */
function shouldKeepSamePathPosition(
  to: RouteLocationNormalized,
  from: RouteLocationNormalizedLoaded,
): boolean {
  const unpreservedEqual =
    serializeQuery(to.query, true) === serializeQuery(from.query, true);
  if (!unpreservedEqual) return false;
  if (
    from.hash &&
    serializeQuery(to.query, false) !== serializeQuery(from.query, false)
  ) {
    return false;
  }
  return true;
}

/**
 * Wait for a destination hash target and return its offset landing position.
 *
 * @param to - Destination carrying the hash.
 * @param immediate - Whether the landing must ignore the document's smooth
 *   scroll behavior.
 * @returns The landing coordinates, or false when superseded.
 */
function waitForHashTarget(
  to: RouteLocationNormalized,
  immediate: boolean,
): Promise<ScrollOutcome> {
  const generation = getScrollNavigationGeneration();
  return new Promise((resolve) => {
    let remainingFrames = MAX_SCROLL_WAIT_FRAMES;

    /** Check one frame for a current navigation and an available target. */
    function checkFrame(): void {
      if (!isCurrentScrollNavigation(generation, to.fullPath)) {
        resolve(false);
        return;
      }
      const target = getHashTarget(to.hash);
      if (target) {
        resolve({
          left: 0,
          top: getHashScrollTop(target),
          behavior: immediate ? "instant" : "smooth",
        });
        return;
      }
      if (remainingFrames === 0) {
        resolve({ left: 0, top: 0 });
        return;
      }
      remainingFrames -= 1;
      requestAnimationFrame(checkFrame);
    }

    checkFrame();
  });
}

/**
 * Wait for asynchronous content to grow the document enough for a saved
 * position. At the frame bound, resolve the saved position as a best effort.
 *
 * @param to - Destination whose saved position is being restored.
 * @param savedPosition - Coordinates Vue Router stored for the history entry.
 * @returns The saved position, or false when superseded.
 */
function waitForSavedPosition(
  to: RouteLocationNormalized,
  savedPosition: {
    left: number;
    top: number;
    behavior?: ScrollOptions["behavior"];
  },
): Promise<ScrollOutcome> {
  const generation = getScrollNavigationGeneration();
  return new Promise((resolve) => {
    let remainingFrames = MAX_SCROLL_WAIT_FRAMES;

    /** Check one frame for a current navigation and enough document height. */
    function checkFrame(): void {
      if (!isCurrentScrollNavigation(generation, to.fullPath)) {
        resolve(false);
        return;
      }
      if (canReachScrollTop(savedPosition.top) || remainingFrames === 0) {
        resolve({ ...savedPosition, behavior: "instant" });
        return;
      }
      remainingFrames -= 1;
      requestAnimationFrame(checkFrame);
    }

    checkFrame();
  });
}

/** Vue Router configuration that owns every history-aware scroll decision. */
const routerOptions: RouterConfig = {
  scrollBehavior(to, from, savedPosition) {
    const isInitialNavigation = from === START_LOCATION;
    const isInitialRouteSync =
      initialRouteSyncPending &&
      !isInitialNavigation &&
      to.fullPath === from.fullPath;
    if (from === START_LOCATION) {
      initialRouteSyncPending = true;
    } else {
      initialRouteSyncPending = false;
    }
    if (
      normalizePath(to.path) === normalizePath(from.path) &&
      !to.hash &&
      !savedPosition
    ) {
      return shouldKeepSamePathPosition(to, from) ? false : { left: 0, top: 0 };
    }
    if (to.hash) {
      return waitForHashTarget(
        to,
        isInitialNavigation || isInitialRouteSync || savedPosition !== null,
      );
    }
    if (savedPosition) return waitForSavedPosition(to, savedPosition);
    return { left: 0, top: 0 };
  },
};

export default routerOptions;
