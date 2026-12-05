<!--
  OffcanvasNav.vue — mobile sidebar navigation.
  Rendered inside AppNavbar.vue; toggled via v-model from the
  header's menu button.

  Props:
  - navItems: shared link data from AppNavbar
  - currentPage: for aria-current active highlighting
-->
<script setup lang="ts">
import { watch } from "vue";
import { normalizeInternalPath } from "../../core/utils";
import type { NavLinkItem } from "../../types/app";
import TypeAwareLink from "../links/TypeAwareLink.vue";

// =========================================================================
// Props
// =========================================================================

const props = defineProps<{
  navItems: NavLinkItem[];
  currentPage: string;
}>();

// =========================================================================
// State
// =========================================================================

const model = defineModel<boolean>({ default: false });

// =========================================================================
// Actions
// =========================================================================

/** Close the offcanvas when the user navigates to a different page. */
watch(
  () => props.currentPage,
  () => {
    model.value = false;
  },
);
</script>

<template>
  <BOffcanvas
    v-model="model"
    id="navbar-offcanvas"
    placement="end"
    class="d-lg-none"
    :title="$t('text-steve-hsu-s-link-hub')"
    :header-close-label="$t('text-close')"
  >
    <ul class="navbar-nav">
      <li v-for="item in navItems" :key="item.href" class="nav-item">
        <TypeAwareLink
          :type="item.linkType ?? 'internal'"
          :href="item.href"
          class="nav-link"
          :class="{
            active: currentPage === normalizeInternalPath(item.href),
          }"
          :aria-current="
            currentPage === normalizeInternalPath(item.href)
              ? 'page'
              : undefined
          "
          no-underline
          >{{ $t(item.i18nKey) }}</TypeAwareLink
        >
      </li>
    </ul>
  </BOffcanvas>
</template>

<style>
.offcanvas .navbar-nav .nav-link.active,
.offcanvas .navbar-nav .nav-link.show {
  font-weight: calc(var(--bs-body-font-weight) + 100);
  background-color: var(--bs-tertiary-bg);
}

.offcanvas-header {
  height: var(--shlh-header-height);
}

/* The framework always renders the panel's label as `.offcanvas-title` and
   points `aria-labelledby` at it, so the label has to stay; it is visually
   hidden rather than removed, because the drawer's own content names it. The
   declaration set is Bootstrap's `.visually-hidden`. This block is not scoped,
   so the selector stays plain. */
#navbar-offcanvas .offcanvas-header .offcanvas-title {
  position: absolute;
  width: 0;
  height: 0;
  padding: 0;
  margin: 0;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
  border: 0;
}

/* The panel carries both classes itself, so the selector is compound: a
   descendant form would match no element and the width would never apply. */
.offcanvas.offcanvas-end {
  width: min(320px, 80vw);
  top: 0;
  bottom: 0;
  height: 100vh;
  max-height: 100vh;
}

@supports not (width: min(320px, 80vw)) {
  .offcanvas.offcanvas-end {
    width: 320px;
  }
}

.offcanvas .offcanvas.show {
  height: 100vh;
  max-height: 100vh;
}

.offcanvas .offcanvas-body {
  padding: 0 0;
}

.offcanvas .offcanvas-body .navbar-nav .nav-item {
  width: 100%;
}

.offcanvas .offcanvas-body .navbar-nav .nav-item > * {
  padding: var(--shlh-space-md) var(--shlh-space-xl);
}

.offcanvas .offcanvas-body .nav-link {
  padding: var(--shlh-space-md) var(--shlh-space-xl);
}
</style>
