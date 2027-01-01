<!--
  FeatureAwarePicture.vue — universal non-colored image component.

  Merges the old FeatureAwareImg (bare <img>) and FeatureAwarePicture
  (<picture> wrapper) into a single component.  Rendering strategy:

    src provided           → <img> with static src
    srcMap without avif    → <img> with theme/language-resolved src
    srcMap with avif       → <picture> with AVIF + WebP <source> elements

  Colored (CSS mask) rendering is handled by the separate ColoredImg
  component.  This component does NOT output data-img-feature.

  The image always renders inside the single positioned root wrapper
  (`.feature-aware-picture`) — the positioning context for the overlay
  controls and the failure badge.  A bare root is not an option: an
  overlay button or the failure badge placed against a `> img` /
  `> picture` child has no positioning context, so every consumer
  selects through the wrapper chain
  (`.feature-aware-picture > picture > img`).

  Overlay controls (opt-in): with `showAltButton` and/or `previewable`
  the component adds corner controls on the bottom edge — an ALT button
  opening the shared PictureAltPopover (the picture title, falling back to
  the generic description label, the image description and the optional
  `message` as its secondary line), and a preview button opening the
  single-image viewer (or the GROUP viewer when `previewGroupId` is set).
  `relatedLink` is carried for the lightboxes only; `message` renders only
  in the description popover.

  Failure handling: a failed image keeps the neutral plate
  (`--bs-secondary-bg`, no shimmer) and lets the browser render its
  fallback content (the alt text) inset by 0.25 rem; a decorative
  `broken_image` badge marks the failure and the preview button hides.
  The ALT button remains (the alt text is the useful information).
  `load` / `error` are emitted for external consumers — the Carousel
  gates its autoplay on the first slide settling.
-->
<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { useI18n } from "../../composables/core/useI18n";
import { useTheme } from "../../composables/core/useTheme";
import { usePictureGroupViewerModal } from "../../composables/modals/usePictureGroupViewerModal";
import { usePictureViewerModal } from "../../composables/modals/usePictureViewerModal";
import { resolveLanguageAwareString } from "../../core/utils";
import type {
  FeatureAwarePictureProps,
  Lang,
  ThemeAwareImgSrcMap,
} from "../../types/app";
import MaterialSymbol from "../icons/MaterialSymbol.vue";
import PictureAltPopover from "../popovers/PictureAltPopover.vue";
import TooltipTrigger from "../render-functions/TooltipTrigger.vue";

// =========================================================================
// Props
// =========================================================================

const props = defineProps<FeatureAwarePictureProps>();

const emit = defineEmits<{
  /** The current source finished loading (also emitted on a cache hit). */
  load: [];
  /** The current source failed to load (missing file / network). */
  error: [];
}>();

// =========================================================================
// State
// =========================================================================

const { appliedTheme } = useTheme();
const { locale, t } = useI18n();
const { openPictureViewerModal } = usePictureViewerModal();
const { openPictureGroupViewerModal } = usePictureGroupViewerModal();

const loaded = ref(false);
const failed = ref(false);
const imgRef = ref<HTMLImageElement>();

// -------------------------------------------------------------------------
// Overlay controls (ALT / preview) — opt-in via props
// -------------------------------------------------------------------------

/** ALT corner button — only when requested AND an alt text exists. */
const hasAltButton = computed(() => !!props.showAltButton && !!props.alt);

/** Whether the positioned wrapper + overlay controls are rendered. */
const hasOverlayControls = computed(
  () => hasAltButton.value || !!props.previewable,
);

// -------------------------------------------------------------------------
// Feature checks
// -------------------------------------------------------------------------

const followTheme = computed(() =>
  (props.feature ?? []).includes("follow-theme"),
);
const followLanguage = computed(() =>
  (props.feature ?? []).includes("follow-language"),
);

// -------------------------------------------------------------------------
// Resolved theme / language keys
// -------------------------------------------------------------------------

// The swap follows `appliedTheme` — the theme actually on the page:
// it waits for the data-bs-theme flip so the new source appears under
// the transition overlay, synchronized with the CSS change.
const resolvedTheme = computed(() =>
  followTheme.value ? appliedTheme.value : "light",
);
const resolvedLang = computed(() =>
  followLanguage.value ? locale.value : "en",
);

