<!--
  Carousel.vue — Hero illustration carousel (IndexPage).

  Swiper v14 replacement for the old BCarousel + BCarouselSlide:
    - Effect creative transition with `loop: true`: the loop keeps the
      slide geometry continuous, so the effect plays the right
      forward/backward animation on wrap-around
    - Autoplay state derived from the Swiper instance (no drift)
    - Pool-driven slides from `src/configs/picture-groups.json` via the
      `picGroupId` prop (picture ids are resolved through the registry)
    - A 1:1 stage, and one PERMANENT controls row below it: play/pause
      at the left, per-slide countdown bars at the right, both
      `btn-outline-secondary` on the body surface — no image-color
      adaptation and no hover growth
    - The slides' ALT and preview overlays come from
      FeatureAwarePicture; the preview opens the GROUP lightbox

  Unsupported browsers (Swiper v14 baseline) and a disabled
  `enableSwiper` preference — both resolved by `useSwiperMode()` — get
  a static first-slide fallback (no-JS environments included): a single
  FeatureAwarePicture in the same stage, carrying the picture's own
  overlay controls (ALT + preview) and its `relatedLink`, with no row.
-->

<script setup lang="ts">
import "swiper/css";
import "swiper/css/a11y";
import "swiper/css/autoplay";
import "swiper/css/effect-creative";
import "swiper/css/keyboard";
import { A11y, Autoplay, EffectCreative, Keyboard } from "swiper/modules";
import type { Swiper as SwiperClass } from "swiper/types";
import { Swiper, SwiperSlide } from "swiper/vue";
import { computed, onBeforeUnmount, ref, shallowRef, watch } from "vue";
import { useDragState } from "../../composables/core/useDragState";
import { useI18n } from "../../composables/core/useI18n";
import { useSwiperMode } from "../../composables/core/useSwiperMode";
import { usePictureList } from "../../composables/pictures/usePictureList";
import { usePictureRegistry } from "../../composables/pictures/usePictureRegistry";
import type { FeatureAwarePictureProps } from "../../types/app";
import MaterialSymbol from "../icons/MaterialSymbol.vue";
import FeatureAwarePicture from "../images/FeatureAwarePicture.vue";
import TooltipTrigger from "../render-functions/TooltipTrigger.vue";

// =========================================================================
// Props
// =========================================================================

const props = defineProps<{
  /** Group pool id consumed by this carousel (e.g. "carousel-illustration"). */
  picGroupId: string;
}>();

// =========================================================================
// State
// =========================================================================

/** Swiper v14 module set used by this carousel. */
const modules = [Autoplay, EffectCreative, Keyboard, A11y];

/**
 * Whether the interactive carousel runs — the browser capability AND
 * the live `enableSwiper` preference (static fallback otherwise).
 */
const { swiperEnabled } = useSwiperMode();

/** Autoplay delay (ms) — preserved from the old BCarousel. */
const AUTOPLAY_DELAY = 6000;

/** Reduced-motion preference: autoplay is not started by default. */
const prefersReducedMotion =
  typeof window !== "undefined" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Swiper instance (from the `@swiper` event) — shallowRef avoids unwrap. */
const swiper = shallowRef<SwiperClass | null>(null);

/** Whether autoplay is currently running (synced from Swiper events). */
const isPlaying = ref(false);

/** Real index of the active slide (0-based). */
const activeIndex = ref(0);

/** Autoplay countdown fill for the active bar (0–1, elapsed fraction). */
const progressElapsed = ref(0);

/** Whether OUR hover currently paused autoplay (vs. the user's pause). */
const hoverPaused = ref(false);

/**
 * Whether autoplay is intentionally off — the user's pause or the
 * reduced-motion default. The settle gate must not restart over it
 * (hover pause is tracked separately above).
 */
const userPaused = ref(prefersReducedMotion);

/**
 * Whether the first slide's image has settled (load or error) — the
 * autoplay gate; a failed image must not stall the carousel.
 */
const firstSlideSettled = ref(false);

