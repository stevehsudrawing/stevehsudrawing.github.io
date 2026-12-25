<!--
  ResetWarningModal.vue — Confirmation dialog before clearing all
  preferences.  Visibility comes from the shared modal stack.
  Cancel pops back to SettingsModal; Continue resets and clears
  the stack (then redirects to the homepage).
-->
<script setup lang="ts">
import { ref } from "vue";
import { useI18n } from "../../composables/core/useI18n";
import { useStoredValue } from "../../composables/core/useStoredValue";
import { useTheme } from "../../composables/core/useTheme";
import {
  useModalStack,
  useStackModal,
} from "../../composables/modals/useModalStack";
import {
  getStoredEnableAnimations,
  getStoredEnableSwiper,
  getStoredOpenInNewTab,
  setStoredEnableAnimations,
  setStoredEnableSwiper,
  setStoredLang,
  setStoredOpenInNewTab,
} from "../../platform/storage";
import ModalFrame from "../ui/ModalFrame.vue";

// =========================================================================
// State
// =========================================================================

const { visible } = useStackModal("reset-warning");
const { pop, clear } = useModalStack();

const { locale, setLocale } = useI18n();
const { setPreference: setTheme } = useTheme();
const openInNewTab = useStoredValue(
  getStoredOpenInNewTab,
  setStoredOpenInNewTab,
  true,
);
const enableAnimations = useStoredValue(
  getStoredEnableAnimations,
  setStoredEnableAnimations,
  true,
);
const enableSwiper = useStoredValue(
  getStoredEnableSwiper,
  setStoredEnableSwiper,
  true,
);

/** Cancel-button element for keyboard auto-focus. */
const cancelBtnRef = ref<HTMLElement | null>(null);

/** The control the frame focuses on a keyboard open: Cancel. */
const getFocusTarget = (): HTMLElement | null => cancelBtnRef.value;

// =========================================================================
// Actions
// =========================================================================

/** Clear all preferences, dismiss the stack, redirect to the homepage. */
function resetAll(): void {
  openInNewTab.value = true;
  enableAnimations.value = true;
  enableSwiper.value = true;
  setTheme("auto");
  locale.value = "en";
  setLocale("en");
  setStoredLang(null);
  clear();
  window.location.href = "/index.html";
}
</script>

<template>
  <ModalFrame
    v-model="visible"
    :title="{ text: $t('text-warning') }"
    :focus="getFocusTarget"
  >
    <p>
      {{ $t("text-warning-reset-description") }}
    </p>

    <template #primaryControl>
      <button
        ref="cancelBtnRef"
        type="button"
        class="btn btn-outline-secondary btn-no-border"
        @click="pop()"
      >
        {{ $t("text-cancel") }}
      </button>
      <button
        type="button"
        class="btn btn-outline-danger btn-no-border"
        @click="resetAll()"
      >
        {{ $t("text-continue") }}
      </button>
    </template>
  </ModalFrame>
</template>
