/**
 * usePageNavigation — Vue Router guard orchestration.
 *
 * Centralises all router-level side effects so app/layouts/default.vue stays
 * lean: LoadingBar integration, content dimming during navigation,
 * page-title updates, `?lang=` query-parameter preservation, and the
 * failed / hung page-load fallback.
 */

import type { Ref } from "vue";
import { START_LOCATION, type Router } from "vue-router";
import { updatePageTitle } from "../../platform/page-title";
import { beginScrollNavigation } from "../../platform/scroll";
import { ToastType } from "../../types/app";
import type { ToastApi } from "./useToast";

// =========================================================================
// Constants
// =========================================================================

/** Time a page chunk may load before the warning toast appears. */
const WARN_AFTER_MS = 5000;

/** Time a navigation may stay pending before the document is replaced. */
const TIMEOUT_MS = 10000;

/** Delay between a failed chunk and the full load, so the toast is read. */
const FAILURE_RELOAD_MS = 2000;

/** Window in which a second failure of the same destination does not reload. */
const LOOP_GUARD_MS = 30000;

/** sessionStorage key holding `{ target, at }` for the loop guard. */
const LOOP_GUARD_KEY = "route-fallback";

// =========================================================================
// Types
// =========================================================================

/** The navigation the watchdog is watching. */
interface PendingNavigation {
  /** `to.fullPath` of the destination. */
  target: string;
  /** Warning toast id, or -1 before the warning is shown. */
  warningToastId: number;
}

/** sessionStorage record of the last full load. */
interface LoopGuardRecord {
  /** `to.fullPath` the full load targeted. */
  target: string;
  /** Epoch milliseconds of the full load. */
  at: number;
}

/**
 * Install router guards for page-navigation side effects.
 *
 * @param router - The Vue Router instance.
 * @param loadingBarRef - Template ref for the LoadingBar component.
 * @param t - Translation function (from useI18n) for page-title updates.
 * @param toast - Toast API used by the load-failure fallback.
 */