/** True while a slide transition is running (bar activate is deferred). */
const isTransitioning = ref(false);

/** Old active index (the bar that drains during the transition). */
const prevActiveIndex = ref(-1);

/** Fill fraction captured at transition start (drain animation start). */
const shrinkingFrom = ref(0);

/** Backstop timer for the bar settle when Swiper loses `transitionEnd`. */
let settleTimer: number | undefined;

const { t } = useI18n();
const { isDragging, onPointerDown } = useDragState();

// -------------------------------------------------------------------------
// Pool-driven slides (resolved through the registry)
// -------------------------------------------------------------------------

const { findGroup } = usePictureList();
const { pictureProps } = usePictureRegistry();

/** Picture ids of this carousel's group (empty while the pool loads). */
const slides = computed(() => findGroup(props.picGroupId)?.contents ?? []);

/**
 * Display props of ONE slide — the registry's identity plus the carousel's
 * own display policy (the first slide loads eagerly with a high fetch
 * priority, every other slide lazily).
 */
function slideProps(id: string, index: number): FeatureAwarePictureProps {
  return pictureProps(id, {
    fetchpriority: index === 0 ? "high" : undefined,
    loading: index === 0 ? undefined : "lazy",
  });
}

// -------------------------------------------------------------------------
// Swiper params (static — created once per component instance)
// -------------------------------------------------------------------------

/** Autoplay config — the play/pause button is the single switch.
 *  Hover pause is managed by the component (see pointer handlers) —
 *  Swiper's `pauseOnMouseEnter` binds to `swiper.el` only and would
 *  resume while hovering the sibling controls group.  The initial
 *  start is additionally gated on the first slide settling (
 *  see onSwiper / onSlideSettled). */
const AUTOPLAY_CONFIG = {
  delay: AUTOPLAY_DELAY,
  disableOnInteraction: false,
};

/** Creative-effect config. */
const CREATIVE_EFFECT = {
  prev: {
    translate: [0, 0, -400],
  },
  next: {
    translate: ["100%", 0, 0],
  },
  limitProgress: 1,
};

/** Keyboard module config (arrow keys navigate). */
const KEYBOARD_CONFIG = { enabled: true };

/** A11y module config (ARIA region / labels). */
const A11Y_CONFIG = { enabled: true };

/** Fill width of the active bar: full when paused/stopped. */
const displayedElapsed = computed(() =>
  isPlaying.value ? progressElapsed.value : 1,
);

// =========================================================================
// Actions
// =========================================================================

/**
 * Countdown-fill style for one bar — only the ACTIVE bar carries the fill.
 * The DRAINING bar (previous active) is styled by the CSS animation
 * instead (no inline transform).
 *
 * @param index - Bar/slide index.
 * @returns `scaleX` style, or `undefined` for inactive/draining bars.
 */
function barFillStyle(index: number): { transform: string } | undefined {
  if (isTransitioning.value && index === prevActiveIndex.value) {
    return undefined;
  }
  if (index !== activeIndex.value) return undefined;
  return { transform: `scaleX(${displayedElapsed.value})` };
}

/**
 * Drain-animation start value for a bar via a CSS custom property.
 *
 * @param index - Bar/slide index.
 * @returns `--shlh-carousel-drain-from` style, or `undefined`.
 */
function drainStyle(index: number): Record<string, string> | undefined {
  if (!isTransitioning.value || index !== prevActiveIndex.value) {
    return undefined;
  }
  return { "--shlh-carousel-drain-from": String(shrinkingFrom.value) };
}

/**
 * Start the autoplay outright — the counterpart of `stopAutoplay()`.
 *
 * A stale `paused` flag is resumed first (Swiper's transition handlers set
 * it when a paused timer is asked to pause); `start()` then arms a stopped
 * timer, while a running one keeps its current tick.
 *
 * @param instance - The Swiper instance whose autoplay to start.
 */
