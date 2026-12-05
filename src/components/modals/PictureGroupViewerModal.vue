<!--
  PictureGroupViewerModal.vue — multi-image lightbox for the Gallery page
  (stack id `picture-group-viewer`; the single-image lightbox lives in
  PictureViewerModal.vue).  Uses the standard BModal chrome (consistent
  with QRCodeModal): the header title names the group, and its meta shows
  the active picture's title beside the `n / m` count; the footer has the
  usage popover, the description popover, zoom (the single-viewer hand-off),
  QR-share, related-link and Close.  The dialog fills the
  whole viewport (shared `.full-bleed-dialog` rules in base.css —
  both axes, zero margin) and the stage stretches the Swiper /
  fallback image.
  Navigation:
    - Swiper coverflow stage (supported browsers with `enableSwiper`
      on): click a side image to switch (slideToClickedSlide), keyboard
      arrows + touch swipe via Swiper.
    - Static fallback (old browsers or the preference off): centred
      current picture with the restored dir-aware slide Transition +
      looping arrow buttons in the footer's left cluster; keyboard
      arrows via a window listener.
  The footer starts with the usage popover (pointer / keyboard / touch) and
  the description popover (when the picture has an alt).  The picture itself
  carries no ALT trigger.
  Mobile (≤ 768 px): the slides grow to the stage width, which pushes the
  coverflow neighbours fully outside the stage — the picture is enlarged
  to the stage width or height.
  Preview-only: `.no-copy` on a restricted picture, and no download /
  open-original buttons.
  Open/close animation + backdrop come from base.css (Modal / .modal-backdrop).
-->
<script setup lang="ts">
import "swiper/css";
import "swiper/css/a11y";
import "swiper/css/effect-coverflow";
import "swiper/css/keyboard";
import { A11y, EffectCoverflow, Keyboard } from "swiper/modules";
import type { Swiper as SwiperClass } from "swiper/types";
import { Swiper, SwiperSlide } from "swiper/vue";
import { computed, nextTick, onBeforeUnmount, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useDragState } from "../../composables/core/useDragState";
import { useI18n } from "../../composables/core/useI18n";
import { useSwiperMode } from "../../composables/core/useSwiperMode";
import {
  useModalStack,
  useStackModal,
} from "../../composables/modals/useModalStack";
import { usePictureViewerModal } from "../../composables/modals/usePictureViewerModal";
import { isSamePagePictureLink } from "../../composables/modals/usePictureViewerUrl";
import { useQRCodeModal } from "../../composables/modals/useQRCodeModal";
import { usePictureRegistry } from "../../composables/pictures/usePictureRegistry";
import { preserveLangParam } from "../../core/utils";
import type {
  FeatureAwarePictureProps,
  TypeAwareImageProps,
  TypeAwareLinkProps,
} from "../../types/app";
import MaterialSymbol from "../icons/MaterialSymbol.vue";
import FeatureAwarePicture from "../images/FeatureAwarePicture.vue";
import TypeAwareLink from "../links/TypeAwareLink.vue";
import PictureAltPopover from "../popovers/PictureAltPopover.vue";
import ViewerUsagePopover from "../popovers/ViewerUsagePopover.vue";
import TooltipTrigger from "../render-functions/TooltipTrigger.vue";
import ModalHeader from "../ui/ModalHeader.vue";

// =========================================================================
// State
// =========================================================================

const { visible, props: stackProps } = useStackModal("picture-group-viewer");
const { pop, clear, stack, replace } = useModalStack();
const { openQRCodeModal } = useQRCodeModal();
const { openPictureViewerModal } = usePictureViewerModal();
const { isDragging, onPointerDown } = useDragState();

const { t } = useI18n();
const route = useRoute();
const router = useRouter();

/**
 * Whether the interactive Swiper stage runs — the browser capability
 * AND the live `enableSwiper` preference (static fallback otherwise).
 */
const { swiperEnabled: isSwiper } = useSwiperMode();

/** Swiper v14 module set used by the coverflow stage. */
const modules = [EffectCoverflow, Keyboard, A11y];

/** Coverflow config (final values — side slides = part of the click
 *  affordance; see R4, no custom perspective). */
const COVERFLOW_EFFECT = {
  rotate: 50,
  stretch: 0,
  depth: 100,
  modifier: 1,
  slideShadows: false,
};

/** Keyboard module config (arrow keys navigate). */
const KEYBOARD_CONFIG = { enabled: true };

