<!--
  QRCodeModal.vue — QR code generation + branded share card.
  Props + visibility come from the shared modal stack (useStackModal).
  Close pops one level; Open Link pushes external-link on top (external
  confirm flow for the QR URL).  backdrop / Esc clears the whole stack.
-->
<script setup lang="ts">
import QRCode from "qrcode";
import { computed, nextTick, ref, watch } from "vue";
import { useI18n } from "../../composables/core/useI18n";
import { useTheme } from "../../composables/core/useTheme";
import { useToast } from "../../composables/core/useToast";
import { useExternalLinkConfirmModal } from "../../composables/modals/useExternalLinkConfirmModal";
import {
  useModalStack,
  useStackModal,
} from "../../composables/modals/useModalStack";
import { BASE_URL } from "../../configs/site-meta";
import { cssVar } from "../../platform/css-var";
import type { TypeAwareImageProps } from "../../types/app";
import { ToastType } from "../../types/app";
import MaterialSymbol from "../icons/MaterialSymbol.vue";
import TypeAwareImage from "../images/TypeAwareImage.vue";
import TooltipTrigger from "../render-functions/TooltipTrigger.vue";
import InlineSvg from "../ui/InlineSvg.vue";
import LoadingPlaceholder from "../ui/LoadingPlaceholder.vue";
import ModalHeader from "../ui/ModalHeader.vue";

// =========================================================================
// State
// =========================================================================

const { visible, props: stackProps } = useStackModal("qr-code");
const { pop } = useModalStack();
const { openExternalLinkConfirmModal } = useExternalLinkConfirmModal();

const { t } = useI18n();
const { appliedTheme } = useTheme();
const { showToast } = useToast();

const qrImageUrl = ref("");
/** True when no error-correction level fits the current URL. */
const qrError = ref(false);
const buttonsDisabled = ref(false);

// ---- Derived (narrowed from the stack entry) ----

const url = computed(() => stackProps.value?.url ?? "");
const icon = computed<TypeAwareImageProps | null>(
  () => stackProps.value?.icon ?? null,
);
const hideOpenLink = computed(() => stackProps.value?.hideOpenLink ?? false);

/** Alt text for the centre overlay icon. */
const centerIconAlt = computed(
  () => icon.value?.imgProps.alt ?? t("text-link"),
);

/** Icon with the resolved alt injected (ColoredImg requires alt). */
const displayIcon = computed<TypeAwareImageProps | null>(() => {
  const i = icon.value;
  if (!i) return null;
  if (i.type === "picture") {
    return {
      type: "picture",
      imgProps: { ...i.imgProps, alt: centerIconAlt.value },
    };
  }
  return {
    type: "colored-img",
    imgProps: { ...i.imgProps, alt: centerIconAlt.value },
  };
});

// -------------------------------------------------------------------------
// Computed
// -------------------------------------------------------------------------

const isInternal = computed(() => {
  try {
    const u = new URL(url.value, window.location.origin);
    return u.origin === window.location.origin;
  } catch {
    return false;
  }
});

const shareApiSupported = computed(() => {
  const testFile = new File(
    [new Blob([""], { type: "image/png" })],
    "test.png",
    { type: "image/png" },
  );
  return !!navigator.canShare?.({ files: [testFile] });
});

const cardTitle = computed(() => centerIconAlt.value);

/**
 * True when the QR points at the site root rather than a page or an
 * external link. The card then drops the repeated site name and URL; the
 * comparison ignores a trailing slash so both spellings match.
 */
const isSiteUrl = computed(() => url.value.replace(/\/$/, "") === BASE_URL);

// =========================================================================
// Actions
// =========================================================================

// -------------------------------------------------------------------------
// QR code generation
// -------------------------------------------------------------------------

/**
 * Read the current QR colors fresh from the CSS variables — `cssVar()`
 * is a snapshot API, so the values must never be cached across a theme
 * change.
 * @returns The module color (`bs-body-color`) and background color
 *   (`bs-body-bg`) for the active theme.
 */