function startAutoplay(instance: SwiperClass): void {
  if (instance.autoplay.paused) instance.autoplay.resume();
  if (!instance.autoplay.running) instance.autoplay.start();
}

/**
 * Stop the autoplay outright — the model for both pause intents.
 *
 * Swiper's autoplay resumes a paused timer after a manual slide change
 * (`beforeTransitionStart` pauses and `transitionEnd` resumes when
 * `disableOnInteraction` is false), so a pause must be a stop. `stop()`
 * leaves the transient `paused` flag as it was; clearing it keeps the next
 * `start()` from inheriting it.
 *
 * @param instance - The Swiper instance whose autoplay to stop.
 */
function stopAutoplay(instance: SwiperClass): void {
  if (instance.autoplay.paused) instance.autoplay.resume();
  instance.autoplay.stop();
}

/** Jump to a slide via its real index (loop-safe). */
function goToSlide(index: number): void {
  swiper.value?.slideToLoop(index);
}

/** Toggle autoplay by the user's intent (`userPaused`); Swiper follows. */
function togglePlay(): void {
  const instance = swiper.value;
  if (!instance) return;
  // A manual toggle supersedes any hover-paused state: "Play" starts even
  // under the cursor, and "Pause" survives the pointer leaving.
  hoverPaused.value = false;
  if (userPaused.value) {
    userPaused.value = false;
    startAutoplay(instance);
  } else {
    userPaused.value = true;
    stopAutoplay(instance);
  }
}

/**
 * Pointer entered the whole carousel (swiper + controls): pause while
 * hovering — but never once the user's pause owns the state, and never
 * start under the pointer before the first slide settles (onSlideSettled
 * reads `hoverPaused`).
 */
function onPointerEnter(event: PointerEvent): void {
  if (event.pointerType !== "mouse") return;
  if (userPaused.value || hoverPaused.value) return;
  hoverPaused.value = true;

  const instance = swiper.value;
  if (instance) stopAutoplay(instance);
}

/** Pointer left the whole carousel: start again unless the user paused. */
function onPointerLeave(event: PointerEvent): void {
  if (event.pointerType !== "mouse") return;
  if (!hoverPaused.value) return;
  hoverPaused.value = false;
  if (userPaused.value) return;

  const instance = swiper.value;
  if (!instance || !firstSlideSettled.value) return;
  startAutoplay(instance);
}

/**
 * First-slide settle handler (wired to the slide images' `load` /
 * `error`): release the autoplay gate once — never after an intent paused
 * it (the user's pause, the pointer, or the reduced-motion default).
 * Loop-mode clones are DOM copies without Vue listeners; the original
 * slide-0 element reports.
 */
function onSlideSettled(index: number): void {
  if (index !== 0 || firstSlideSettled.value) return;
  firstSlideSettled.value = true;
  if (userPaused.value || hoverPaused.value) return;

  const instance = swiper.value;
  if (instance) startAutoplay(instance);
}

/**
 * Snaps the native swiper box back to the origin when the browser scrolls it
 * to reveal a focused control inside a looped, transformed slide.
 */
function resetSwiperScroll(): void {
  const element = swiper.value?.el;
  if (element) {
    element.scrollLeft = 0;
    element.scrollTop = 0;
  }
}

/** Swiper instance handler — syncs autoplay state + first source read. */
function onSwiper(instance: SwiperClass): void {
  swiper.value = instance;
  // Closing a modal can return focus into a slide whose button sits far
  // outside the stage; the browser would scroll the swiper box to reach it.
  instance.el.addEventListener("scroll", resetSwiperScroll, { passive: true });
  // Autoplay gate: hold the init-started autoplay until the
  // first slide's image settles; a paused intent (the user's pause or
  // the reduced-motion default) blocks it as well.
  if (!firstSlideSettled.value || userPaused.value) {
    stopAutoplay(instance);
    isPlaying.value = false;
  } else {
    isPlaying.value = instance.autoplay.running;
  }
  activeIndex.value = instance.realIndex;
}