/** A11y module config (ARIA region / labels). */
const A11Y_CONFIG = { enabled: true };

// -------------------------------------------------------------------------
// Current picture (initialized from currentId, then navigated internally)
// -------------------------------------------------------------------------

const { pictureProps: resolvePicture } = usePictureRegistry();

/** Group id from the stack — written to `?picGroupId=` by the URL sync. */
const groupId = computed(() => stackProps.value?.groupId ?? "");

const contents = computed<string[]>(() => stackProps.value?.contents ?? []);

const index = ref(0);

/** Slide direction of the fallback Transition ("next" = enter from right). */
const dir = ref<"next" | "prev">("next");

watch(
  stackProps,
  (p) => {
    if (p && p.contents?.length) {
      const idx = p.contents.indexOf(p.currentId);
      index.value = idx >= 0 ? idx : 0;
    }
  },
  { immediate: true },
);

/** Identity of the current picture list (re-creates the Swiper). */
const contentsKey = computed(() => contents.value.join(","));

const current = computed<string | null>(
  () => contents.value[index.value] ?? null,
);

// -------------------------------------------------------------------------
// Per-picture display props (identity comes from the registry)
// -------------------------------------------------------------------------

/**
 * Stage props for one picture — registry identity + stage display keys.
 *
 * The registry ratio is deliberately absent: it sizes the SLIDE's box (see
 * `slideRatio`), and the image fills that box, so passing it on would
 * duplicate a decision made one level up.
 */
function picturePropsOf(pictureId: string): FeatureAwarePictureProps {
  const { aspectRatio: _ignored, ...rest } = resolvePicture(pictureId);
  return {
    ...rest,
    // The preview button never renders inside a lightbox; the description
    // lives in the footer, so the picture itself carries no ALT trigger.
    previewable: false,
  } as FeatureAwarePictureProps;
}

/**
 * Width-to-height ratio reserved for one slide's box.
 *
 * Swiper measures the slides when it mounts, before their images have
 * decoded.  A slide whose width is `auto` measures zero at that moment and
 * corrupts the loop maths (the initial slide maps onto the last picture), so
 * the box reserves its width from the stage height and the registry ratio.
 * A picture without a declared ratio is treated as square.
 *
 * @param pictureId - Registry id of the picture on the slide.
 * @returns The ratio the slide's box reserves.
 */
function slideRatio(pictureId: string): number {
  return resolvePicture(pictureId).aspectRatio ?? 1;
}

/** Enlarged poster props of the CURRENT picture (fallback branch). */
const pictureProps = computed<FeatureAwarePictureProps | null>(() =>
  current.value ? picturePropsOf(current.value) : null,
);

// -------------------------------------------------------------------------
// Stage fit
// -------------------------------------------------------------------------

/** `.picture-viewer-stage` element (measured for the image cap). */
const stageRef = ref<HTMLElement | null>(null);

/** The group's name — the section heading the gallery gives it. */
const groupTitle = computed(() =>
  groupId.value ? t(`text-${groupId.value}`) : "",
);

/** Picture title shown beside the count (registry-resolved). */
const pictureTitle = computed(() =>
  current.value ? (resolvePicture(current.value).title ?? "") : "",
);

/**
 * Description props of the ACTIVE picture — the footer popover's content,
 * or `null` when the picture has no alt text (the button then hides).
 */
const altInfo = computed<{
  title: string;
  alt: string;
  message: string;
} | null>(() => {
  const id = current.value;
  if (!id) return null;
  const { title, alt, message } = resolvePicture(id);
  return alt ? { title: title ?? "", alt, message: message ?? "" } : null;
});

/**
 * QR share-card title — the picture's resolved title plus the
 * localized `text-picture` label in HALF-WIDTH parentheses
 * (`Kato (Picture)` / `Kato (图片)`), in EVERY case (a configured
 * `relatedLink.icon` included); the icon's own alt no longer feeds the
 * card.  Falls back to the site name only when the title is empty.
 */
const qrTitle = computed(() =>
  pictureTitle.value
    ? `${pictureTitle.value} (${t("text-picture")})`
    : t("text-steve-hsu-s-link-hub"),
);

/**
 * QR centre icon — resolution: the picture's `relatedLink.icon` → the
 * default site signature.  NEVER the poster itself (keeps the full
 * artwork out of the share card).  The share-card title travels as the
 * icon's alt (computed in `qrTitle`).
 */
