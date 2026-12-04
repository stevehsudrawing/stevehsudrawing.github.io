<!--
  AppNavbar.vue — fixed-top navigation bar with brand, links, dropdowns.

  Replaces build/page-components/header.html <nav> + ui/navbar.ts + navbar.css.
  One-shot Vue render — no bridge controller.

  Features:
  - Active nav-item highlighting via computed current page
  - <BDropdown> for language + theme (replaces Bootstrap dropdown JS)
  - Mobile brand scroll swap (logo ↔ page name) via @scroll
  - Scroll border via @scroll + :class
-->
<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { useBreakpoint } from "../../composables/core/useBreakpoint";
import { useI18n } from "../../composables/core/useI18n";
import { useTheme } from "../../composables/core/useTheme";
import { useSettingsModal } from "../../composables/modals/useSettingsModal";
import { normalizeInternalPath } from "../../core/utils";
import type { NavLinkItem } from "../../types/app";
import MaterialSymbol from "../icons/MaterialSymbol.vue";
import TypeAwareLink from "../links/TypeAwareLink.vue";
import InlineSvg from "../ui/InlineSvg.vue";
import OffcanvasNav from "./OffcanvasNav.vue";

// =========================================================================
// Props
// =========================================================================

const props = defineProps<{
  currentPage: string;
}>();

// =========================================================================
// State
// =========================================================================

/** Offcanvas visibility (shared with OffcanvasNav via v-model). */
const showOffcanvas = ref(false);

import { LANGUAGE_LIST } from "../../configs/language-list";
import { ARTICLES_SUB_SITE_ROOT } from "../../configs/sub-sites";
import { THEME_OPTIONS } from "../../configs/theme-options";

const navItems: NavLinkItem[] = [
  { type: "link", href: "/index.html", i18nKey: "text-home" },
  {
    type: "link",
    href: "/artworks-and-videos.html",
    i18nKey: "text-artworks-and-videos",
  },
  { type: "link", href: "/softwares.html", i18nKey: "text-softwares" },
  {
    type: "link",
    href: "/blogs-and-sponsor.html",
    i18nKey: "text-blogs-and-sponsor",
  },
  { type: "link", href: "/chatting.html", i18nKey: "text-chatting" },
  { type: "link", href: "/about.html", i18nKey: "text-about" },
  { type: "link", href: "/gallery.html", i18nKey: "text-gallery" },
  {
    type: "link",
    href: ARTICLES_SUB_SITE_ROOT,
    i18nKey: "text-articles",
    linkType: "static",
  },
];

const { t, locale, setLocale } = useI18n();
const { preference, setPreference } = useTheme();

// -------------------------------------------------------------------------
// Active nav item
// -------------------------------------------------------------------------

function isActive(href: string): boolean {
  return props.currentPage === normalizeInternalPath(href);
}

// -------------------------------------------------------------------------
// Scroll state (border + brand slide)
// -------------------------------------------------------------------------

const scrollY = ref(0);

/** Reactive breakpoint (mobile / tablet / desktop) — shared singleton. */
const breakpoint = useBreakpoint();

function onScroll(): void {
  scrollY.value = window.scrollY;
}

let scrollTicking = false;
function throttledScroll(): void {
  if (!scrollTicking) {
    requestAnimationFrame(() => {
      onScroll();
      scrollTicking = false;
    });
    scrollTicking = true;
  }
}

// -------------------------------------------------------------------------
// Scroll state (border + brand slide)
// -------------------------------------------------------------------------

const scrolled = computed(() => scrollY.value > 0);

// Brand slide progress (0–1 over first 256 px)
const brandProgress = computed(() =>
  Math.min(Math.max(scrollY.value / 256, 0), 1),
);

/**
 * I18n key for the mobile brand slide — the label of the nav item that
 * points at the current page. Reusing the nav label keeps the two in sync:
 * the homepage's nav key is `text-home`, so deriving it from the page name
 * (`text-index`) would leave the brand blank.
 */
const pageI18nKey = computed(
  () => navItems.find((link) => isActive(link.href))?.i18nKey ?? "",
);
const pageName = computed(() => t(pageI18nKey.value));

// -------------------------------------------------------------------------
// Theme dropdown labels
// -------------------------------------------------------------------------

/** Current language display name (e.g. "English", "中文 (简体)"). */
const currentLanguageName = computed(
  () =>
    LANGUAGE_LIST.find((l) => l.code === locale.value)?.localizedName ??
    locale.value,
);

/** Current theme icon name (reacts to preference change). */
const currentThemeIcon = computed(
  () =>
    THEME_OPTIONS.find((o) => o.value === preference.value)?.icon ?? "contrast",
);

