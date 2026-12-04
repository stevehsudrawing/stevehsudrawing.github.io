<!--
  LinkButtonGroup.vue — Single link-button group with horizontal scroll hint.
  Renders one LinkButtonGroupData item with its buttons and a
  "scroll horizontally" indicator that appears when the group overflows.
-->
<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref } from "vue";
import { useI18n } from "../../composables/core/useI18n";
import type { LinkButtonData } from "../../types/app";
import MaterialSymbol from "../icons/MaterialSymbol.vue";
import LinkButton from "./LinkButton.vue";

// =========================================================================
// Props
// =========================================================================

defineProps<{
  /** Array of button definitions for this group. */
  buttons: LinkButtonData[];
}>();

// =========================================================================
// State
// =========================================================================

const { t } = useI18n();
const groupRef = ref<HTMLElement | null>(null);
const showHint = ref(false);

// -------------------------------------------------------------------------
// Overflow detection
// -------------------------------------------------------------------------

let resizeTicking = false;

/** Check whether the button group overflows horizontally. */
function checkOverflow(): void {
  const el = groupRef.value;
  if (!el) return;
  showHint.value = el.scrollWidth > el.clientWidth;
}

/** Throttled resize handler. */
function onResize(): void {
  if (!resizeTicking) {
    requestAnimationFrame(() => {
      checkOverflow();
      resizeTicking = false;
    });
    resizeTicking = true;
  }
}

// =========================================================================
// Actions
// =========================================================================

onMounted(async () => {
  await nextTick();
  checkOverflow();
  window.addEventListener("resize", onResize);
});

onBeforeUnmount(() => {
  window.removeEventListener("resize", onResize);
});
</script>

<template>
  <div
    v-if="buttons.length > 0"
    ref="groupRef"
    class="btn-group link-button-group"
  >
    <LinkButton v-for="(button, idx) in buttons" :key="idx" :button="button" />
  </div>
  <div
    v-if="buttons.length > 0 && showHint"
    class="scroll-hint"
    aria-hidden="true"
  >
    <MaterialSymbol name="chevron_left" />
    <span>{{ t("text-scroll-horizontally") }}</span>
    <MaterialSymbol name="chevron_right" />
  </div>
</template>

<style scoped>
.btn-group {
  /* `overflow-x: auto` clips the vertical axis too, so the space the focus ring
     needs is given back here instead of being cut off at the top and bottom. */

  max-width: 100%;
  overflow-x: auto;
  flex-wrap: nowrap;
  -webkit-overflow-scrolling: touch;
  padding: 4px;
  margin: -4px;
}

/* ==== Scroll Hint ==== */

.scroll-hint {
  text-align: center;
  font-size: 0.75rem;
  color: var(--bs-secondary-color, #6e6e6e);
  margin-top: 0.375rem;
  user-select: none;
  animation: scrollHintFadeIn 0.3s ease;
}

/* The hint's arrows sit below its caption on purpose; the rounding keeps them
   on even pixels like every other icon. */
.scroll-hint .material-symbols-outlined {
  font-size: 0.7rem;
  vertical-align: middle;
}

@supports (font-size: round(up, 1em, 2px)) {
  .scroll-hint .material-symbols-outlined {
    font-size: round(up, 0.7rem, 2px);
  }
}

@keyframes scrollHintFadeIn {
  from {
    opacity: 0;
    transform: translateY(-4px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}
</style>