const qrIcon = computed<TypeAwareImageProps>(() => {
  const pictureId = current.value;
  const configured = pictureId
    ? resolvePicture(pictureId).relatedLink?.icon
    : undefined;
  if (configured) {
    if (configured.type === "picture") {
      return {
        type: "picture",
        imgProps: { ...configured.imgProps, alt: qrTitle.value },
      };
    }
    return {
      type: "colored-img",
      imgProps: { ...configured.imgProps, alt: qrTitle.value },
    };
  }
  // Default icon: site signature.
  return {
    type: "colored-img",
    imgProps: {
      src: "/images/webp/icons/steve-hsu.webp",
      colorVar: "bs-primary",
      alt: qrTitle.value,
    },
  };
});

/** Related link back to another page section (typed, on the picture props). */
const relatedLink = computed<TypeAwareLinkProps | null>(() =>
  current.value ? (resolvePicture(current.value).relatedLink ?? null) : null,
);

// -------------------------------------------------------------------------
// QR share URL: canonical deep link of the current picture
// -------------------------------------------------------------------------

const shareUrl = computed(() => {
  const url = new URL(window.location.origin + window.location.pathname);
  if (groupId.value) url.searchParams.set("picGroupId", groupId.value);
  if (current.value) url.searchParams.set("picId", current.value);
  const lang = route.query.lang;
  if (typeof lang === "string" && lang) url.searchParams.set("lang", lang);
  return url.toString();
});

// =========================================================================
// Actions
// =========================================================================

/**
 * Sync the `?picGroupId=` / `?picId=` deep link AND the stack entry with the
 * current picture.  The entry is the group's state: the nested single
 * viewer's Close restores the group parameters from `currentId`, and a
 * re-mounted Swiper starts from `index`, which is derived from it — so a
 * navigation that only moved the URL would come back to the opening picture.
 */
function syncViewerParams(): void {
  const id = current.value;
  if (!id) return;
  // Guarded: `replace` mints a new entry object (that is what wakes `top`),
  // so a no-op write would churn the entry on every call.
  if (stackProps.value?.currentId !== id) {
    replace("picture-group-viewer", {
      groupId: groupId.value,
      contents: contents.value,
      currentId: id,
    });
  }
  router.replace({
    query: preserveLangParam({
      ...route.query,
      picGroupId: groupId.value || undefined,
      picId: id,
    }),
  });
}

/**
 * Fallback navigation: looping prev/next (no Swiper).  Direction is set
 * BEFORE the index change (same render batch), so the leaving picture
 * reads the new direction for its exit animation.
 */
function fallbackGoTo(delta: number): void {
  const len = contents.value.length;
  if (len === 0) return;
  const target = (index.value + delta + len) % len;
  dir.value = target > index.value ? "next" : "prev";
  index.value = target;
  syncViewerParams();
}

/**
 * Swiper transition start — Swiper owns navigation; only update state when
 * the real index actually changed (loop reorders the slide DOM; ignore the
 * initial false slideChange) and mirror it to `?picId=`.
 */
function onSlideChange(instance: SwiperClass): void {
  if (instance.realIndex === index.value) return;
  index.value = instance.realIndex;
  syncViewerParams();
}

function showQR(): void {
  openQRCodeModal({
    url: shareUrl.value,
    icon: qrIcon.value,
    hideOpenLink: true,
  });
}

/**
 * Zoom-in footer button — push the single-image viewer ON TOP of the
 * group for the current picture.  Close reveals the group again; the
 * URL owner mirrors the nested state (bare `?picId=` while the single
 * viewer is up, the group params restored on close).
 */
function openSingleViewer(): void {
  const id = current.value;
  if (!id) return;
  openPictureViewerModal(picturePropsOf(id));
}

/** Close the viewer: pop it and stay on the gallery page. */
function close(): void {
  pop();
}

/**
 * Related-link click — a same-page bare `?picId=` link is another lightbox,
 * not another page: `TypeAwareLink` pushes it and the URL owner stacks the
 * single viewer over this one, so Close still reveals the group.
 *
 * Every other INTERNAL link leaves the page: the stack is cleared and the
 * navigation is deferred to the next tick (the URL cleanup that the stack
 * change schedules runs in the same flush and would otherwise cancel a
 * synchronous push).
 *
 * External / email / anchor links keep the stack intact:
 * `TypeAwareLink`'s own handler (which runs first) pushes the
 * confirmation modal for external links — clearing here would remove the
 * modal it had just pushed — and handles the other types natively.
 */