/** Current theme display name (reacts to preference change). */
const currentThemeLabel = computed(() => {
  const opt =
    THEME_OPTIONS.find((o) => o.value === preference.value) ?? THEME_OPTIONS[0];
  return t(opt.i18nKey);
});

// =========================================================================
// State
// =========================================================================

const { openSettingsModal } = useSettingsModal();

// =========================================================================
// Actions
// =========================================================================

function switchLanguage(lang: string): void {
  setLocale(lang, true);
}

onMounted(() => {
  window.addEventListener("scroll", throttledScroll);
});

onBeforeUnmount(() => {
  window.removeEventListener("scroll", throttledScroll);
});

// =========================================================================
// Expose
// =========================================================================

// Expose for legacy consumers via window.__navbar
defineExpose({
  setActiveNavItem() {
    // Handled reactively by isActive() — no-op for bridge compatibility
  },
  updateNavbarBrandText() {
    // Handled reactively by pageName computed — no-op for bridge compatibility
  },
});
</script>

<template>
  <nav
    class="navbar navbar-expand-md fixed-top"
    :class="{ 'navbar-scrolled': scrolled }"
  >
    <div class="container container-fluid navbar-container">
      <!-- ==== Brand ==== -->
      <div id="navbar-brand-container">
        <div
          class="navbar-brand-slide"
          id="navbar-brand-logo-slide"
          :inert="breakpoint === 'mobile' && brandProgress >= 0.5"
          :style="
            breakpoint === 'mobile' && {
              transform: `translateY(-${brandProgress * 100}%)`,
            }
          "
        >
          <TypeAwareLink
            class="navbar-brand-logo"
            type="internal"
            href="/index.html"
            :aria-label="$t('text-homepage-of-steve-hsu-s-link-hub')"
          >
            <InlineSvg
              src="/images/svg/icons/steve-hsu.svg"
              :width="32"
              :height="32"
              class="no-copy"
            />
          </TypeAwareLink>
        </div>
        <div
          class="navbar-brand-slide"
          id="navbar-brand-page-slide"
          :inert="breakpoint === 'mobile' && brandProgress < 0.5"
          :style="
            breakpoint === 'mobile' && {
              display: 'flex',
              transform: `translateY(${(1 - brandProgress) * 100}%)`,
            }
          "
        >
          <TypeAwareLink
            class="link-body-emphasis"
            href="#page-content"
            type="anchor"
            hide-indicator
          >
            <span class="navbar-brand-text">{{ pageName }}</span>
          </TypeAwareLink>
        </div>
      </div>

      <!-- ==== Desktop nav ==== -->
      <div
        v-if="breakpoint !== 'mobile'"
        class="collapse navbar-collapse d-flex"
        id="navbar-content"
      >
        <ul class="navbar-nav flex-grow-1">
          <li v-for="item in navItems" :key="item.href" class="nav-item">
            <TypeAwareLink
              :type="item.linkType ?? 'internal'"
              :href="item.href"
              class="nav-link"
              :class="{ active: isActive(item.href) }"
              :aria-current="
                props.currentPage === normalizeInternalPath(item.href)
                  ? 'page'
                  : undefined
              "
              >{{ $t(item.i18nKey) }}</TypeAwareLink
            >
          </li>
        </ul>

        <ul class="navbar-nav">
          <!-- Language dropdown -->
          <BDropdown
            id="lang-dropdown"
            :text="locale"
            toggle-class="nav-link"
            menu-class="shadow"
            drop="end"
            boundary="viewport"
          >
            <template #button-content>
              <MaterialSymbol name="language" />
              <span class="ms-1 d-none d-sm-inline">{{
                currentLanguageName
              }}</span>
            </template>
            <BDropdownItem
              v-for="lang in LANGUAGE_LIST"
              :key="lang.code"
              :active="locale === lang.code"
              @click="switchLanguage(lang.code)"
            >
              {{ lang.localizedName }}
            </BDropdownItem>
          </BDropdown>

          <!-- Theme dropdown -->
          <BDropdown
            id="theme-dropdown"
            toggle-class="nav-link"
            menu-class="shadow"
            drop="end"
            boundary="viewport"
          >
            <template #button-content>
              <MaterialSymbol :name="currentThemeIcon" />
              <span class="ms-1 d-none d-sm-inline">{{
                currentThemeLabel
              }}</span>
            </template>
            <BDropdownItem
              v-for="opt in THEME_OPTIONS"
              :key="opt.value"
              :active="preference === opt.value"
              @click="setPreference(opt.value)"
            >
              <MaterialSymbol :name="opt.icon" class="me-2" />
              {{ $t(opt.i18nKey) }}
            </BDropdownItem>
          </BDropdown>
        </ul>
      </div>

      <!-- ==== The two header controls (settings, then menu) ==== -->
      <div class="navbar-actions">
        <button
          type="button"
          class="nav-link navbar-icon-button"
          :aria-label="$t('text-settings')"
          @click="openSettingsModal()"
        >
          <MaterialSymbol
            name="settings"
            fill
            class="navbar-icon-button-glyph"
          />
        </button>
        <button
          type="button"
          class="navbar-icon-button d-md-none"
          @click="showOffcanvas = !showOffcanvas"
          :aria-expanded="showOffcanvas"
          :aria-label="$t('text-toggle-navigation')"
        >
          <MaterialSymbol name="menu" class="navbar-icon-button-glyph" />
        </button>
      </div>
    </div>

    <!-- ==== Mobile offcanvas ==== -->
    <OffcanvasNav
      v-model="showOffcanvas"
      :nav-items="navItems"
      :current-page="props.currentPage"
    />
  </nav>