// -------------------------------------------------------------------------
// Source resolution
// -------------------------------------------------------------------------

/**
 * Resolve a single theme-keyed src map to a URL.
 *
 * @param themeMap - The theme-aware source map to resolve.
 * @param theme - Target theme key ("light" or "dark").
 * @param lang - Target language key ("en", "zh-Hans", "zh-Hant").
 * @returns The resolved URL string, or undefined.
 */
function resolveThemeSrc(
  themeMap: ThemeAwareImgSrcMap | undefined,
  theme: string,
  lang: string,
): string | undefined {
  if (!themeMap) return undefined;

  // Theme: try target → fall back to light
  const langMap =
    themeMap[theme as keyof ThemeAwareImgSrcMap] ?? themeMap.light;

  // Language: exact match → fall back to en (shared resolver)
  return resolveLanguageAwareString(langMap, lang as Lang) || undefined;
}

/** Resolved <img> src — always from webp (or static `src`). */
const resolvedImgSrc = computed(() => {
  if (props.src) return props.src;
  if (!props.srcMap) return "";
  return (
    resolveThemeSrc(
      props.srcMap.webp,
      resolvedTheme.value,
      resolvedLang.value,
    ) ?? ""
  );
});

/** Resolved AVIF src — only when srcMap.avif is present. */
const resolvedAvifSrc = computed(() => {
  if (!props.srcMap?.avif) return undefined;
  return resolveThemeSrc(
    props.srcMap.avif,
    resolvedTheme.value,
    resolvedLang.value,
  );
});

/** Whether to render a full <picture> element. */
const renderPicture = computed(() => !!props.srcMap?.avif);

/**
 * Whether the layout space is reserved before the image loads —
 * either via an explicit `aspectRatio` (ratio box) or via both
 * `width` and `height` (fixed pixel box, e.g. HeroSection).
 */
const hasReservedSpace = computed(
  () =>
    props.aspectRatio !== undefined ||
    (props.width !== undefined && props.height !== undefined),
);

/**
 * Combined class: the passed-in class plus the conditional
 * `img-loading-placeholder` marker (drives the shimmer placeholder
 * whenever the layout space is reserved).  Tokens are deduplicated —
 * several sources may legitimately repeat one (registry `noCopy`, a
 * template class, a consumer override).
 */
const imgClass = computed(() => {
  const tokens = (props.class ?? "").split(/\s+/).filter(Boolean);
  if (hasReservedSpace.value) tokens.push("img-loading-placeholder");
  return [...new Set(tokens)];
});

// =========================================================================
// Actions
// =========================================================================

function onLoad(): void {
  loaded.value = true;
  emit("load");
}

function onError(): void {
  failed.value = true;
  emit("error");
}

/**
 * Preview button click — the GROUP viewer when `previewGroupId` +
 * `pictureId` are set (a browsable group), the single-image viewer with
 * these props otherwise.
 */
function onPreviewClick(): void {
  if (props.previewGroupId && props.pictureId) {
    openPictureGroupViewerModal({
      picGroupId: props.previewGroupId,
      picId: props.pictureId,
    });
    return;
  }
  openPictureViewerModal({ ...props });
}

onMounted(() => {
  // Cache-hit settle check (the load event may have fired before mount).
  if (imgRef.value?.complete) {
    if (imgRef.value.naturalWidth > 0) {
      loaded.value = true;
      emit("load");
    } else {
      failed.value = true;
      emit("error");
    }
  }
});

// Re-sample when the resolved source changes (theme / language switch)
// and reset the settle state: the new source must re-run its shimmer /
// fade-in (previously a swapped source skipped straight to "loaded").
watch([resolvedImgSrc, resolvedAvifSrc], () => {
  loaded.value = false;
  failed.value = false;
});
</script>

