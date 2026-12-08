<!--
  StickerModal.vue — Displays a theme-aware sticker with a short line.
  Visibility comes from the shared modal stack (useStackModal).
  The title is a non-i18n terminal line (deliberate exception — the
  near-future system-message aesthetic is language-neutral): `< Response`
  (`<` marks system output, character-agnostic).  The shown sticker is
  picked per open from the pool — a random member by default,
  overridable via the stack item's `stickerId`.
-->
<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useI18n } from "../../composables/core/useI18n";
import {
  useModalStack,
  useStackModal,
} from "../../composables/modals/useModalStack";
import { createStickerSrcMap } from "../../core/utils";
import { celebrateAt } from "../../platform/confetti";
import MaterialSymbol from "../icons/MaterialSymbol.vue";
import FeatureAwarePicture from "../images/FeatureAwarePicture.vue";
import TypeAwareLink from "../links/TypeAwareLink.vue";
import TooltipTrigger from "../render-functions/TooltipTrigger.vue";
import ModalFrame from "../ui/ModalFrame.vue";

// =========================================================================
// Constants
// =========================================================================

/**
 * Random pool of stickers (the current roster) — one member is picked
 * per open; an explicit `stickerId` from the stack item overrides it.
 */
const STICKER_POOL = [
  "observing",
  "thumb",
  "offering-tea",
  "right",
  "typing",
  "thinking",
  "low-battery",
] as const;

/**
 * Celebration confetti colors — the brand step and the step that reads as
 * text on a light surface, so the burst stays legible in both themes.
 */
const STICKER_COLORS = ["#47c4ee", "#1780a0"];

/**
 * Terminal "output" title — `<` marks system output (language-neutral,
 * character-agnostic).  Static — no timestamp / log path.
 */
const STICKER_MODAL_TITLE = "Response";

// =========================================================================
// State
// =========================================================================

const { visible, props: stackProps } = useStackModal("sticker");
const { pop } = useModalStack();
const { t } = useI18n();

/** Sticker shown while the modal is open (rolled once per open). */
const stickerId = ref<string>(STICKER_POOL[0]);

/**
 * Roll the shown sticker on every open: the stack item's explicit
 * `stickerId` when given, otherwise a random pool member.
 */
watch(visible, (isVisible) => {
  if (!isVisible) return;
  const explicit = stackProps.value?.stickerId;
  stickerId.value =
    explicit && (STICKER_POOL as readonly string[]).includes(explicit)
      ? explicit
      : STICKER_POOL[Math.floor(Math.random() * STICKER_POOL.length)];
});

/** Close-button element for keyboard auto-focus. */
const closeBtnRef = ref<HTMLElement | null>(null);

/** The control the frame focuses on a keyboard open: Close. */
const getFocusTarget = (): HTMLElement | null => closeBtnRef.value;

/**
 * Shown handler — a small confetti burst from the dialog's center, behind
 * the modal (confetti zIndex is below the modal).  Keyboard focus is the
 * frame's step, which runs first.
 */
function onShown(): void {
  const dialog = document.querySelector<HTMLElement>(
    ".modal.show .modal-dialog",
  );
  celebrateAt(dialog, STICKER_COLORS, { startVelocity: 25 });
}

/** Theme/format-aware source map for the sticker. */
const stickerSrcMap = computed(() => createStickerSrcMap(stickerId.value));

/** Alt text for the sticker. */
const stickerAlt = computed(() => t(`text-sticker-${stickerId.value}-alt`));

/** Title for the ALT popover header. */
const stickerTitle = computed(() => t(`text-sticker-${stickerId.value}-title`));

/** Short line shown below the sticker. */
const message = computed(() => t(`text-sticker-${stickerId.value}-message`));
</script>

<template>
  <ModalFrame
    v-model="visible"
    :title="{
      text: STICKER_MODAL_TITLE,
      truncate: false,
      class: 'font-monospace',
    }"
    header-class="sticker-modal-header"
    :focus="getFocusTarget"
    @shown="onShown"
  >
    <div class="sticker-modal-body">
      <FeatureAwarePicture
        :src-map="stickerSrcMap"
        :feature="['follow-theme']"
        :alt="stickerAlt"
        :title="stickerTitle"
        :width="150"
        :height="150"
        show-alt-button
        class="no-copy solid-bg"
      />
      <span class="text-secondary">{{ message }}</span>
    </div>

    <template #secondaryControl>
      <TooltipTrigger :title="t('text-more-stickers')">
        <TypeAwareLink
          type="internal"
          href="/gallery.html#sticker-collections"
          class="btn btn-same-padding btn-outline-primary btn-no-border"
          :aria-label="t('text-more-stickers')"
          hide-indicator
          no-underline
          @click="pop()"
        >
          <MaterialSymbol name="sticker" />
        </TypeAwareLink>
      </TooltipTrigger>
    </template>

    <template #primaryControl>
      <button
        ref="closeBtnRef"
        type="button"
        class="btn btn-outline-primary btn-no-border"
        @click="pop()"
      >
        {{ $t("text-close") }}
      </button>
    </template>
  </ModalFrame>
</template>

<style>
/* ==== Sticker modal — terminal "system log" header ==== */

.sticker-modal-header {
  display: block;
}

/* Command prompt — "<" marks system output. */
.sticker-modal-header::before {
  content: "<";
  padding-right: var(--shlh-space-md);
  color: var(--bs-primary);
}

.sticker-modal-body {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--shlh-space-xl);
  text-align: center;
}
</style>