function readQrColors(): { dark: string; light: string } {
  return {
    dark: cssVar("bs-body-color", "#000000"),
    light: cssVar("bs-body-bg", "#ffffff"),
  };
}

/**
 * Error-correction ladder, strongest first. The first level that fits is
 * kept: one level weaker still scans, while a URL that overflows every level
 * yields no code at all.
 */
const QR_EC_LEVELS = ["H", "Q", "M", "L"] as const;

/**
 * Render the QR for the current URL into a 750 px data URL.
 *
 * The card paints it with `#qr-code-image` rather than a `<canvas>`:
 * html-to-image clones a canvas into an `<img>` inside its SVG, and WebKit
 * leaves that nested image unpainted on the first capture (the exported QR
 * came out blank). A DOM `<img>` avoids the canvas clone, and the export
 * composites it onto the capture for engines that start the nested-image
 * decode late (see `paintQrOntoCapture()`). 750 px is 1:1 with the
 * `pixelRatio: 3` export of the 250 px box.
 *
 * The level walks `QR_EC_LEVELS`: `toDataURL` rejects when the URL does not
 * fit the requested level, and the first level that fits is kept. When none
 * does, the previous image is cleared and `qrError` takes its place in the
 * card.
 *
 * @returns A promise that resolves once `qrImageUrl` and `qrError` settle.
 */
async function generateQR(): Promise<void> {
  if (!url.value) return;

  const { dark, light } = readQrColors();
  for (const level of QR_EC_LEVELS) {
    try {
      qrImageUrl.value = await QRCode.toDataURL(url.value, {
        width: 750,
        margin: 0,
        color: { dark, light },
        errorCorrectionLevel: level,
      });
      qrError.value = false;
      return;
    } catch {
      // This level cannot hold the URL; the next one may.
    }
  }

  qrImageUrl.value = "";
  qrError.value = true;
  console.error("QR code generation failed for URL:", url.value);
}

// Regenerate on open, on URL changes while open, and after the theme
// actually flips.  `appliedTheme` (not `effectiveTheme`): the 500 ms
// overlay transition means the CSS variables still hold the OUTGOING
// theme's colors when effectiveTheme changes.  Guard against an empty
// url: the modal-stack props are retired to null after leaving the
// top, and QRCode.toDataURL throws on "".
watch([visible, url, appliedTheme], async () => {
  if (!visible.value || !url.value) return;
  await nextTick();
  await generateQR();
});

// -------------------------------------------------------------------------
// Share card -> PNG export
// -------------------------------------------------------------------------

/**
 * Paint the QR back onto a capture that left it blank.
 *
 * WebKit rasterises the SVG's nested images asynchronously: the first
 * capture after a QR is generated comes out with that area empty, while
 * Chromium and Firefox wait for the decode. Drawing the source image over
 * its own rect fills the gap, and is pixel-identical where the capture
 * already painted it.
 * @param dataUrl The PNG the capture produced, as a data URL.
 * @param card The share card element that was captured.
 * @returns The repaired PNG as a blob.
 */
