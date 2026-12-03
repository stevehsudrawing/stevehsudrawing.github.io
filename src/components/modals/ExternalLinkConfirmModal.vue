<!--
  ExternalLinkConfirmModal.vue — External link safety check.
  Props + visibility come from the shared modal stack (useStackModal).
  Confirm and Cancel both pop ONE level (back to the previous modal, if
  any) — the overlay that opened the confirmation is the user's context
  and must survive (e.g. a picture lightbox with the "open in new tab"
  preference); backdrop / Esc clears the whole stack.
-->
<script setup lang="ts">
import { computed, ref } from "vue";
import { useI18n } from "../../composables/core/useI18n";
import { useStoredValue } from "../../composables/core/useStoredValue";
import { useModalFocus } from "../../composables/modals/useModalFocus";
import {
  useModalStack,
  useStackModal,
} from "../../composables/modals/useModalStack";
import { useQRCodeModal } from "../../composables/modals/useQRCodeModal";
import {
  getStoredOpenInNewTab,
  setStoredOpenInNewTab,
} from "../../platform/storage";
import type { TypeAwareImageProps } from "../../types/app";
import CopyButton from "../buttons/CopyButton.vue";
import MaterialSymbol from "../icons/MaterialSymbol.vue";
import TypeAwareImage from "../images/TypeAwareImage.vue";
import TooltipTrigger from "../render-functions/TooltipTrigger.vue";
import TruncatedTitle from "../ui/TruncatedTitle.vue";

// =========================================================================
// State
// =========================================================================

const { visible, props: stackProps } = useStackModal("external-link");
const { pop } = useModalStack();
const { openQRCodeModal } = useQRCodeModal();

const openInNewTab = useStoredValue(
  getStoredOpenInNewTab,
  setStoredOpenInNewTab,
  true,
);
const { t } = useI18n();

/** Open-button element for keyboard auto-focus. */
const openBtnRef = ref<HTMLElement | null>(null);

/** Keyboard-aware focus: move focus to Open button when opened via Tab. */
const { onShown } = useModalFocus(openBtnRef);

// ---- Derived (narrowed from the stack entry) ----

const url = computed(() => stackProps.value?.url ?? "");
const icon = computed<TypeAwareImageProps | null>(
  () => stackProps.value?.icon ?? null,
);
const hideQRButton = computed(() => stackProps.value?.hideQR ?? false);

/** Alt text for the icon. */
const iconAlt = computed(() => icon.value?.imgProps.alt ?? t("text-link"));

/** Icon with the resolved alt injected (ColoredImg requires alt). */
const displayIcon = computed<TypeAwareImageProps | null>(() => {
  const i = icon.value;
  if (!i) return null;
  if (i.type === "picture") {
    return {
      type: "picture",
      imgProps: { ...i.imgProps, alt: iconAlt.value },
    };
  }
  return {
    type: "colored-img",
    imgProps: { ...i.imgProps, alt: iconAlt.value },
  };
});

// =========================================================================
// Actions
// =========================================================================

/**
 * Confirm — open the link, then pop ONE level: only the confirmation is
 * done.  The overlay below (a picture lightbox, for instance) stays; with
 * the new-tab preference the page is not unloaded either, so clearing the
 * stack here would throw the user's context away.  From a plain page this
 * is identical to `clear()` — the stack holds a single entry.
 */
function confirm(): void {
  if (openInNewTab.value) {
    window.open(url.value, "_blank", "noopener,noreferrer");
  } else {
    window.location.href = url.value;
  }
  pop();
}

/**
 * Show the QR code for this URL.
 *
 * The QR opens directly on top of this confirmation.  `hideOpenLink` is
 * set because the confirmation is right below it: the QR's Close pops
 * back here, so an Open Link on the QR would stack a second confirmation.
 */
function showQR(): void {
  openQRCodeModal({
    url: url.value,
    icon: icon.value,
    hideOpenLink: true,
  });
}
</script>

<template>
  <BModal
    v-model="visible"
    :title="$t('text-external-link')"
    header-class="h5 modal-title"
    title-tag="span"
    no-header-close
    centered
    hide-footer
    @shown="onShown"
  >
    <template #title>
      <TruncatedTitle :text="$t('text-external-link')" />
    </template>
    <p class="mb-2">
      {{ $t("text-you-are-about-to-leave") }}
    </p>

    <div class="d-flex align-items-start mb-3">
      <div v-if="displayIcon" class="link-icon-wrapper me-2">
        <TypeAwareImage
          :image="displayIcon"
          :width="32"
          :height="32"
          class="img-fluid"
        />
      </div>
      <code class="d-block p-2 flex-grow-1 user-select-all">{{ url }}</code>
    </div>

    <BFormCheckbox
      id="ext-link-new-tab-toggle"
      v-model="openInNewTab"
      :unchecked-value="false"
      switch
    >
      {{ $t("text-open-in-new-tab") }}
    </BFormCheckbox>

    <template #footer>
      <div class="w-100 d-flex">
        <TooltipTrigger :title="t('text-show-qr-code')">
          <button
            v-if="!hideQRButton"
            type="button"
            class="btn btn-same-padding btn-outline-primary btn-no-border"
            :aria-label="$t('text-show-qr-code')"
            @click="showQR"
          >
            <MaterialSymbol name="qr_code" />
          </button>
        </TooltipTrigger>
        <CopyButton
          tag="button"
          class="btn btn-same-padding btn-outline-primary btn-no-border"
          :copy-text="url"
        >
          <MaterialSymbol name="content_copy" />
        </CopyButton>
        <div class="ms-auto">
          <button
            type="button"
            class="btn btn-outline-secondary btn-no-border"
            @click="pop()"
          >
            {{ $t("text-cancel") }}
          </button>
          <button
            ref="openBtnRef"
            type="button"
            class="btn btn-outline-primary btn-no-border"
            @click="confirm"
          >
            {{ $t("text-open") }}
          </button>
        </div>
      </div>
    </template>
  </BModal>
</template>

<style scoped>
.link-icon-wrapper {
  min-width: 32px;
}
</style>
