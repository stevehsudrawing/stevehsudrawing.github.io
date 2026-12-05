<!--
  ViewerUsagePopover.vue — the footer help button and its usage table, shared
  by the group, single and skin viewers.  The parent passes one sentence per
  input method the surface implements; an absent prop omits the row, so a
  surface without a keyboard gesture does not render an empty line.  The
  table follows the About page's borderless term/description pattern.
-->
<script setup lang="ts">
import { ref } from "vue";
import { useI18n } from "../../composables/core/useI18n";
import { usePopoverEscape } from "../../composables/modals/usePopoverEscape";
import MaterialSymbol from "../icons/MaterialSymbol.vue";

// =========================================================================
// Props
// =========================================================================

defineProps<{
  /** Pointer gesture sentence, e.g. "scroll to zoom, drag to pan". */
  pointer?: string;
  /** Keyboard gesture sentence; omitted when the surface has none. */
  keyboard?: string;
  /** Touch gesture sentence; omitted when the surface has none. */
  touch?: string;
}>();

// =========================================================================
// State
// =========================================================================

const { t } = useI18n();

/** Whether the popover is open (the trigger toggles it). */
const usageShown = ref(false);

// Escape closes this popover first and keeps the modal open.
usePopoverEscape(usageShown);
</script>

<template>
  <BPopover
    v-model="usageShown"
    :title="t('text-viewer-usage-title')"
    placement="top"
    click
    lazy
    teleport-to="body"
  >
    <template #target>
      <button
        type="button"
        class="btn btn-outline-primary btn-no-border btn-same-padding"
        :aria-label="t('text-viewer-usage')"
      >
        <MaterialSymbol name="help" />
      </button>
    </template>
    <table
      class="viewer-usage-table table table-borderless table-sm w-100 mb-0"
    >
      <tbody>
        <tr v-if="pointer">
          <th scope="row" class="pe-2 align-top">
            <MaterialSymbol name="mouse" />
          </th>
          <td>{{ pointer }}</td>
        </tr>
        <tr v-if="keyboard">
          <th scope="row" class="pe-2 align-top">
            <MaterialSymbol name="keyboard" />
          </th>
          <td>{{ keyboard }}</td>
        </tr>
        <tr v-if="touch">
          <th scope="row" class="pe-2 align-top">
            <MaterialSymbol name="touch_app" />
          </th>
          <td>{{ touch }}</td>
        </tr>
      </tbody>
    </table>
  </BPopover>
</template>

<style scoped>
.viewer-usage-table th {
  font-weight: normal;

  /* Allow the icon to reach the left edge of the `.popover-body` content in
     order to visually align with the `.popover-header`. */
  padding-left: 0;

  /* One icon wide, so every description starts on the same column. */
  width: 1.25rem;
}
</style>