export function usePageNavigation(
  router: Router,
  loadingBarRef: Ref<{ show: () => void; complete: () => void } | undefined>,
  t: (key: string) => string,
  toast: ToastApi,
): void {
  // ---- LoadingBar ----
  // Same-page navigations (only ?query / #hash change) are soft — skip the
  // LoadingBar so thumbnail clicks / prev / next / close stay silent.
  router.beforeEach((to, from) => {
    beginScrollNavigation(to.fullPath);
    if (to.path !== from.path) loadingBarRef.value?.show();
  });
  router.afterEach((to, from) => {
    if (to.path !== from.path) loadingBarRef.value?.complete();
  });

  // ---- Content dimming ----
  let initialNavigationDone = false;
  router.beforeEach((to, from) => {
    if (initialNavigationDone && to.path !== from.path) {
      document.getElementById("page-content")?.classList.add("content-dimming");
    }
  });
  router.afterEach((to, from) => {
    if (initialNavigationDone && to.path !== from.path) {
      document
        .getElementById("page-content")
        ?.classList.remove("content-dimming");
    }
    initialNavigationDone = true;
  });
  // ---- Page title ----
  router.afterEach(() => {
    if (typeof document !== "undefined") updatePageTitle(t);
  });

  // ---- Preserve ?lang= across navigations ----
  router.beforeEach((to, from) => {
    const langParam = from.query.lang;
    if (langParam && !to.query.lang) {
      return { ...to, query: { ...to.query, lang: langParam } };
    }
    return true;
  });

  // ---- Failed / hung page load ----
  // A rejected lazy import and a chunk that never settles both leave the URL
  // on the page being left: vue-router writes history only after the
  // navigation resolves.  The watchdog watches the navigation itself, warns
  // at 5 s, and full-loads `to.fullPath` at 10 s; a destination that already
  // failed or timed out within the loop window gets no second attempt.

  /** Whether a navigation error is a failed page-chunk import. */
  function isChunkFailure(error: Error): boolean {
    return /Failed to fetch dynamically imported module|Importing a module script failed|Failed to load resource|Security Error/.test(
      error.message,
    );
  }

  /** The navigation being watched, or null. */
  let pending: PendingNavigation | null = null;
  /** Timer that shows the warning toast. */
  let warnTimer: ReturnType<typeof setTimeout> | undefined;
  /** Timer that performs the full load. */
  let reloadTimer: ReturnType<typeof setTimeout> | undefined;

  /** Drop both timers and forget the watched navigation. */
  function clearWatchdog(): void {
    if (warnTimer !== undefined) clearTimeout(warnTimer);
    if (reloadTimer !== undefined) clearTimeout(reloadTimer);
    warnTimer = undefined;
    reloadTimer = undefined;
    pending = null;
  }

  /** Dismiss the warning toast of the watched navigation, if it is shown. */
  function dismissWarning(): void {
    if (pending && pending.warningToastId >= 0) {
      toast.dismissToast(pending.warningToastId);
    }
  }

  /** Read the loop-guard record; sessionStorage throws in private windows. */
  function readLoopGuard(): LoopGuardRecord | null {
    try {
      const raw = sessionStorage.getItem(LOOP_GUARD_KEY);
      return raw ? (JSON.parse(raw) as LoopGuardRecord) : null;
    } catch {
      return null;
    }
  }

  /** Record a full load so the same destination is not reloaded again. */
  function writeLoopGuard(target: string): void {
    try {
      sessionStorage.setItem(
        LOOP_GUARD_KEY,
        JSON.stringify({ target, at: Date.now() } satisfies LoopGuardRecord),
      );
    } catch {
      // A private window cannot keep the guard; the reload still happens.
    }
  }

  /** Release the loading overlay after a destination stopped reloading. */
  function releaseOverlay(): void {
    loadingBarRef.value?.complete();
    document
      .getElementById("page-content")
      ?.classList.remove("content-dimming");
  }

  /**
   * Full-load the destination after a failed chunk import.
   *
   * The overlay stays up on purpose: the document is replaced after the error
   * toast has been read, and releasing it first would let an opened modal or
   * a scroll position die in the swap.
   *
   * @param target - `to.fullPath` of the destination.
   */
  function fallbackToFullLoad(target: string): void {
    dismissWarning();
    clearWatchdog();
    const guard = readLoopGuard();
    if (guard?.target === target && Date.now() - guard.at < LOOP_GUARD_MS) {
      releaseOverlay();
      toast.showToast(ToastType.Error, t("text-route-load-failed-again"));
      return;
    }
    writeLoopGuard(target);
    toast.showToast(ToastType.Error, t("text-route-load-failed"));
    reloadTimer = setTimeout(
      () => window.location.assign(target),
      FAILURE_RELOAD_MS,
    );
  }

  /**
   * Watch one navigation until it settles: warn at 5 s, reload at 10 s.
   *
   * The warning toast cannot own the reload — `.toast-overflow` and the close
   * button can remove it without firing `@hidden` — so the deadline is a
   * separate timer.  A destination already inside the loop window is caught
   * at the warning tick and released instead.
   *
   * @param target - `to.fullPath` of the destination.
   */
  function startWatchdog(target: string): void {
    dismissWarning();
    clearWatchdog();
    pending = { target, warningToastId: -1 };
    warnTimer = setTimeout(() => {
      if (pending?.target !== target) return;
      const guard = readLoopGuard();
      if (guard?.target === target && Date.now() - guard.at < LOOP_GUARD_MS) {
        releaseOverlay();
        toast.showToast(ToastType.Error, t("text-route-load-failed-again"));
        clearWatchdog();
        return;
      }
      const warningToastId = toast.showToast(
        ToastType.Warning,
        t("text-route-timeout-warning"),
        TIMEOUT_MS - WARN_AFTER_MS,
        true,
      );
      if (pending?.target === target) pending.warningToastId = warningToastId;
      reloadTimer = setTimeout(() => {
        if (pending?.target !== target) return;
        writeLoopGuard(target);
        window.location.assign(target);
      }, TIMEOUT_MS - WARN_AFTER_MS);
    }, WARN_AFTER_MS);
  }

  /**
   * Settle the watched navigation: dismiss its warning, drop the timers.
   *
   * @param target - `to.fullPath` of the settled navigation.
   */
  function finishWatchdog(target: string): void {
    if (pending?.target !== target) return;
    dismissWarning();
    clearWatchdog();
  }

  router.beforeEach((to, from) => {
    // Query / hash-only navigations load no chunk; they never start a timer.
    if (to.path === from.path) return true;
    startWatchdog(to.fullPath);
    return true;
  });
  router.afterEach((to) => finishWatchdog(to.fullPath));
  router.onError((error, to) => {
    if (isChunkFailure(error)) fallbackToFullLoad(to.fullPath);
  });

  // The initial navigation starts at `app.use(router)`, before App mounts, so
  // its guards run after this setup; seeding from `window.location` covers the
  // root entry, where no path changes and the guard above never starts one.
  if (router.currentRoute.value === START_LOCATION) {
    startWatchdog(
      window.location.pathname + window.location.search + window.location.hash,
    );
  }
}