async function paintQrOntoCapture(
  dataUrl: string,
  card: HTMLElement,
): Promise<Blob> {
  const qr = document.getElementById(
    "qr-code-image",
  ) as HTMLImageElement | null;
  const rawBlob = async (): Promise<Blob> => (await fetch(dataUrl)).blob();
  if (!qr) return rawBlob();

  // The capture can run before the live image is decoded, and drawing an
  // unfinished image silently paints nothing.
  try {
    await qr.decode();
  } catch {
    return rawBlob();
  }

  const captured = new Image();
  captured.src = dataUrl;
  await captured.decode();

  const canvas = document.createElement("canvas");
  canvas.width = captured.width;
  canvas.height = captured.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return rawBlob();
  ctx.drawImage(captured, 0, 0);

  const cardRect = card.getBoundingClientRect();
  const scale = captured.width / cardRect.width;
  const toCaptureRect = (
    el: Element,
  ): { x: number; y: number; w: number; h: number } => {
    const r = el.getBoundingClientRect();
    return {
      x: Math.round((r.left - cardRect.left) * scale),
      y: Math.round((r.top - cardRect.top) * scale),
      w: Math.round(r.width * scale),
      h: Math.round(r.height * scale),
    };
  };

  const qrRect = toCaptureRect(qr);
  const iconBg = document.getElementById("qr-code-icon-bg");

  // The centre icon sits over the QR and the capture already painted it,
  // so the redraw leaves its rect alone.
  ctx.save();
  ctx.beginPath();
  ctx.rect(qrRect.x, qrRect.y, qrRect.w, qrRect.h);
  if (iconBg) {
    const iconRect = toCaptureRect(iconBg);
    ctx.rect(iconRect.x, iconRect.y, iconRect.w, iconRect.h);
  }
  ctx.clip("evenodd");
  ctx.drawImage(qr, qrRect.x, qrRect.y, qrRect.w, qrRect.h);
  ctx.restore();

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("QR export produced an empty image"));
    }, "image/png");
  });
}

/**
 * Render the QR share card to a PNG blob.
 *
 * `html-to-image` captures the card through an SVG foreignObject, and
 * `paintQrOntoCapture()` repairs a capture that left the QR unpainted.
 * @returns The exported PNG.
 */
async function renderShareCardBlob(): Promise<Blob> {
  const shareCard = document.getElementById("qr-share-card");
  if (!shareCard) throw new Error("Share card element not found");

  const bg = readQrColors().light;
  const hti = window.htmlToImage as Record<string, unknown>;
  const toPng = hti.toPng as (
    el: HTMLElement,
    opts?: Record<string, unknown>,
  ) => Promise<string>;

  const dataUrl = await toPng(shareCard, {
    backgroundColor: bg,
    pixelRatio: 3,
  });
  const blob = await paintQrOntoCapture(dataUrl, shareCard);
  if (blob.size > 0) return blob;

  throw new Error("QR export failed: html-to-image produced an empty image");
}

async function runWithBlob(
  onSuccess: (blob: Blob) => void | Promise<void>,
  errorLabel?: string,
): Promise<void> {
  buttonsDisabled.value = true;
  try {
    const blob = await renderShareCardBlob();
    buttonsDisabled.value = false;
    await onSuccess(blob);
  } catch (error) {
    buttonsDisabled.value = false;
    const label = errorLabel || "Failed to generate QR code image";
    console.error(label, error);
    showToast(ToastType.Error, `${label}: ${(error as Error).message}`);
  }
}

async function downloadPNG(): Promise<void> {
  await runWithBlob((blob) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "qr-code.png";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, "Failed to download QR code image");
}

async function shareImage(): Promise<void> {
  await runWithBlob((blob) => {
    const file = new File([blob], "qr-code.png", { type: "image/png" });
    navigator.share({ files: [file] }).catch((err) => {
      if ((err as DOMException).name !== "AbortError") {
        console.error("Sharing failed", err);
      }
    });
  }, "Failed to generate QR code image for sharing");
}

async function copyImage(): Promise<void> {
  await runWithBlob(async (blob) => {
    try {
      await navigator.clipboard.write([
        new ClipboardItem({ "image/png": blob }),
      ]);
      showToast(ToastType.Success, t("text-copied-image"));
    } catch {
      // ClipboardItem("image/png") not supported — fall back to copying the URL
      await navigator.clipboard.writeText(url.value);
      showToast(ToastType.Success, `${t("text-copied-text")}: ${url.value}`);
    }
  }, "Failed to copy QR code image");
}