function onRelatedLinkClick(): void {
  const link = relatedLink.value;
  if (!link || link.type !== "internal") return;
  if (isSamePagePictureLink(link.href)) return;
  clear();
  nextTick(() => router.push(link.href));
}

// ---- Keyboard (interactive: Swiper Keyboard module; fallback: window) ----

function onKeydown(e: KeyboardEvent): void {
  if (e.key === "ArrowLeft") {
    e.preventDefault();
    fallbackGoTo(-1);
  } else if (e.key === "ArrowRight") {
    e.preventDefault();
    fallbackGoTo(1);
  }
}

/** Write the measured stage height into the image-cap CSS variable. */
function syncStageHeightVar(): void {
  const stage = stageRef.value;
  if (!stage) return;
  const height = stage.clientHeight;
  if (height > 0) {
    stage.style.setProperty("--shlh-picture-stage-h", `${height}px`);
  }
}

function onShown(): void {
  // The interactive branch uses Swiper's Keyboard module; the fallback
  // branch keeps this window listener.
  if (!isSwiper.value) window.addEventListener("keydown", onKeydown);
  window.addEventListener("resize", syncStageHeightVar);
  void nextTick(syncStageHeightVar);
}

function onHidden(): void {
  window.removeEventListener("keydown", onKeydown);
  window.removeEventListener("resize", syncStageHeightVar);
}

onBeforeUnmount(() => {
  window.removeEventListener("keydown", onKeydown);
  window.removeEventListener("resize", syncStageHeightVar);
});
</script>