function onSlideChange(instance: SwiperClass): void {
  // Ignore init / loopFix noise: a real transition always changes the
  // real index (the no-animation initial slideChange has the same one).
  if (instance.realIndex === activeIndex.value) {
    window.clearTimeout(settleTimer);
    isTransitioning.value = false;
    return;
  }
  // Transition START: keep the OLD bar active and let its fill drain
  // away (shrinkingFrom → 0) during the transition; the TARGET bar is
  // activated on transition end (see onTransitionSettled).
  // loop mode keeps activeIndex as the physical index — use realIndex
  // when activating.
  shrinkingFrom.value = displayedElapsed.value;
  prevActiveIndex.value = activeIndex.value;
  isTransitioning.value = true;
  armSettleTimer(instance);
}

/**
 * Finalize the bar state when a slide transition ends — bound to
 * `slideChangeTransitionEnd` and to `transitionEnd`: Swiper skips the
 * former when the last transition does not change the active index (a bar
 * click during a drag), and the latter still fires. Both runs are
 * idempotent.
 *
 * @param instance - The Swiper instance whose transition settled.
 */
function onTransitionSettled(instance: SwiperClass): void {
  window.clearTimeout(settleTimer);
  // progressElapsed keeps the real elapsed time (the timer re-arms at
  // slide change), so the new fill continues seamlessly.
  activeIndex.value = instance.realIndex;
  isTransitioning.value = false;
}

/**
 * Settles the bars after the transition's own duration, as a backstop for the
 * transitions Swiper ends without emitting `transitionEnd`.
 *
 * @param instance - The Swiper instance whose transition just started.
 */
function armSettleTimer(instance: SwiperClass): void {
  window.clearTimeout(settleTimer);
  settleTimer = window.setTimeout(
    () => onTransitionSettled(instance),
    // `speed` is typed optional; the template always sets 600.
    (instance.params.speed ?? 600) + 150,
  );
}

function onAutoplayStart(): void {
  isPlaying.value = true;
  progressElapsed.value = 0;
}

function onAutoplayStop(): void {
  isPlaying.value = false;
}

function onAutoplayPause(): void {
  isPlaying.value = false;
}

function onAutoplayResume(): void {
  isPlaying.value = true;
  progressElapsed.value = 0;
}

/** Continuous countdown: percentage is the REMAINING fraction (1 → 0). */
function onAutoplayTimeLeft(
  _swiper: SwiperClass,
  _timeLeft: number,
  percentage: number,
): void {
  progressElapsed.value = 1 - percentage;
}

// Disabling Swiper unmounts the Swiper branch — clear the transient
// state so nothing reads a destroyed instance and a later re-enable
// starts fresh.
watch(swiperEnabled, (enabled) => {
  if (enabled) return;
  swiper.value = null;
  isPlaying.value = false;
  progressElapsed.value = 0;
  isTransitioning.value = false;
  prevActiveIndex.value = -1;
  hoverPaused.value = false;
});

onBeforeUnmount(() => {
  window.clearTimeout(settleTimer);
  swiper.value?.el.removeEventListener("scroll", resetSwiperScroll);
});
</script>