/**
 * Open the confirmation for this QR's URL.
 *
 * The confirmation opens directly on top of this QR.  `hideQR` is set
 * because the QR is right below it: the confirmation's Close pops back
 * here, so a Show QR button on it would stack a second QR.
 */
function openLink(): void {
  openExternalLinkConfirmModal({
    url: url.value,
    icon: icon.value,
    hideQR: true,
  });
}
</script>

<template>
  <BModal
    v-model="visible"
    :title="$t('text-qr-code')"
    header-class="h5 modal-title"
    no-header-close
    centered
  >
    <template #header="{ id }">
      <ModalHeader :id="id" :title="$t('text-qr-code')" />
    </template>
    <div class="d-flex justify-content-center">
      <!-- ==== QR share card (exact DOM structure for html-to-image) ==== -->
      <div id="qr-share-card">
        <div id="qr-share-card-header">
          <div id="qr-share-card-header-text">
            <span id="qr-share-card-title">{{ cardTitle }}</span>
            <span id="qr-share-card-brand">
              {{
                isSiteUrl
                  ? $t("text-scan-to-visit-this-site")
                  : $t("text-from-steve-hsu-s-link-hub")
              }}
            </span>
          </div>
        </div>

        <div id="qr-code-container" class="no-copy">
          <img
            v-if="qrImageUrl"
            id="qr-code-image"
            :src="qrImageUrl"
            width="250"
            height="250"
            alt=""
            aria-hidden="true"
          />
          <!-- Center overlay icon -->
          <LoadingPlaceholder
            v-else-if="qrError"
            class="qr-code-state w-100 text-center"
            state="error"
            :label="$t('text-qr-code-generation-failed')"
          />
          <span
            v-if="qrImageUrl"
            id="qr-code-icon-bg"
            class="rounded-2 d-flex align-items-center justify-content-center"
          >
            <TypeAwareImage
              v-if="displayIcon"
              id="qr-code-icon"
              :image="displayIcon"
              :width="32"
              :height="32"
            />
          </span>
        </div>

        <span class="font-monospace qr-code-link mt-2 mb-0 d-block">{{
          url
        }}</span>

        <div id="qr-share-card-footer">
          <div id="qr-share-card-footer-text">
            <span>{{ $t("text-learn-more-about-me") }}</span>
            <span
              id="qr-share-card-source"
              :class="{ 'font-monospace': !isSiteUrl }"
              >{{
                isSiteUrl ? $t("text-artist-developer-creator") : BASE_URL
              }}</span
            >
          </div>
          <div id="qr-share-card-logo-container">
            <InlineSvg
              src="/images/svg/icons/steve-hsu.svg"
              :width="25"
              :height="25"
              color-var="bs-primary"
              class="no-copy"
            />
          </div>
        </div>
      </div>
    </div>

    <template #footer>
      <div class="w-100 d-flex">
        <TooltipTrigger :title="t('text-open')">
          <button
            v-if="!isInternal && !hideOpenLink"
            type="button"
            class="btn btn-same-padding btn-outline-primary btn-no-border"
            :aria-label="$t('text-open')"
            @click="openLink"
          >
            <MaterialSymbol name="open_in_new" />
          </button>
        </TooltipTrigger>
        <TooltipTrigger :title="t('text-share')">
          <button
            v-if="shareApiSupported"
            type="button"
            class="btn btn-same-padding btn-outline-primary btn-no-border"
            :aria-label="$t('text-share')"
            @click="shareImage()"
            :disabled="buttonsDisabled || !qrImageUrl"
          >
            <MaterialSymbol name="share" />
          </button>
        </TooltipTrigger>
        <TooltipTrigger :title="t('text-download')">
          <button
            type="button"
            class="btn btn-same-padding btn-outline-primary btn-no-border"
            :aria-label="$t('text-download')"
            @click="downloadPNG()"
            :disabled="buttonsDisabled || !qrImageUrl"
          >
            <MaterialSymbol name="download" />
          </button>
        </TooltipTrigger>
        <TooltipTrigger :title="t('text-copy')">
          <button
            type="button"
            class="btn btn-same-padding btn-outline-primary btn-no-border me-auto"
            :aria-label="$t('text-copy')"
            @click="copyImage()"
            :disabled="buttonsDisabled || !qrImageUrl"
          >
            <MaterialSymbol name="content_copy" />
          </button>
        </TooltipTrigger>
        <div class="ms-auto">
          <button
            type="button"
            class="btn btn-outline-primary btn-no-border"
            @click="pop()"
          >
            {{ $t("text-close") }}
          </button>
        </div>
      </div>
    </template>
  </BModal>