</template>

<style scoped>
/* ========================================================================
   Navbar - layout, glass effect, brand, offcanvas
   ======================================================================== */

/* --- Base --- */

.navbar {
  height: calc(var(--shlh-header-height) + var(--safe-area-inset-top, 0px));
  background-color: rgba(var(--bs-body-bg-rgb), var(--shlh-opacity-surface));
  background-image: linear-gradient(
    0deg,
    transparent 0%,
    var(--bs-body-bg) 100%
  );
  /* The border row lies outside the padding box, so the band stops at the
     padding edge: the hairline then paints over the page instead of over this
     element's own gradient. */
  background-clip: padding-box;
  backdrop-filter: var(--shlh-backdrop-filter-sm-glass);
  padding: 0;
  padding-top: calc(var(--safe-area-inset-top, 0px) + 1px);
  border-bottom: 1px solid transparent;
  transition: border-bottom var(--shlh-duration-base) ease-in-out;
}

/* Literal radius here - `@supports` conditions cannot take `var()`;
   keep it in step with `--shlh-backdrop-filter-sm-glass` (parameters.css). */
@supports not (backdrop-filter: blur(1rem)) {
  .navbar {
    background-color: rgba(var(--bs-body-bg-rgb), 1);
  }
}

.navbar-container {
  height: inherit;
}

.navbar-nav .nav-link.active,
.navbar-nav .nav-link.show {
  font-weight: calc(var(--bs-body-font-weight) + 100);
}

/* --- BDropdown toggle buttons look like nav-links, not Bootstrap buttons */
:deep(.dropdown-toggle.btn) {
  --bs-btn-padding-x: var(--bs-nav-link-padding-x, 0);
  --bs-btn-padding-y: var(--bs-nav-link-padding-y, 0);
  --bs-btn-font-size: inherit;
  --bs-btn-font-weight: inherit;
  --bs-btn-line-height: inherit;
  --bs-btn-color: var(--bs-nav-link-color, inherit);
  --bs-btn-bg: transparent;
  --bs-btn-border-width: 0;
  --bs-btn-border-radius: 0;
  --bs-btn-hover-color: var(--bs-nav-link-hover-color, inherit);
  --bs-btn-hover-bg: transparent;
  --bs-btn-hover-border-color: transparent;
  --bs-btn-active-color: var(--bs-nav-link-hover-color, inherit);
  --bs-btn-active-bg: transparent;
  --bs-btn-active-border-color: transparent;
}

.navbar-scrolled {
  border-bottom: 1px solid var(--shlh-hairline-color);
}

/* --- Brand container --- */

#navbar-brand-container {
  display: inline-flex;
  align-items: center;
  height: 100%;
}

/* A left rail fixes the block's left edge: the two slides differ in width, so
   centring them would move the block sideways at the swap. */
.navbar-brand-slide {
  height: inherit;
  display: flex;
  align-items: center;
  justify-content: flex-start;
}

#navbar-brand-logo-slide .navbar-brand-logo {
  display: inline-flex;
  align-items: center;
  text-decoration: none;
  outline: 0.2rem solid transparent;
  /* The 2 px outline paints outside this box, so the box sits 3.2 px right of
     the content rail to keep the outline off the page edge; the page-name
     anchor has no outline and stays on the rail. */
  margin-left: 0.2rem;
  outline-offset: 0;
  transition:
    color var(--shlh-duration-fast) linear,
    background-color var(--shlh-duration-fast) linear,
    outline-color var(--shlh-duration-fast) linear;
}

#navbar-brand-logo-slide .navbar-brand-logo:hover,
#navbar-brand-logo-slide .navbar-brand-logo:focus-visible,
#navbar-brand-logo-slide .navbar-brand-logo:active {
  color: var(--shlh-primary-contrast);
  background-color: var(--bs-primary);
  outline-color: var(--bs-primary);
}

#navbar-brand-logo-slide .navbar-brand-logo::after {
  content: none;
}

#navbar-brand-page-slide {
  display: none;
}