<template>
  <!-- ==== Interactive carousel (supported browsers + slides loaded) ==== -->
  <div
    v-if="swiperEnabled && slides.length > 0"
    class="illustration-carousel"
    @pointerenter="onPointerEnter"
    @pointerleave="onPointerLeave"
  >
    <div
      class="carousel-stage drag-cursor"
      :class="{ 'is-dragging': isDragging }"
      @pointerdown="onPointerDown"
    >
      <Swiper
        :modules="modules"
        :loop="true"
        :speed="600"
        effect="creative"
        :creative-effect="CREATIVE_EFFECT"
        :autoplay="AUTOPLAY_CONFIG"
        :keyboard="KEYBOARD_CONFIG"
        :a11y="A11Y_CONFIG"
        :lazy-preload="false"
        no-swiping-selector=".picture-overlay-controls"
        class="hero-swiper"
        @swiper="onSwiper"
        @slide-change="onSlideChange"
        @slide-change-transition-end="onTransitionSettled"
        @transition-end="onTransitionSettled"
        @autoplay-start="onAutoplayStart"
        @autoplay-stop="onAutoplayStop"
        @autoplay-pause="onAutoplayPause"
        @autoplay-resume="onAutoplayResume"
        @autoplay-time-left="onAutoplayTimeLeft"
      >
        <SwiperSlide v-for="(slideId, i) in slides" :key="slideId">
          <FeatureAwarePicture
            v-bind="slideProps(slideId, i)"
            show-alt-button
            previewable
            :preview-group-id="props.picGroupId"
            class="d-block w-100 h-100 no-copy"
            @load="onSlideSettled(i)"
            @error="onSlideSettled(i)"
          />
        </SwiperSlide>
      </Swiper>
    </div>

    <!-- ==== Permanent controls row: play/pause, per-slide bars ==== -->
    <div class="carousel-controls">
      <TooltipTrigger
        :title="userPaused ? t('text-carousel-play') : t('text-carousel-pause')"
      >
        <button
          type="button"
          class="carousel-play-toggle btn btn-outline-secondary"
          :aria-label="
            userPaused ? t('text-carousel-play') : t('text-carousel-pause')
          "
          @click="togglePlay"
        >
          <MaterialSymbol :name="userPaused ? 'play_arrow' : 'pause'" fill />
        </button>
      </TooltipTrigger>

      <div class="carousel-bars">
        <button
          v-for="(slideId, i) in slides"
          :key="slideId"
          type="button"
          class="carousel-bar btn btn-outline-secondary"
          :class="{
            'is-active': i === activeIndex,
            'is-draining': isTransitioning && i === prevActiveIndex,
          }"
          :style="drainStyle(i)"
          :aria-label="t('text-carousel-go-to-slide', [String(i + 1)])"
          :aria-current="i === activeIndex ? 'true' : undefined"
          @click="goToSlide(i)"
        >
          <span class="carousel-bar-fill" :style="barFillStyle(i)"></span>
        </button>
      </div>
    </div>
  </div>

  <!-- ==== Static fallback (unsupported browsers / no-JS) ==== -->
  <div v-else class="illustration-carousel">
    <div class="carousel-stage">
      <FeatureAwarePicture
        v-if="slides[0]"
        v-bind="slideProps(slides[0], 0)"
        show-alt-button
        previewable
        :preview-group-id="props.picGroupId"
        class="d-block w-100 h-100 no-copy"
      />
    </div>
  </div>
</template>

<style scoped>
/* ==== Carousel — hero stage + permanent controls row ==== */

.illustration-carousel {
  display: flex;
  flex-direction: column;
  width: 100%;
}

/* The stage is a 1:1 box: padding-top reserves the height, and the
   slides are absolutely filled inside it. */
.carousel-stage {
  position: relative;
  width: 100%;
  padding-top: 100%;
  overflow: hidden;
  border-radius: var(--bs-border-radius);
}

/* --- Permanent controls row (below the stage; never changes size) --- */

.carousel-controls {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--shlh-space-xs);
  height: var(--shlh-size-picture-control-btn);
  margin-top: var(--shlh-space-xs);
}

/* Play/pause: a square outline button; the icon takes the secondary ink. */
.carousel-play-toggle {
  --bs-btn-bg: var(--bs-body-bg);
  --bs-btn-color: var(--bs-secondary);
  --bs-btn-border-color: var(--bs-secondary);

  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: var(--shlh-size-picture-control-btn);
  height: 100%;
  padding: 0;
  font-size: var(--shlh-font-size-picture-control-btn);
}

/* The bars grow into the leftover width and right-align: Firefox
   sizes this container's intrinsic width from the bars' borders and
   gaps only, ignoring their flex-basis, so an auto width collapses. */
.carousel-bars {
  display: flex;
  flex: 1 1 auto;
  justify-content: flex-end;
  gap: var(--shlh-space-xs);
  height: 100%;
}

