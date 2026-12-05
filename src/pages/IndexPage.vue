<!--
  IndexPage.vue — Home page hero sections.
  Contains the illustration, softwares, blogs, and chatting intro
  sections previously in index.html's <main id="page-content">.
-->
<script setup lang="ts">
import { ref } from "vue";
import LinkButtonGroup from "../components/buttons/LinkButtonGroup.vue";
import GithubUserCard from "../components/cards/GithubUserCard.vue";
import MaterialSymbol from "../components/icons/MaterialSymbol.vue";
import FeatureAwarePicture from "../components/images/FeatureAwarePicture.vue";
import TypeAwareLink from "../components/links/TypeAwareLink.vue";
import TooltipTrigger from "../components/render-functions/TooltipTrigger.vue";
import Carousel from "../components/ui/Carousel.vue";
import HeroSection from "../components/ui/HeroSection.vue";
import StickerSection from "../components/ui/StickerSection.vue";
import { useLinkButtonGroups } from "../composables/content/useLinkButtonGroups";
import { useBreakpoint } from "../composables/core/useBreakpoint";
import { usePictureRegistry } from "../composables/pictures/usePictureRegistry";
import type { LinkButtonGroupData } from "../types/app";

// Picture registry — resolves the cover props of this page's pictures.
const { pictureProps } = usePictureRegistry();

// =========================================================================
// State
// =========================================================================

/** Reactive breakpoint (mobile / tablet / desktop) — shared singleton. */
const breakpoint = useBreakpoint();

// =========================================================================
// Link button groups
// =========================================================================

const { groups } = useLinkButtonGroups(ref("index"));

/** Find a button group by its groupId. */
function findGroup(groupId: string): LinkButtonGroupData | undefined {
  return groups.value?.find((g) => g.groupId === groupId);
}
</script>