</template>

<style scoped>
/* --- QR share card (captured by html-to-image for PNG export) --- */
.qr-code-link {
  font-size: var(--shlh-font-size-sm);
  word-break: break-all;
}

#qr-share-card {
  --shlh-qr-code-container-size: 250px;
  --shlh-qr-code-icon-size: 36px;

  background-color: var(--bs-body-bg);
  border: var(--shlh-border);
  border-radius: var(--bs-border-radius-lg);
  padding: var(--shlh-space-2xl);
  display: flex;
  flex-direction: column;
  width: 100%;
  max-width: var(--shlh-qr-code-container-size);
  box-sizing: content-box;
}

#qr-share-card-header {
  display: flex;
  align-items: center;
  gap: var(--shlh-space-md);
  margin-bottom: var(--shlh-space-md);
  flex-direction: row;
  justify-content: space-between;
}

#qr-share-card-header-text {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

#qr-share-card-title {
  font-weight: calc(var(--bs-body-font-weight) + 100);
  color: var(--bs-body-color);
  line-height: 1.2;
}

#qr-share-card-brand {
  font-size: var(--shlh-font-size-sm);
  color: var(--bs-secondary-color);
  white-space: nowrap;
}

#qr-share-card-footer {
  display: flex;
  flex-direction: row;
  justify-content: space-between;
  color: rgba(var(--bs-body-color-rgb), 0.8);
  font-size: var(--shlh-font-size-xs);
  /* A step stronger than the framework's line: this rule separates the
     footer caption from the card's content, not two regions. */
  border-top: var(--shlh-border);
  border-top-color: var(--bs-gray-500);
  margin-top: var(--shlh-space-lg);
  padding-top: var(--shlh-space-md);
}

#qr-share-card-footer-text {
  display: flex;
  flex-direction: column;
  min-width: 0;
  font-size: var(--shlh-font-size-xs);
  line-height: 1.5;
}

#qr-share-card-logo-container {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
}

#qr-share-card-logo {
  display: block;
  color: var(--bs-primary);
}

/* --- QR code container + centre icon --- */

#qr-code-container {
  width: var(--shlh-qr-code-container-size);
  height: var(--shlh-qr-code-container-size);
  display: grid;
  place-items: center;
  margin: 0 auto;
}

/* The QR image, the centre icon and the failure placeholder share the single
   cell, so the card keeps the same 250 px box in every state. */
#qr-code-image,
#qr-code-icon-bg,
.qr-code-state {
  grid-area: 1 / 1;
}

#qr-code-image {
  width: var(--shlh-qr-code-container-size);
  height: var(--shlh-qr-code-container-size);
  display: block;
}

#qr-code-icon-bg {
  width: var(--shlh-qr-code-icon-size);
  height: var(--shlh-qr-code-icon-size);
  background-color: var(--bs-body-bg);
  border-radius: var(--bs-border-radius-sm);
  border: 2px solid var(--bs-body-color);
}

#qr-code-icon {
  display: block;
}

/* The id lands on FeatureAwarePicture's wrapper; keep the
   img itself block so the inline baseline gap never appears. */
#qr-code-icon :deep(img) {
  display: block;
}

/* --- BModal body centering --- */
:deep(.modal-body) {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
}
</style>