/* Bars: square while inactive, three steps wide while active.  The
   hover/active tint is 20% so the countdown fill keeps its contrast
   against the track; .bg-body would lose to !important, so the
   background is set through Bootstrap's own --bs-btn-bg variable. */
.carousel-bar {
  --bs-btn-bg: var(--bs-body-bg);
  --bs-btn-color: var(--bs-secondary);
  --bs-btn-border-color: var(--bs-secondary);
  --bs-btn-hover-bg: rgba(var(--bs-secondary-rgb), 0.2);
  --bs-btn-active-bg: rgba(var(--bs-secondary-rgb), 0.2);

  flex: 0 0 var(--shlh-size-picture-control-btn);
  height: 100%;
  padding: 0;
  overflow: hidden;
  transition:
    flex-basis var(--shlh-duration-xs) ease,
    background-color var(--shlh-duration-xs) ease;
}

.carousel-bar.is-active {
  flex-basis: calc(3 * var(--shlh-size-picture-control-btn));
}

.carousel-bar-fill {
  display: block;
  width: 100%;
  height: 100%;
  background: var(--bs-secondary);
  transform-origin: left center;
  transform: scaleX(0);
}

/* forced-colors: the fill would become Canvas (only marginally
   distinguishable from the track); a system color keeps the countdown
   readable. */
@media (forced-colors: active) {
  .carousel-bar-fill {
    background-color: CanvasText;
  }
}

/* During a slide transition the previous bar's fill drains away in the
   OPPOSITE direction of filling: fill grows left→right (left edge
   fixed), so it drains with the RIGHT edge fixed — the left part
   recedes first.  Mirrors the Swiper transition duration (speed 600). */
.carousel-bar.is-draining .carousel-bar-fill {
  transform-origin: right center;
  animation: shlh-carousel-drain 0.6s linear forwards;
}

@keyframes shlh-carousel-drain {
  from {
    transform: scaleX(var(--shlh-carousel-drain-from, 1));
  }

  to {
    transform: scaleX(0);
  }
}

@media (prefers-reduced-motion: reduce) {
  .carousel-bar {
    transition: none;
  }

  .carousel-bar.is-draining .carousel-bar-fill {
    animation: none;
  }
}
</style>

<style>
/* ==== Swiper internals + the static fallback's pinning (prefixed) ==== */

.illustration-carousel .hero-swiper,
.illustration-carousel .swiper-wrapper,
.illustration-carousel .swiper-slide {
  height: 100%;
}

/* The stage reserves the height; the Swiper fills it. */
.illustration-carousel .hero-swiper {
  position: absolute;
  inset: 0;
  overflow: clip;
}

.illustration-carousel .swiper-slide {
  overflow: hidden;
}

/* The always-present .feature-aware-picture wrapper must fill the
   slide, so the img's percentage height resolves against a definite
   box. */
.illustration-carousel .swiper-slide .feature-aware-picture {
  display: block;
  width: 100%;
  height: 100%;
}

.illustration-carousel .swiper-slide img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

/* --- Static fallback: pin the wrapper chain to the stage --- */
/* With the overlay controls the picture is wrapped in
   .feature-aware-picture (inline-block, auto height), so the img's
   h-100 loses its definite basis.  The wrapper chain is therefore
   pinned to the box and the img fills it with object-fit: cover.
   > combinators only — a descendant selector would also match the
   <picture> elements inside the Swiper slides. */

.carousel-stage > .feature-aware-picture,
.carousel-stage > .feature-aware-picture > picture,
.carousel-stage > .feature-aware-picture > img {
  position: absolute;
  inset: 0;
}

.carousel-stage > .feature-aware-picture > picture > img,
.carousel-stage > .feature-aware-picture > img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

/* --- Reduced motion: neutralize transform transitions --- */

@media (prefers-reduced-motion: reduce) {
  .illustration-carousel .swiper-wrapper,
  .illustration-carousel .swiper-slide {
    transition: none !important;
  }
}
</style>