<template>
  <!--
    One positioned root: hosts the picture chain, the optional corner
    controls and the failure badge.  The img markup repeats for the
    <picture> / plain-<img> cases (the <source> element cannot be
    conditionally included without extending the wrapper chain).
  -->
  <div class="feature-aware-picture">
    <picture v-if="renderPicture">
      <source
        type="image/avif"
        :srcset="resolvedAvifSrc"
        :fetchpriority="fetchpriority"
      />
      <img
        ref="imgRef"
        :src="resolvedImgSrc"
        :alt="alt"
        :width="width"
        :height="height"
        :style="{
          width: width,
          height: height,
          aspectRatio:
            aspectRatio !== undefined ? String(aspectRatio) : undefined,
        }"
        :class="imgClass"
        :loading="loading"
        :fetchpriority="fetchpriority"
        :data-img-loaded="loaded ? '' : undefined"
        :data-img-failed="failed ? '' : undefined"
        @load="onLoad"
        @error="onError"
      />
    </picture>

    <img
      v-else
      ref="imgRef"
      :src="resolvedImgSrc"
      :alt="alt"
      :width="width"
      :height="height"
      :style="{
        width: width,
        height: height,
        aspectRatio:
          aspectRatio !== undefined ? String(aspectRatio) : undefined,
      }"
      :class="imgClass"
      :loading="loading"
      :fetchpriority="fetchpriority"
      :data-img-loaded="loaded ? '' : undefined"
      :data-img-failed="failed ? '' : undefined"
      @load="onLoad"
      @error="onError"
    />

    <!-- ==== Overlay controls: ALT (left) + preview (right) ==== -->
    <div v-if="hasOverlayControls" class="picture-overlay-controls">
      <PictureAltPopover
        v-if="hasAltButton"
        :title="title"
        :alt="alt ?? ''"
        :message="message"
        mode="hover"
      >
        <button
          type="button"
          class="btn btn-outline-secondary picture-overlay-btn picture-overlay-btn-alt"
          :aria-label="t('text-image-description')"
        >
          <MaterialSymbol name="info" />
        </button>
      </PictureAltPopover>
      <TooltipTrigger
        v-if="previewable && !failed"
        :title="t('text-image-preview')"
      >
        <button
          type="button"
          class="btn btn-outline-secondary picture-overlay-btn picture-overlay-btn-preview"
          :aria-label="t('text-image-preview')"
          @click="onPreviewClick"
        >
          <MaterialSymbol name="zoom_in" />
        </button>
      </TooltipTrigger>
    </div>

    <!-- ==== Failure badge (decorative — the alt text carries the
         information; the plate sits where the preview button would) ==== -->
    <span v-if="failed" class="img-failure-badge" aria-hidden="true">
      <MaterialSymbol name="broken_image" />
    </span>
  </div>
</template>

<style scoped>
/* ==== Image loading opacity (global, applies site-wide) ==== */

img {
  opacity: var(--shlh-opacity-loading);
  transition: opacity var(--shlh-duration-md) ease;
  cursor: wait;
}

img[data-img-loaded] {
  opacity: 1;
  cursor: inherit;
}

/* Failed source: keep the neutral plate and let the browser render its
   fallback content (the alt text — inset by the padding rule below);
   the badge marks the failure. */
img[data-img-failed] {
  opacity: 1;
  cursor: inherit;
  background-color: var(--bs-secondary-bg);
}

/* Fallback-content inset: while the browser renders the img's own
   fallback content (the alt text — possible while loading, certain in
   the failed state), keep it 0.25 rem off the element edge.  The
   reserved boxes are border-box sized, so the outer box never changes. */
.img-loading-placeholder:not([data-img-loaded]):not([data-img-failed]),
img[data-img-failed] {
  padding: var(--shlh-space-xs);
}

/* ==== Root wrapper (controls + failure badge context) ==== */

/* The wrapper's base rule lives in the unscoped block below. */

/* Full-area layer: keeps every control anchored to the image corners
   whatever element the popover trigger renders in between. */
.picture-overlay-controls {
  position: absolute;
  inset: 0;
  z-index: var(--shlh-z-on-image);
  pointer-events: none;
}

/* Corner buttons: `btn-outline-secondary` on the body surface. The scoped
   rule owns the placement and the size (one square from the shared
   `--shlh-size-picture-control-btn`); the border and the colors come from
   the button variables, so the global solid hover applies. Collapsed to a
   point, growing diagonally out of their own corner in 0.1 s (same visual
   language as the Carousel controls). Scaling keeps the reveal off the
   layout: the buttons are absolutely placed, so `transform` paints the
   growth without a reflow. */
