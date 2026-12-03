<!--
  PageChainNav.vue — Previous / Next page navigation links.
  Derives hrefs from getPageNavLinks() in core/page-chain.ts.

  Renders in a full-width container with Previous (left, secondary color)
  and Next (right, primary color).  Empty spacers prevent layout shift
  when one direction has no link.

  Used by: Artworks, Softwares, Blogs, Chatting, About, Copyright pages.
-->
<script setup lang="ts">
import { computed } from "vue";
import { useBreakpoint } from "../../composables/core/useBreakpoint.ts";
import { getPageNavLinks } from "../../core/page-chain";
import MaterialSymbol from "../icons/MaterialSymbol.vue";
import TypeAwareLink from "../links/TypeAwareLink.vue";

// =========================================================================
// Props
// =========================================================================

const props = defineProps<{
  /** Page identifier without .html extension (e.g. "softwares", "about"). */
  pageName: string;
}>();

// =========================================================================
// State
// =========================================================================

const breakpoint = useBreakpoint();
const nav = computed(() => getPageNavLinks(props.pageName));
</script>

<template>
  <div
    v-if="breakpoint === 'mobile'"
    class="container d-flex justify-content-between mt-3"
  >
    <!-- Previous (left) or spacer -->
    <TypeAwareLink
      v-if="nav.prev"
      type="internal"
      :href="nav.prev"
      class="link link-secondary fw-semibold"
    >
      <MaterialSymbol name="arrow_back" class="me-1" />
      <span>{{ $t("text-previous-page") }}</span>
    </TypeAwareLink>
    <div v-else></div>

    <!-- Next (right) or spacer -->
    <TypeAwareLink
      v-if="nav.next"
      type="internal"
      :href="nav.next"
      class="link fw-semibold"
    >
      <span>{{ $t("text-next-page") }}</span>
      <MaterialSymbol name="arrow_forward" class="ms-1" />
    </TypeAwareLink>
    <div v-else></div>
  </div>
</template>