#navbar-content {
  height: inherit;
}

.navbar-brand-text {
  font-size: 1rem;
  font-weight: calc(var(--bs-body-font-weight) + 100);
  line-height: 1;
  white-space: nowrap;
}

/* --- Mobile (< 768px) --- */

@media (max-width: 767.98px) {
  .navbar .container {
    justify-content: flex-start;
  }

  #navbar-brand-container {
    display: grid;
    margin: 0;
    overflow: hidden;
  }

  /* The gear and the toggle travel together to the right edge; the markup puts
     the toggle last, so the tab order runs gear then menu, left to right. */
  .navbar-actions {
    display: flex;
    margin-left: auto;
  }

  .navbar-brand-slide {
    grid-area: 1 / 1;
    will-change: transform;
  }
}

/* --- Header icon buttons --- */

/* One cell per control at every width: the box is the target, the glyph the
   ink. The 14 px of empty space on the left of a cell is what keeps the 18 px
   glyph on the rail the brand and the page text sit on, and it is also what
   makes the cell 32 px wide without the glyph moving. */
.navbar-icon-button {
  display: inline-grid;
  justify-items: end;
  align-items: center;
  width: 2rem;
  height: 2rem;
  padding: 0;
  border: 0;
  background: transparent;
  color: rgba(var(--bs-body-color-rgb), 0.8);
  font-size: 1.125rem;
  line-height: 1;
  cursor: pointer;
}

/* The glyph component scales itself by 1.125em; here the cell already decides
   the size, so the glyph reads it as 1em. */
.navbar-icon-button-glyph {
  font-size: 1em;
}

/* The ring belongs to the glyph, not the cell: an outline always follows the
   element it is on, so a ring on the cell would leave the right-aligned glyph
   outside it. */
.navbar-icon-button:focus-visible {
  outline: none;
}

.navbar-icon-button:focus-visible .navbar-icon-button-glyph {
  outline: 2px solid var(--shlh-focus-ring-color);
  outline-offset: 2px;
}

/* --- Tablet & Desktop (>= 768px) --- */

@media (min-width: 768px) {
  #navbar-content {
    margin-left: 0.5rem;
  }

  .navbar .navbar-collapse {
    flex-wrap: nowrap;
    min-width: 0;
  }

  .navbar .navbar-nav.flex-grow-1 {
    min-width: 0;
    /* The strip clips on both axes, so the space the focus ring needs is given
       back here rather than cut off. The negative margin keeps the box the same
       size, so no item on the bar moves. */
    padding: 4px;
    margin: -4px;
    scroll-padding: 4px;
    overflow-x: auto;
    overflow-y: hidden;
    -webkit-overflow-scrolling: touch;
    position: relative;
    scrollbar-width: thin;
    scrollbar-color: rgba(128, 128, 128, 0.4) transparent;
    scrollbar-gutter: stable;
  }

  .navbar .navbar-nav.flex-grow-1 .nav-item {
    flex: 0 0 auto;
    display: flex;
    align-items: center;
  }

  /* The link, not the item, owns the horizontal padding: its box (the hit area
     and the focus ring) then covers the text plus the padding, while the bar's
     spacing stays exactly where that padding puts it. */
  .navbar .navbar-nav.flex-grow-1 .nav-link {
    white-space: nowrap;
    line-height: 1;
    padding-left: var(--bs-navbar-nav-link-padding-x);
    padding-right: var(--bs-navbar-nav-link-padding-x);
  }

  .navbar .navbar-nav:not(.flex-grow-1) {
    flex: 0 0 auto;
  }

  @supports not (scrollbar-width: thin) {
    .navbar .navbar-nav.flex-grow-1::-webkit-scrollbar {
      height: 6px;
    }

    .navbar .navbar-nav.flex-grow-1::-webkit-scrollbar-track {
      background: transparent;
    }

    .navbar .navbar-nav.flex-grow-1::-webkit-scrollbar-thumb {
      background: rgba(128, 128, 128, 0.35);
      border-radius: 999px;
    }

    .navbar .navbar-nav.flex-grow-1:hover::-webkit-scrollbar-thumb {
      background: rgba(112, 112, 112, 0.55);
    }
  }
}
/* Forced colors repaints every outline in the browser's own link color and
   drops the fill, so a resting block would wear a frame that focus could not
   change. The frame is attached to the three states instead. */
@media (forced-colors: active) {
  #navbar-brand-logo-slide .navbar-brand-logo {
    outline-style: none;
  }

  #navbar-brand-logo-slide .navbar-brand-logo:hover,
  #navbar-brand-logo-slide .navbar-brand-logo:focus-visible,
  #navbar-brand-logo-slide .navbar-brand-logo:active {
    outline-style: solid;
  }
}
</style>
