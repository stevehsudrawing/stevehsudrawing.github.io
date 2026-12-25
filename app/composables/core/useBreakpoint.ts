/**
 * Breakpoint composable — reactive viewport-width breakpoint for Vue 3.
 *
 * Returns a SINGLE shared `Ref<Breakpoint>` that all components can observe.
 * The breakpoint is derived from `window.innerWidth` against Bootstrap's
 * `md` (768 px), `xl` (1200 px), and `xxl` (1400 px) thresholds:
 *
 *   < 768 px   →  "mobile"
 *   ≤ 1200 px  →  "tablet"
 *   ≤ 1400 px  →  "desktop"
 *   > 1400 px  →  "wide-desktop"
 *
 * The mobile edge is `<` rather than `≤` because Bootstrap's `expand-md` starts
 * its desktop rules at 768: at exactly 768 the bar has no toggler, so calling
 * it mobile would leave the page with no way to open the navigation.
 *
 * Uses a **module-level singleton** pattern: the resize listener is
 * registered once (on first call) and torn down when the last consumer
 * unmounts.  Resize events are throttled via `requestAnimationFrame`.
 *
 * @returns A shared `Ref<Breakpoint>` — all callers see the same value.
 *
 * @example
 * const breakpoint = useBreakpoint();
 * // breakpoint.value === "mobile" | "tablet" | "desktop" | "wide-desktop"
 */

import { onBeforeUnmount, onMounted, ref, type Ref } from "vue";
import type { Breakpoint } from "../../types/app";

// =========================================================================
// Module-level shared state (singleton — all components share the same ref)
// =========================================================================

/**
 * Shared breakpoint ref — initialized once, shared across all callers.
 * Starts at the SSR default and is refreshed by each consumer's onMounted.
 */
const breakpoint = ref<Breakpoint>("desktop");

// ---- Resize listener ref-counting ----

let resizeTicking = false;
let listenerCount = 0;

function handleResize(): void {
  if (!resizeTicking) {
    requestAnimationFrame(() => {
      breakpoint.value = computeBreakpoint();
      resizeTicking = false;
    });
    resizeTicking = true;
  }
}

function addResizeListener(): void {
  listenerCount++;
  if (listenerCount === 1) {
    window.addEventListener("resize", handleResize);
  }
}

function removeResizeListener(): void {
  listenerCount--;
  if (listenerCount === 0) {
    window.removeEventListener("resize", handleResize);
  }
}

// =========================================================================
// Helpers
// =========================================================================

/** Compute the current breakpoint from window.innerWidth. */
function computeBreakpoint(): Breakpoint {
  if (typeof window === "undefined") return "desktop";
  const w = window.innerWidth;
  if (w < 768) return "mobile";
  if (w <= 1200) return "tablet";
  if (w <= 1400) return "desktop";
  return "wide-desktop";
}

// =========================================================================
// Composable
// =========================================================================

/**
 * Reactive viewport breakpoint detection.
 * Returns a shared singleton `Ref<Breakpoint>` that updates on window resize.
 */
export function useBreakpoint(): Ref<Breakpoint> {
  onMounted(() => {
    // Sync on mount in case the breakpoint changed between module init and
    // component mount (e.g. orientation change while page was hidden).
    breakpoint.value = computeBreakpoint();
    addResizeListener();
  });

  onBeforeUnmount(() => {
    removeResizeListener();
  });

  return breakpoint;
}
