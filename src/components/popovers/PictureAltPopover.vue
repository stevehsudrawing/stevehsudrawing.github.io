<!--
  PictureAltPopover.vue — the picture description popover, shared by the
  FeatureAwarePicture overlay and the two picture viewers' footers.

  The trigger is the caller's own button, passed through the default slot,
  so the cards keep their `ALT` pill and the viewers their footer icon
  button with their own styling and placement.  `mode` picks the gesture:
  `hover` (plus focus) for the cards, `click` for the footer buttons.
-->
<script setup lang="ts">
import { computed, ref } from "vue";
import { useI18n } from "../../composables/core/useI18n";
import { usePopoverEscape } from "../../composables/modals/usePopoverEscape";

// =========================================================================
// Props
// =========================================================================

const props = withDefaults(
  defineProps<{
    /** Picture title; the generic label fills in when empty. */
    title?: string;
    /** The picture's alt text — the popover body. */
    alt: string;
    /** Optional secondary line under the alt text. */
    message?: string;
    /** Trigger gesture: cards hover, footer buttons click. */
    mode?: "hover" | "click";
  }>(),
  { title: "", message: "", mode: "click" },
);

// =========================================================================
// State
// =========================================================================

const { t } = useI18n();

/**
 * Popover header — the picture title, or the generic description label when
 * none was passed.  An empty title falls back too: the i18n resolver returns
 * "" for a missing key, and `||` (never `??`) turns that into the default.
 */
const popoverTitle = computed(() => props.title || t("text-image-description"));

/** Whether the popover is open (hover/focus, or the trigger's click). */
const shown = ref(false);

// Escape closes this popover first and keeps the modal open.
usePopoverEscape(shown);
</script>

<template>
  <BPopover
    v-model="shown"
    :title="popoverTitle"
    placement="top"
    lazy
    teleport-to="body"
    :hover="mode === 'hover'"
    :focus="mode === 'hover'"
    :click="mode === 'click'"
  >
    <template #target>
      <slot />
    </template>
    {{ alt }}
    <div v-if="message" class="picture-alt-popover-message">
      <i>{{ message }}</i>
    </div>
  </BPopover>
</template>

<style scoped>
.picture-alt-popover-message {
  margin-top: var(--shlh-space-xs);
  color: var(--bs-secondary-color);
}
</style>