<template>
  <BModal
    v-model="visible"
    :title="groupTitle"
    header-class="h5 modal-title modal-header-meta"
    no-header-close
    dialog-class="full-bleed-dialog"
    @shown="onShown"
    @hidden="onHidden"
  >
    <template #header="{ id }">
      <ModalHeader :id="id" :title="groupTitle">
        <template #meta>
          <div class="picture-viewer-meta">
            <div>
              <TooltipTrigger v-if="pictureTitle" :title="pictureTitle">
                <span class="picture-viewer-name">{{ pictureTitle }}</span>
              </TooltipTrigger>
            </div>
            <span class="picture-viewer-fraction"
              >{{ index + 1 }} / {{ contents.length }}</span
            >
          </div>
        </template>
      </ModalHeader>
    </template>
    <!-- ==== Image stage (Swiper coverflow / static fallback) ==== -->
    <div
      ref="stageRef"
      class="picture-viewer-stage"
      :class="{
        'picture-viewer-stage-fallback': !isSwiper,
        'drag-cursor': isSwiper,
        'is-dragging': isDragging,
      }"
      @pointerdown="onPointerDown"
    >
      <Swiper
        v-if="isSwiper && contents.length > 0"
        :key="contentsKey"
        :modules="modules"
        :initial-slide="index"
        effect="coverflow"
        :coverflow-effect="COVERFLOW_EFFECT"
        :centered-slides="true"
        :slides-per-view="'auto'"
        :loop="true"
        :speed="600"
        slide-to-clicked-slide
        :keyboard="KEYBOARD_CONFIG"
        :a11y="A11Y_CONFIG"
        class="picture-viewer-swiper"
        @slide-change="onSlideChange"
      >
        <SwiperSlide
          v-for="pictureId in contents"
          :key="pictureId"
          class="picture-viewer-slide"
          :style="{ aspectRatio: String(slideRatio(pictureId)) }"
        >
          <FeatureAwarePicture
            v-bind="picturePropsOf(pictureId)"
            class="picture-viewer-img"
          />
        </SwiperSlide>
      </Swiper>
      <Transition
        v-else-if="pictureProps"
        mode="out-in"
        enter-active-class="picture-slide-enter-active"
        leave-active-class="picture-slide-leave-active"
        :enter-from-class="
          dir === 'prev'
            ? 'picture-slide-enter-from-prev'
            : 'picture-slide-enter-from-next'
        "
        :leave-to-class="
          dir === 'prev'
            ? 'picture-slide-leave-to-prev'
            : 'picture-slide-leave-to-next'
        "
      >
        <div :key="current ?? ''" class="picture-slide-wrap">
          <FeatureAwarePicture
            v-bind="pictureProps"
            class="picture-viewer-img"
          />
        </div>
      </Transition>
    </div>

    <template #footer>
      <div class="w-100 d-flex">
        <ViewerUsagePopover
          :pointer="
            isSwiper
              ? t('text-viewer-usage-pointer-switch')
              : t('text-viewer-usage-pointer-pager')
          "
          :keyboard="t('text-viewer-usage-keyboard-switch')"
          :touch="isSwiper ? t('text-viewer-usage-touch-switch') : undefined"
        />
        <PictureAltPopover v-if="altInfo" v-bind="altInfo" mode="click">
          <button
            type="button"
            class="btn btn-same-padding btn-outline-primary btn-no-border"
            :aria-label="$t('text-image-description')"
          >
            <MaterialSymbol name="info" />
          </button>
        </PictureAltPopover>
        <TooltipTrigger v-if="!isSwiper" :title="t('text-previous-page')">
          <button
            type="button"
            class="btn btn-same-padding btn-outline-primary btn-no-border"
            :aria-label="$t('text-previous-page')"
            @click="fallbackGoTo(-1)"
          >
            <MaterialSymbol name="arrow_back" />
          </button>
        </TooltipTrigger>
        <TooltipTrigger v-if="!isSwiper" :title="t('text-next-page')">
          <button
            type="button"
            class="btn btn-same-padding btn-outline-primary btn-no-border"
            :aria-label="$t('text-next-page')"
            @click="fallbackGoTo(1)"
          >
            <MaterialSymbol name="arrow_forward" />
          </button>
        </TooltipTrigger>
        <TooltipTrigger :title="t('text-image-preview')">
          <button
            type="button"
            class="btn btn-same-padding btn-outline-primary btn-no-border"
            :aria-label="$t('text-image-preview')"
            @click="openSingleViewer"
          >
            <MaterialSymbol name="zoom_in" />
          </button>
        </TooltipTrigger>
        <TooltipTrigger :title="t('text-share')">
          <button
            type="button"
            class="btn btn-same-padding btn-outline-primary btn-no-border"
            :aria-label="$t('text-share')"
            @click="showQR"
          >
            <MaterialSymbol name="share" />
          </button>
        </TooltipTrigger>
        <TooltipTrigger :title="t('text-open-related-page')">
          <TypeAwareLink
            v-if="relatedLink"
            v-bind="relatedLink"
            class="btn btn-same-padding btn-outline-primary btn-no-border"
            :aria-label="$t('text-open-related-page')"
            hide-indicator
            no-underline
            @click="onRelatedLinkClick()"
          >
            <MaterialSymbol name="open_in_new" />
          </TypeAwareLink>
        </TooltipTrigger>
        <div class="ms-auto">
          <button
            type="button"
            class="btn btn-outline-primary btn-no-border"
            @click="close()"
          >
            {{ $t("text-close") }}
          </button>
        </div>
      </div>
    </template>
  </BModal>
</template>

<style scoped>
/* --- Image stage (Swiper coverflow / static fallback) --- */
/* NOTE: no custom `perspective` on the SHARED stage — Swiper ships
   `.swiper-3d { perspective: 1200px }`; a custom short perspective
   (e.g. 16rem) distorts the coverflow hit area.  The fallback branch
   gets its OWN perspective below. */
/* Window-height dialog: the stage takes the remaining body
   height (`flex: 1`), and the Swiper / slide wrap below stretch into
   it — no viewport-height formulas needed. */
.picture-viewer-stage {
  position: relative;
  flex: 1 1 auto;
  min-height: 0;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
}

/* Fallback-only perspective: the restored slide Transition uses
   rotateY — without a container perspective it looks flat (no
   near/far depth).  Applies only when the Swiper stage is absent. */
.picture-viewer-stage-fallback {
  perspective: 16rem;
}

/* Stretches into the full-height stage (align-self override — the
   stage centres its items); Swiper's internal height chains follow. */
.picture-viewer-swiper {
  width: 100%;
  align-self: stretch;
}

/* Official coverflow sampling: auto-width slides capped below the
   stage width so the side slides stay partially visible (and clickable
   via slideToClickedSlide). */
.picture-viewer-slide {
  display: flex;
  align-items: center;
  justify-content: center;
  width: auto;
  max-width: 72%;
}

