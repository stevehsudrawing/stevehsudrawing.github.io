<!--
  ToastStack.vue — Reactive toast notification stack.
  app/layouts/default.vue provides a `showToast` / `dismissToast` API under a
  shared key, delegating here, so any descendant component can trigger a toast
  without importing legacy modules.

  The stack is a glass panel pinned to the bottom-right on tablet and wider
  and to the bottom-center on mobile. Each toast carries its kind as a border
  accent and a progress-bar countdown, auto-dismisses after its own duration
  (5 s by default), and can drop its close button for a toast that leaves by
  another route — the route-timeout warning reloads the page.
-->
<script setup lang="ts">
import { computed, ref } from "vue";
import { useBreakpoint } from "../../composables/core/useBreakpoint";
import { ToastType } from "../../types/app";

// =========================================================================
// Constants
// =========================================================================

/** Default auto-dismiss duration in milliseconds (5 seconds). */
const TOAST_DURATION_MS = 5000;

/** Max toasts visible at once on small screens (mobile / tablet). */
const MOBILE_MAX_VISIBLE_TOASTS = 1;

/** Max toasts visible at once on large screens (desktop / wide-desktop). */
const DESKTOP_MAX_VISIBLE_TOASTS = 5;

/**
 * Bootstrap utility name for each toast kind, used by the border accent and
 * the progress bar (`error` renders as `danger`).
 */
const TOAST_VARIANTS = {
  [ToastType.Success]: "success",
  [ToastType.Error]: "danger",
  [ToastType.Warning]: "warning",
} as const satisfies Record<ToastType, string>;

// =========================================================================
// Types
// =========================================================================

/** A single toast notification in the stack. */
interface ToastEntry {
  id: number;
  type: ToastType;
  message: string;
  /** Auto-dismiss duration for this toast, in milliseconds. */
  duration: number;
  /** Whether to hide this toast's close button. */
  noCloseButton: boolean;
}

// =========================================================================
// State
// =========================================================================

let nextId = 1;
const toasts = ref<ToastEntry[]>([]);

/** Shared viewport breakpoint — drives the visible-toast cap. */
const breakpoint = useBreakpoint();

/**
 * Max toasts shown at once: 1 on mobile/tablet, 5 on larger screens.
 * Overflow toasts stay in the stack (their own 5 s timer still dismisses
 * them and fires `@hidden`) but are hidden via `.toast-overflow`.
 */
const maxVisibleToasts = computed(() =>
  breakpoint.value === "mobile" || breakpoint.value === "tablet"
    ? MOBILE_MAX_VISIBLE_TOASTS
    : DESKTOP_MAX_VISIBLE_TOASTS,
);

const position = computed(() =>
  breakpoint.value === "mobile" ? "start-50 translate-middle-x" : "end-0",
);

// =========================================================================
// Actions
// =========================================================================

/**
 * Show a toast and return its id.
 * @param type - The toast kind, which selects its border accent.
 * @param message - Text to display in the toast body.
 * @param durationMs - Auto-dismiss duration (in milliseconds, defaults to 5 s).
 * @param noCloseButton - Hide this toast's close button.
 * @returns The toast's id, usable with `dismissToast`.
 */
function showToast(
  type: ToastType,
  message: string,
  durationMs = TOAST_DURATION_MS,
  noCloseButton = false,
): number {
  const id = nextId++;
  toasts.value = [
    ...toasts.value,
    { id, type, message, duration: durationMs, noCloseButton },
  ];
  return id;
}

/**
 * Dismiss a toast before its timer expires.
 * @param id - The unique id assigned when the toast was created.
 */
function dismissToast(id: number): void {
  toasts.value = toasts.value.filter((t) => t.id !== id);
}

/**
 * Whether a toast (by render index) exceeds the visible cap and should be
 * hidden.  Newest toasts are appended last, so the newest N stay visible
 * and the older ones are hidden.
 * @param index - The toast's index in the rendered list.
 */
function isOverflowToast(index: number): boolean {
  return index < toasts.value.length - maxVisibleToasts.value;
}

// =========================================================================
// Expose
// =========================================================================

defineExpose({ showToast, dismissToast });
</script>

<template>
  <div
    v-if="toasts.length > 0"
    id="toast-container"
    class="toast-container position-fixed bottom-0 p-3"
    :class="position"
    aria-live="polite"
    aria-atomic="true"
  >
    <!-- NOTE: do NOT wrap these in <TransitionGroup>.  BToast owns an
         internal <Transition> (v-show based); nesting another transition
         stops its leave hooks from completing, so `hidden` never fires and
         dismissed toasts leak (verified 2026-09-11, bootstrap-vue-next
         1.1.0).  BToast's own fade handles the animation. -->
    <BToast
      v-for="(t, index) in toasts"
      :key="t.id"
      :model-value="t.duration"
      :progress-props="{ variant: TOAST_VARIANTS[t.type] }"
      :no-close-button="t.noCloseButton"
      :class="[
        `border-${TOAST_VARIANTS[t.type]}`,
        { 'toast-overflow': isOverflowToast(index) },
      ]"
      initial-animation
      @hidden="dismissToast(t.id)"
    >
      {{ t.message }}
    </BToast>
  </div>
</template>

<style scoped>
/* --- Toast Tweaks  --- */

/* Overflow toasts: kept in the stack (their auto-dismiss timer still runs
   and removes them) but not rendered on screen.  `!important` is required —
   BToast sets an inline `display: block` during its enter animation, which
   would otherwise beat this class rule. */
.toast-overflow {
  display: none !important;
}

:deep(.progress-bar) {
  transition: width 0s linear;
}

:deep(.btn-close-custom) {
  margin-top: auto;
  margin-bottom: auto;
  margin-right: var(--bs-toast-padding-x);
}

:deep(.progress) {
  --bs-progress-bg: transparent;
}
</style>