<template>
  <!-- ==== Illustration section ==== -->
  <div
    class="container"
    :class="{ 'large-hero-section': breakpoint !== 'mobile' }"
    id="illustration-section"
  >
    <div class="row align-items-center align-content-center flex-grow-1">
      <div class="col-md-6 order-md-1 order-2">
        <h1 v-html="$t('html-steve-hsu-s-link-hub')"></h1>
        <div class="mt-2">
          <div class="mb-2">
            {{ $t("text-homepage-welcome") }}
          </div>
          <div>
            {{ $t("text-homepage-introduction-artworks") }}
          </div>
        </div>
        <div class="mt-3">
          <LinkButtonGroup
            v-if="findGroup('artworks')"
            :buttons="findGroup('artworks')!.buttons"
          />
        </div>
      </div>

      <!-- Illustration Carousel -->
      <div class="col-md-6 order-md-2 order-1 mb-4 mb-md-0">
        <div class="hero-cover-box">
          <Carousel pic-group-id="carousel-illustration" />
        </div>
      </div>
    </div>

    <!-- Scroll Down Tip -->
    <TooltipTrigger :title="$t('text-my-softwares')">
      <TypeAwareLink
        class="scroll-down-tip"
        href="#softwares-section"
        type="anchor"
        hide-indicator
        no-underline
        v-if="breakpoint !== 'mobile'"
      >
        <span>{{ $t("text-scroll-down") }}</span>
        <MaterialSymbol name="keyboard_arrow_down" />
      </TypeAwareLink>
    </TooltipTrigger>
  </div>

  <hr />

  <!-- ==== Softwares section ==== -->
  <div
    class="container"
    :class="{ 'large-hero-section': breakpoint !== 'mobile' }"
    id="softwares-section"
  >
    <div class="row align-items-center align-content-center flex-grow-1">
      <div class="col-md-6 order-md-1 order-2">
        <h2 class="h1">{{ $t("text-my-softwares") }}</h2>
        <div class="mt-2">
          <div class="mb-2">
            {{ $t("text-homepage-introduction-software") }}
          </div>
          <GithubUserCard variant="compact" />
        </div>
        <div class="mt-3">
          <LinkButtonGroup
            v-if="findGroup('softwares')"
            :buttons="findGroup('softwares')!.buttons"
          />
        </div>
      </div>
      <div class="col-md-6 order-md-2 order-1 mb-4 mb-md-0">
        <div class="hero-cover-box">
          <FeatureAwarePicture
            v-bind="
              pictureProps('projects', {
                showAltButton: true,
                previewable: true,
                relatedLink: {
                  type: 'internal',
                  href: '/softwares.html#quanto-series',
                },
              })
            "
          />
        </div>
      </div>
    </div>

    <!-- Scroll Down Tip -->
    <TooltipTrigger :title="$t('text-more-links')">
      <TypeAwareLink
        class="scroll-down-tip"
        href="#blogs-sponsor-section"
        type="anchor"
        hide-indicator
        no-underline
        v-if="breakpoint !== 'mobile'"
      >
        <span>{{ $t("text-scroll-down") }}</span>
        <MaterialSymbol name="keyboard_arrow_down" />
      </TypeAwareLink>
    </TooltipTrigger>
  </div>

  <hr />

  <!-- ==== Blogs & Sponsor section ==== -->
  <HeroSection
    id="blogs-sponsor-section"
    heading-tag="h2"
    :title="$t('text-blogs-and-sponsor')"
    :description="$t('text-blogs-and-sponsor-description')"
    :image="
      pictureProps('blogs', {
        showAltButton: true,
        previewable: true,
        relatedLink: { type: 'internal', href: '/blogs-and-sponsor.html' },
      })
    "
    :padding="false"
  >
    <div class="mt-2">
      <LinkButtonGroup
        v-if="findGroup('blogs-and-sponsor')"
        :buttons="findGroup('blogs-and-sponsor')!.buttons"
      />
    </div>
  </HeroSection>

  <hr />

  <!-- ==== Chatting section ==== -->
  <HeroSection
    heading-tag="h2"
    :title="$t('text-chatting')"
    :description="$t('text-chatting-description')"
    :image="
      pictureProps('chatting', {
        showAltButton: true,
        previewable: true,
        relatedLink: { type: 'internal', href: '/chatting.html' },
      })
    "
    :padding="false"
  >
    <div class="mt-2">
      <LinkButtonGroup
        v-if="findGroup('chatting')"
        :buttons="findGroup('chatting')!.buttons"
      />
    </div>
  </HeroSection>

  <hr />

  <!-- ==== Footer sticker + about link ==== -->
  <StickerSection sticker-id="thumb">
    <TypeAwareLink
      type="internal"
      href="/about.html"
      class="link link-secondary fw-semibold mt-3"
    >
      <span>{{ $t("text-about-me-and-my-emails") }}</span>
      <MaterialSymbol name="arrow_forward" />
    </TypeAwareLink>
  </StickerSection>
</template>

<style>
.large-hero-section {
  display: flex;
  flex-direction: column;
  min-height: calc(100vh - var(--shlh-header-height));
}

/* --- CLS-safe square cover box (padding-top reserves the 1:1 box) --- */

.hero-cover-box {
  position: relative;
  width: 100%;
  padding-top: 100%;
}

/* Every selector here keeps the `>` combinator ON PURPOSE: a descendant
   `.hero-cover-box picture` would also match the <picture> elements
   INSIDE the carousel slides and collapse every `.carousel-item` to zero
   height (the whole carousel disappears). */

/* FeatureAwarePicture's unified wrapper (always emitted) takes
   the box, its picture / img take the wrapper, and the img keeps its
   `cover` crop — the ALT / preview buttons and the failure badge sit on
   the box corners. */
.hero-cover-box > .feature-aware-picture {
  position: absolute;
  top: 0;
  right: 0;
  bottom: 0;
  left: 0;
}

.hero-cover-box > .feature-aware-picture > picture,
.hero-cover-box > .feature-aware-picture > img {
  position: absolute;
  top: 0;
  right: 0;
  bottom: 0;
  left: 0;
}

.hero-cover-box > .feature-aware-picture > picture > img,
.hero-cover-box > .feature-aware-picture > img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.scroll-down-tip {
  color: var(--bs-body-color);
  display: flex;
  flex-direction: column;
  height: 4rem;
  justify-content: center;
  align-items: center;
  opacity: var(--shlh-opacity-scroll-down-tip);
  gap: 0;
  font-size: var(--shlh-font-size-xs);
}

.scroll-down-tip > .material-symbols-sharp {
  font-size: 1rem;
}
</style>
