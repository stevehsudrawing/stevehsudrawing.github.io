<!--
  app/layouts/default.vue — the full application's default layout.
  Keeps the static loading overlay and page flow in the server render, with
  browser overlays isolated in client-only boundaries.
-->
<script setup lang="ts">
import "~/styles/bootstrap.scss";
import "@fontsource-variable/inter/opsz-italic.css";
import "@fontsource-variable/inter/opsz.css";
import "@fontsource-variable/roboto-mono/wght.css";
import "~/styles/theme.scss";
import "~/styles/parameters.scss";
import "~/styles/fonts.scss";
import "~/styles/base.scss";
import { computed, nextTick, onMounted, provide, ref, watch } from "vue";

// =========================================================================
// Imports
// =========================================================================

// Nuxt's Vue Router instance
import { useRoute, useRouter } from "vue-router";

// Composables
import { useI18n } from "../composables/core/useI18n";
import { usePageNavigation } from "../composables/core/usePageNavigation";
import { useStoredValue } from "../composables/core/useStoredValue";
import { hydrateThemeState, useTheme } from "../composables/core/useTheme";
import { TOAST_KEY, type ToastApi } from "../composables/core/useToast";
import { useModalStack } from "../composables/modals/useModalStack";
import { usePictureViewerUrl } from "../composables/modals/usePictureViewerUrl";
import { useStickerModal } from "../composables/modals/useStickerModal";

// UI components (template refs)
import SkipButton from "../components/buttons/SkipButton.vue";
import ChangelogModal from "../components/modals/ChangelogModal.vue";
import ExternalLinkConfirmModal from "../components/modals/ExternalLinkConfirmModal.vue";
import GithubEventsModal from "../components/modals/GithubEventsModal.vue";
import PictureGroupViewerModal from "../components/modals/PictureGroupViewerModal.vue";
import PictureViewerModal from "../components/modals/PictureViewerModal.vue";
import QRCodeModal from "../components/modals/QRCodeModal.vue";
import RefreshWarningModal from "../components/modals/RefreshWarningModal.vue";
import ResetWarningModal from "../components/modals/ResetWarningModal.vue";
import SettingsModal from "../components/modals/SettingsModal.vue";
import SkinViewerModal from "../components/modals/SkinViewerModal.vue";
import StickerModal from "../components/modals/StickerModal.vue";
import AppNavbar from "../components/nav/AppNavbar.vue";
import FooterNav from "../components/nav/FooterNav.vue";
import LoadingBar from "../components/ui/LoadingBar.vue";
import LoadingScreen from "../components/ui/LoadingScreen.vue";
import ToastStack from "../components/ui/ToastStack.vue";

// Platform-level modules

import {
  getStoredEnableAnimations,
  getStoredOpenInNewTab,
  setStoredEnableAnimations,
  setStoredOpenInNewTab,
} from "../platform/storage";

import { STICKER_TRIGGER_HASHES } from "../../configs/easter-egg";
import { SITE_NAME } from "../../configs/site-meta";
import { normalizeInternalPath } from "../core/utils";
import { initInputModalityDetection } from "../platform/accessibility";
import { initBootstrapCSSDetection } from "../platform/bootstrap-css-detection";
import { initNoCopyProtection } from "../platform/no-copy";
import { initServiceWorker } from "../platform/service-worker";

// =========================================================================
// State
// =========================================================================

// Page head owns per-page title, language and metadata; these are the
// shell defaults.
useHead({
  htmlAttrs: { lang: "en" },
  title: SITE_NAME,
  noscript: [
    { innerHTML: "<style>#loading-screen{display:none !important}</style>" },
  ],
});

useTheme();
const { initLang, t, locale, setLocale } = useI18n();
useStoredValue(getStoredOpenInNewTab, setStoredOpenInNewTab, true);
const enableAnimations = useStoredValue(
  getStoredEnableAnimations,
  setStoredEnableAnimations,
  true,
);

// ---- Sync .no-animations class to <html> ----

watch(
  enableAnimations,
  (val) => {
    if (typeof document === "undefined") return;
    document.documentElement.classList.toggle("no-animations", !val);
  },
  { immediate: true },
);

/** Vue Router instance (for guards + programmatic navigation). */
const router = useRouter();

/** Current route (reactive — drives Navbar active state). */
const route = useRoute();
const currentPage = computed(() => normalizeInternalPath(route.path));

/** Template refs for imperative show/hide via defineExpose. */
const loadingScreenRef = ref<InstanceType<typeof LoadingScreen>>();
const loadingBarRef = ref<InstanceType<typeof LoadingBar>>();
const toastStackRef = ref<InstanceType<typeof ToastStack>>();

/** Toast API, provided below and shared with the router watchdog. */
const toast: ToastApi = {
  showToast: (type, message, durationMs, noCloseButton) =>
    toastStackRef.value?.showToast(type, message, durationMs, noCloseButton) ??
    -1,
  dismissToast: (id) => toastStackRef.value?.dismissToast(id),
};

// ---- Router guards (LoadingBar, dimming, indicators, title, ?lang=, failover) ----

usePageNavigation(router, loadingBarRef, t, toast);

