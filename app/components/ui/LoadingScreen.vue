<!--
  LoadingScreen.vue — full-screen loading overlay controller.
  The static HTML (#loading-screen) renders instantly in each page;
  this component manages the fade-out lifecycle and owns the CSS.
-->
<script setup lang="ts">
import { onMounted } from "vue";

// =========================================================================
// State
// =========================================================================

let loadingEl: HTMLElement | null = null;

// =========================================================================
// Actions
// =========================================================================

onMounted(() => {
  loadingEl = document.getElementById("loading-screen");
});

/**
 * Remove the element once its fade-out ends. When transitions are, or become,
 * disabled (reduced motion / .no-animations), the browser fires no
 * `transitionend`; the fallback timer still removes the invisible overlay.
 * @param el - The loading-screen element.
 */
function afterFadeOut(el: HTMLElement): void {
  let finished = false;
  const finish = (): void => {
    if (finished) return;
    finished = true;
    el.removeEventListener("transitionend", onTransitionEnd);
    el.removeEventListener("transitioncancel", onTransitionEnd);
    el.parentNode?.removeChild(el);
  };
  const onTransitionEnd = (event: Event): void => {
    if ((event as TransitionEvent).propertyName !== "opacity") return;
    finish();
  };
  const duration = parseFloat(getComputedStyle(el).transitionDuration);
  if (!(duration > 0)) {
    finish();
    return;
  }
  el.addEventListener("transitionend", onTransitionEnd);
  el.addEventListener("transitioncancel", onTransitionEnd);
  window.setTimeout(finish, duration * 1000 + 100);
}

/** Hide the loading screen with a fade-out animation, then remove from DOM. */
function hide(): void {
  if (!loadingEl) return;
  loadingEl.classList.add("fade-out");
  afterFadeOut(loadingEl);
}

// =========================================================================
// Expose
// =========================================================================

defineExpose({ hide });
</script>

<template>
  <!-- Static HTML in each page handles instant rendering. -->
  <div></div>
</template>

<style>
/* ==== Loading Screen - initial page load overlay ==== */

.loading-screen {
  position: fixed;
  inset: 0;
  z-index: var(--shlh-z-loading-screen);
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  gap: var(--shlh-space-2xl);
  background-color: var(--bs-body-bg);
  transition: opacity var(--shlh-duration-xl) ease;
  cursor: wait;
}

@supports not (inset: 0) {
  .loading-screen {
    top: 0;
    right: 0;
    bottom: 0;
    left: 0;
  }
}

.loading-screen.fade-out {
  opacity: 0;
  pointer-events: none;
}
</style>
