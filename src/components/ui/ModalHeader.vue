<!--
  ModalHeader.vue — the one modal header: a labeled title and an optional
  right-edge item.

  The span it renders keeps the framework's `.modal-title` class, because
  the global clamp in `styles/base.scss` selects the header's direct child.
  The text is clamped to one line and re-measured (ResizeObserver plus a
  text watcher); while it overflows, the text also joins the tab order and
  mounts through `TooltipTrigger`, so hover or keyboard focus reveals the
  full title.  A short title stays a plain, non-tabbable line.

  Every modal fills BModal's `#header` slot with this component instead of
  passing `:title` and a `#title` slot, so the label id, the clamp, the
  tooltip and the right-edge slot are one contract.  `#header` replaces the
  framework's default header content, which is why the `-label` id has to
  be set here rather than inherited.

  The attributes land on the labeled span instead of the fragment: a modal
  that needs the title in another face passes it as an attribute (the
  sticker modal's `font-monospace`), and the clamp must sit on the element
  that is measured.
-->
<script setup lang="ts">
import { computed, nextTick, onUnmounted, ref, watch } from "vue";
import TooltipTrigger from "../render-functions/TooltipTrigger.vue";

// =========================================================================
// Types
// =========================================================================

/** Public props of `ModalHeader`. */
interface ModalHeaderProps {
  /** BModal's id, from the `#header` slot — the label becomes `<id>-label`. */
  id: string;
  /** The full title text — the visible line and the tooltip share it. */
  title: string;
  /** Clamp the title to one line; pass `false` for text that must stay whole. */
  truncate?: boolean;
}

// =========================================================================
// Props
// =========================================================================

defineOptions({ inheritAttrs: false });

const props = withDefaults(defineProps<ModalHeaderProps>(), {
  truncate: true,
});

/** The id `aria-labelledby` points at. */
const labelId = computed(() => `${props.id}-label`);

// =========================================================================
// State
// =========================================================================

/** The clamped text element (`null` between branch swaps and while unused). */
const el = ref<HTMLElement | null>(null);

/** Whether the text currently overflows its box. */
const truncated = ref(false);

// =========================================================================
// Actions
// =========================================================================

/** Re-measure the element and update `truncated`. */
function measure(): void {
  const node = el.value;
  if (!node) return;
  truncated.value = node.scrollWidth > node.clientWidth;
}

/** Observer handle, re-targeted whenever the element is (re)created. */
let observer: ResizeObserver | null = null;

// The template swaps the `TooltipTrigger` wrapper when `truncated` flips, so
// the element is re-created — re-attach on every change.
watch(
  el,
  (node) => {
    observer?.disconnect();
    observer = null;
    if (node) {
      observer = new ResizeObserver(measure);
      observer.observe(node);
    }
    measure();
  },
  { flush: "post" },
);

// Text changes (language switch, another picture) need a fresh measure.
watch(
  () => props.title,
  () => nextTick(measure),
);

onUnmounted(() => observer?.disconnect());
</script>

<template>
  <span :id="labelId" class="modal-title" v-bind="$attrs">
    <template v-if="truncate">
      <TooltipTrigger v-if="truncated" :title="title">
        <span ref="el" class="modal-title-text" tabindex="0">{{ title }}</span>
      </TooltipTrigger>
      <span v-else ref="el" class="modal-title-text">{{ title }}</span>
    </template>
    <span v-else>{{ title }}</span>
  </span>
  <div v-if="$slots.meta" class="modal-header-meta-item">
    <slot name="meta" />
  </div>
</template>

<style scoped>
/* The block span owns the ellipsis; its width follows the `.modal-title`
   flex item (clamped by the global rule in base.scss). */
.modal-title-text {
  display: block;
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
</style>