// ---- Modal stack (all modals coordinate through the shared stack) ----

const { stack, clear } = useModalStack();

/** Sticker-modal opener — the secret-hash trigger's entry point. */
const { openStickerModal } = useStickerModal();

// ---- Lightbox query parameters (?picGroupId= / ?picId=) ----
// The single owner of the lightbox URL state: it opens the viewers for a
// deep link on any page and strips the params once no lightbox is open.

usePictureViewerUrl();

// ---- Leaving a page dismisses any open picture viewer ----
// A viewer left over a navigation would otherwise keep covering the
// destination page.  Only PATH changes count — `?picId=` / `?picGroupId=`
// navigations (managed by the lightbox URL owner) must not close it.
// The router's INITIAL navigation is skipped until `router.isReady()`
// settles: a deep link opens the viewer around the same time, and an
// un-gated clear would race it shut.
// This replaces GalleryPage's former onBeforeUnmount hook.

/** Whether the router's initial navigation has settled. */
const routerReady = ref(false);
void router.isReady().then(() => {
  routerReady.value = true;
});

watch(
  () => route.path,
  () => {
    if (!routerReady.value) return;
    const viewerOpen = stack.value.some(
      (item) =>
        item.id === "picture-viewer" || item.id === "picture-group-viewer",
    );
    if (viewerOpen) clear();
  },
);

// ---- Toast injection ----

/**
 * Provide the toast API to all descendant components.
 * Delegates to ToastStack once it is mounted.  This is needed because
 * ToastStack is a sibling, not an ancestor, of the modal components.
 * Before the stack mounts no toast can be shown yet, so the id is -1.
 */
provide(TOAST_KEY, toast);

// ---- Secret-hash sticker trigger (#47c4ee) ----

/**
 * Open the sticker modal directly when the URL hash is the profile's major
 * color (a shareable easter-egg link), then clear the hash so a refresh does
 * not re-trigger and the router does not try to scroll to it.  The modal's
 * @shown handler fires the confetti burst as usual.
 *
 * `route.hash` includes the leading "#" (e.g. "#47c4ee"), so it is
 * compared directly against STICKER_TRIGGER_HASHES.
 */
watch(
  () => route.hash,
  (hash) => {
    if (import.meta.server) return;
    if (STICKER_TRIGGER_HASHES.includes(hash)) {
      openStickerModal();
      void router.replace({ hash: "" });
    }
  },
  { immediate: true },
);

// ---- Sync ?lang= query changes to the active language ----

/**
 * Internal links that change only the language (a link carrying `?lang=`)
 * navigate without a page reload.  Apply the new `?lang=` instead of
 * leaving the URL and the active language out of sync.  A `?lang=`
 * parameter is not a stored choice: this path applies the language for
 * the visit only.
 * The dropdown path is unaffected (setLocale writes the URL via
 * history.replaceState, which does not change `route.query`).
 */
watch(
  () => route.query.lang,
  (lang) => {
    if (typeof lang === "string" && lang !== locale.value) {
      setLocale(lang);
    }
  },
);

// =========================================================================
// Actions
// =========================================================================

// -------------------------------------------------------------------------
// Initialization orchestration
// -------------------------------------------------------------------------

onMounted(async () => {
  try {
    hydrateThemeState();
    initBootstrapCSSDetection();
    initInputModalityDetection();
    initNoCopyProtection();
    initServiceWorker();
    initLang();
    await nextTick();
    loadingScreenRef.value?.hide();
  } catch (error) {
    console.error("Failed to initialize: " + error);
    loadingScreenRef.value?.hide();
  }
});
</script>

<template>
  <!-- Static overlay elements live outside the main flow. -->
  <SkipButton />

  <AppNavbar ref="appNavbarRef" :current-page="currentPage" />
  <!--
    The loading overlay is static markup so the prerendered page paints it
    before hydration. LoadingScreen fades and removes this element on mount.
    The global noscript rule hides it when scripting is disabled.
  -->
  <div id="loading-screen" class="loading-screen">
    <div class="spinner-border text-primary" role="status">
      <span class="visually-hidden">Loading...</span>
    </div>
  </div>
  <ClientOnly>
    <LoadingScreen ref="loadingScreenRef" />
  </ClientOnly>
  <LoadingBar ref="loadingBarRef" />

  <!-- #page-content stays present while NuxtPage renders the current page. -->
  <main id="page-content" tabindex="-1">
    <slot />
  </main>

  <FooterNav />

  <!--
    Modals and toasts are client-only overlays. Modal visibility lives in the
    shared reactive stack, so an opener triggered during startup still works
    once this subtree mounts. The overlay libraries never evaluate on the
    server and the dialogs are absent from the prerendered document.
  -->
  <ClientOnly>
    <SettingsModal />
    <ExternalLinkConfirmModal />
    <QRCodeModal />
    <ResetWarningModal />
    <GithubEventsModal />
    <PictureGroupViewerModal />
    <PictureViewerModal />
    <StickerModal />
    <ChangelogModal />
    <SkinViewerModal />
    <RefreshWarningModal />
    <ToastStack ref="toastStackRef" />
  </ClientOnly>
</template>