/* Mobile (`mobile` breakpoint): the slides take the full stage width, so
   with `centeredSlides` + `slidesPerView: "auto"` both neighbours sit
   exactly one slide width away — fully outside the `overflow: hidden`
   stage.  The picture is thereby enlarged to the stage width or height
   and the side-slide click affordance disappears (drag and the arrow
   keys remain).  CSS-only: the Swiper config, its `:key` remount and the
   coverflow effect stay untouched. */
@media (max-width: 768px) {
  .picture-viewer-slide {
    max-width: 100%;
  }
}

/* Side slides are dimmed; hovering one raises it (click-to-switch
   affordance — the slide-level pointer overrides the stage's shared
   cursor pair).
   NOTE: property LIST only (never a shorthand) — a shorthand would
   override swiper.css `.swiper-slide { transition-property: transform }`
   and kill the coverflow transform transition.  Duration stays
   inline-driven by Swiper (600ms during transitions). */
.picture-viewer-stage :deep(.picture-viewer-swiper .swiper-slide) {
  transition-property: transform, opacity;
}

.picture-viewer-stage
  :deep(.picture-viewer-swiper .swiper-slide:not(.swiper-slide-active)) {
  opacity: 0.5;
  cursor: pointer;
}

.picture-viewer-stage
  :deep(.picture-viewer-swiper .swiper-slide:not(.swiper-slide-active):hover) {
  opacity: 0.75;
}

/* NOTE: prefix with `.picture-viewer-stage` (scoped) — the `Swiper`
   component root does NOT carry the scope id, so
   `.picture-viewer-swiper :deep(...)` never matches. */
/* `.picture-viewer-img` lands on the <img> itself: the `class` prop is a
   declared prop, so the component applies it to the img and never to the
   overlay wrapper (which is matched by its own class name below). */
.picture-viewer-stage :deep(.picture-viewer-img) {
  max-width: 100%;
  object-fit: contain;
}

/* Swiper branch: the image, its optional overlay wrapper and the
   <picture> element all follow the slide box (height 100%; the img's
   percentage max-height then resolves against the picture) —
   `object-fit: contain` + the caps keep every aspect ratio fully
   visible inside the (72%-wide) slide — no clipping needs JS. */
.picture-viewer-stage :deep(.picture-viewer-swiper .feature-aware-picture),
.picture-viewer-stage :deep(.picture-viewer-swiper picture),
.picture-viewer-stage :deep(.picture-viewer-swiper picture img) {
  height: 100%;
  max-height: 100%;
}

/* Fallback branch: the slide wrap has no definite height — the img caps
   against the MEASURED stage height (the fallback formula keeps the
   first frame / no-JS path safe; `dvh` gets its own declaration so an
   unsupported unit cannot drop the whole rule). */
.picture-viewer-stage :deep(.picture-slide-wrap img) {
  max-height: calc(100vh - 10rem);
  max-height: var(--shlh-picture-stage-h, calc(100dvh - 10rem));
}

/* --- Picture-switch slide transition (symmetric mirror flow) --- */

/* Wrapper: keeps the transformed element block-level (transforms do not
   apply to inline elements like <picture>) and caps its width. */
.picture-slide-wrap {
  display: flex;
  justify-content: center;
  max-width: 100%;
}

.picture-slide-enter-active,
.picture-slide-leave-active {
  transition:
    opacity 0.3s ease-in-out,
    transform 0.3s ease-in-out;
}

/* next: old exits left, new enters from the mirrored (right) side */
.picture-slide-enter-from-next,
.picture-slide-leave-to-prev {
  opacity: 0;
  transform: translateX(25%) rotateY(15deg) scale(0.75);
}

.picture-slide-leave-to-next,
.picture-slide-enter-from-prev {
  opacity: 0;
  transform: translateX(-25%) rotateY(-15deg) scale(0.75);
}

/* --- Header meta: the picture's name beside the count ---
   The slot is a content-width item on wide (the header row's right edge)
   and a full row below 768 px, so one space-between puts the count at the
   right edge when the row is full and keeps the pair together otherwise. */
.picture-viewer-meta {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  min-width: 0;
  color: var(--bs-secondary-color);
}

/* One line only: the count keeps its width, the name gives way.  The
   separation is the name's margin, not a `gap`: the tooltip's hidden
   container renders as a third flex item beside it. */
.picture-viewer-name {
  flex: 1 1 auto;
  min-width: 0;
  margin-inline-end: 1rem;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}

/* --- Fraction indicator (current / total) --- */
.picture-viewer-fraction {
  flex: none;
  font-feature-settings: "tnum" 1;
}
</style>