.picture-overlay-btn {
  --bs-btn-bg: var(--bs-body-bg);

  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: var(--shlh-size-picture-control-btn);
  height: var(--shlh-size-picture-control-btn);
  font-size: var(--shlh-font-size-picture-control-btn);
  line-height: 1;
  padding: 0;
  border-radius: var(--bs-border-radius);
  position: absolute;
  bottom: 0;
  transform: scale(0);
  pointer-events: none;
  transition:
    transform var(--shlh-duration-xs) ease,
    color var(--shlh-duration-xs) ease,
    background-color var(--shlh-duration-xs) ease;
}

.picture-overlay-btn-alt {
  left: 0;
  transform-origin: left bottom;
  cursor: default;
}

.picture-overlay-btn-preview {
  right: 0;
  transform-origin: right bottom;
  cursor: pointer;
}

/* Reveal: pointer modality via wrapper hover / focus; the touch and
   keyboard modalities keep the controls visible (input-modality
   classes on <html>). */
.feature-aware-picture:hover .picture-overlay-btn,
.feature-aware-picture:focus-within .picture-overlay-btn,
html.user-input-touch .picture-overlay-btn,
html.user-input-keyboard .picture-overlay-btn {
  transform: scale(1);
  pointer-events: auto;
}

/* ==== Failure badge ==== */

/* Bottom-right corner — where the preview button would sit (a failed
   image hides it).  A flat neutral plate that reads over any artwork. */
.img-failure-badge {
  position: absolute;
  right: 0;
  bottom: 0;
  z-index: var(--shlh-z-on-image);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: var(--shlh-size-picture-control-btn);
  height: var(--shlh-size-picture-control-btn);
  border-radius: var(--bs-border-radius);
  background: var(--bs-secondary-bg);
  color: var(--bs-secondary-color);
  pointer-events: none;
}

/* --- Image placeholder (reserved-space reservation + shimmer) ---
   Applies to imgs with a reserved layout space — either an explicit
   `aspectRatio` (ratio box, e.g. gallery posters) OR both `width`
   and `height` (fixed pixel box, e.g. HeroSection).  While the lazy
   image is still downloading the slot shows a themed shimmer; on
   load the shimmer background is removed and the base opacity
   transition fades the image in (the former reveal animation was
   removed — Firefox could freeze it at an intermediate
   opacity).  Browsers without CSS
   `aspect-ratio` skip the ratio box (progressive enhancement).
   NOTE: the shimmer is the element's own background — keep
   `opacity: 1` here, an element-level opacity would hide the
   placeholder too. */

.img-loading-placeholder:not([data-img-loaded]):not([data-img-failed]) {
  opacity: 1;
  background-color: var(--bs-secondary-bg);
  background-image: linear-gradient(
    120deg,
    transparent 40%,
    rgba(var(--bs-body-color-rgb), var(--shlh-opacity-shimmer)) 40.1%,
    rgba(var(--bs-body-color-rgb), var(--shlh-opacity-shimmer)) 59.9%,
    transparent 60%
  );
  background-size: 200% 100%;
  animation: picture-shimmer 1.5s linear infinite;
}

.img-loading-placeholder[data-img-loaded] {
  background: none;
}

@keyframes picture-shimmer {
  from {
    background-position: 100% 0;
  }

  to {
    background-position: -100% 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .img-loading-placeholder:not([data-img-loaded]):not([data-img-failed]) {
    animation: none;
  }
}
</style>

<style>
/* ==== Wrapper base defaults (unscoped, low specificity) ==== */

/* Always present — the positioning context for the corner controls and
   the failure badge. Deliberately unscoped at single-class specificity
   (0,1,0): consumer layout rules such as an absolutely positioned box
   (0,2,0) win regardless of stylesheet order. The scoped block would
   compile to .feature-aware-picture[data-v-…] (0,2,0), tying with
   `.hero-cover-box > .feature-aware-picture` and `.carousel-stage >
   .feature-aware-picture`; in the production build the scoped rule came
   last and overrode `position: absolute` with `relative`, collapsing the
   absolutely-positioned children to a 0×0 box. */
.feature-aware-picture {
  position: relative;
  display: inline-block;
  max-width: 100%;
}
</style>
