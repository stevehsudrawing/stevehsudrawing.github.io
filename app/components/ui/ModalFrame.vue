<!--
  ModalFrame.vue — the shared shell every modal renders through: the panel,
  the header (BModal's id threading, the meta slot, the header classes), the
  two-cluster footer skeleton, and the keyboard-focus step.

  The frame owns the panel, the header, the footer skeleton and focus, and
  nothing else.  Visibility still comes from `useStackModal` in each modal —
  the frame would otherwise hold a second subscription to the stack — and
  the content, the controls and every closing action stay in the caller.

  The four slots are `meta` (optional, the header's right edge), the default
  slot (the body), `primaryControl` (the footer's right cluster) and
  `secondaryControl` (optional, the footer's left cluster).  The body
  scrolls by default, so a long modal never pushes its own header or footer
  off-screen; `fullBleed` is the one way out, for a dialog that is a stage.

  A parent's scoped styles reach the slot content, because slot content
  renders in the parent's scope; whatever styles the frame might add would
  need `:slotted()` to reach it.  Undeclared attributes fall through to
  BModal.
-->
<script setup lang="ts">
import { BModal } from "bootstrap-vue-next";
import { computed, useSlots } from "vue";

import { useModalFocus } from "../../composables/modals/useModalFocus";
import ModalHeader from "./ModalHeader.vue";

// =========================================================================
// Types
// =========================================================================

/** The header title: the text line, its clamp, and its own face. */
interface ModalFrameTitle {
  /** The visible title line — also the accessible name, via `<id>-label`. */
  text: string;
  /** Clamp the title to one line; pass `false` for text that must stay whole. */
  truncate?: boolean;
  /** Extra class on the labeled span, e.g. the sticker's `font-monospace`. */
  class?: string;
}

// =========================================================================
// Props / Emits
// =========================================================================

const props = withDefaults(
  defineProps<{
    /** The header title; only `text` is required. */
    title: ModalFrameTitle;
    /**
     * Dialog width. `"md"` is Bootstrap's default and renders as no
     * `modal-<size>` class, so the default stays the no-op the ten
     * fixed-width modals need.
     */
    size?: "sm" | "md" | "lg";
    /** Fill the viewport: a `100dvh` dialog whose body is clipped. */
    fullBleed?: boolean;
    /**
     * Let the body scroll instead of the page. On by default; `fullBleed`
     * forces it off, because the class and the clipped body are one fact.
     */
    scrollable?: boolean;
    /** Replaces the default `h5 modal-title` classes on the header. */
    headerClass?: string;
    /**
     * The control keyboard focus lands on after `shown`. A getter, not a
     * ref: a template unwraps refs, so the frame would receive the element
     * value instead of a live source.
     */
    focus?: () => HTMLElement | null;
  }>(),
  {
    size: "md",
    headerClass: "h5 modal-title",
    // A boolean prop that is passed nowhere reads as `false`; the frame's
    // default is the opposite, so the default has to be declared here.
    scrollable: true,
  },
);

const emit = defineEmits<{
  /** Fired after the dialog opened, with focus already placed. */
  shown: [];
  /** Fired after the dialog closed. */
  hidden: [];
}>();

// =========================================================================
// State
// =========================================================================

const visible = defineModel<boolean>({ required: true });

const slots = useSlots();

/** Bootstrap's default width is the absence of a `modal-<size>` class. */
const bsSize = computed(() => (props.size === "md" ? undefined : props.size));

/** The classes the modal asked for, plus the meta row when it has one. */
const headerClasses = computed(() =>
  slots.meta ? `${props.headerClass} modal-header-meta` : props.headerClass,
);

/** The focus getter as a ref, which is what `useModalFocus` takes. */
const focusTarget = computed<HTMLElement | null>(() => props.focus?.() ?? null);

const { onShown } = useModalFocus(focusTarget);

// =========================================================================
// Actions
// =========================================================================

/** Place keyboard focus on the declared control, then run the modal's own work. */
function handleShown(): void {
  onShown();
  emit("shown");
}

/** Forward the close so the modal can dispose whatever it mounted. */
function handleHidden(): void {
  emit("hidden");
}
</script>

<template>
  <BModal
    v-model="visible"
    :size="bsSize"
    :centered="!fullBleed"
    :scrollable="scrollable && !fullBleed"
    :dialog-class="fullBleed ? 'full-bleed-dialog' : undefined"
    :header-class="headerClasses"
    no-header-close
    @shown="handleShown"
    @hidden="handleHidden"
  >
    <template #header="{ id }">
      <ModalHeader
        :id="id"
        :title="title.text"
        :truncate="title.truncate"
        :class="title.class"
      >
        <template v-if="$slots.meta" #meta>
          <slot name="meta" />
        </template>
      </ModalHeader>
    </template>

    <slot />

    <template #footer>
      <div class="w-100 d-flex align-items-center">
        <slot name="secondaryControl" />
        <div class="ms-auto d-flex align-items-center">
          <slot name="primaryControl" />
        </div>
      </div>
    </template>
  </BModal>
</template>
