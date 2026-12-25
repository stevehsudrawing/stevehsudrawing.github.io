<!--
  AnchorButton.vue — Heading anchor link with tooltip.
  Renders <a href="#targetId"> with the paragraph icon and routes new hash
  entries through Vue Router, which owns smooth scrolling and its navbar
  offset. Activating the current hash directly repeats the smooth landing.

  Replaces the <a class="title-link-anchor"> + data-bs-toggle="tooltip"
  pattern previously handled by ui/accessibility.ts + ui/tooltips.ts.
-->
<script setup lang="ts">
import { useRoute, useRouter } from "vue-router";
import { scrollToHashTarget } from "../../platform/scroll";
import MaterialSymbol from "../icons/MaterialSymbol.vue";
import TooltipTrigger from "../render-functions/TooltipTrigger.vue";

// =========================================================================
// Props
// =========================================================================

const props = defineProps<{
  /** Target heading id (without the leading #). */
  targetId: string;
  /**
   * Human-readable heading title, used for an accessible
   * aria-label (e.g. "Anchor to Profile").
   */
  headingTitle: string;
}>();

// =========================================================================
// State
// =========================================================================

const router = useRouter();
const route = useRoute();

// =========================================================================
// Actions
// =========================================================================

// -------------------------------------------------------------------------
// Click Handler
// -------------------------------------------------------------------------

function onClick(targetId: string): void {
  const hash = `#${targetId}`;
  if (route.hash === hash) {
    scrollToHashTarget(hash);
    return;
  }
  // A failed navigation is the router's to recover; this only stops an
  // unhandled-rejection path from the returned promise.
  router.push({ hash }).catch(() => {});
}
</script>

<template>
  <TooltipTrigger :title="$t('text-anchor')">
    <a
      class="link title-link-anchor"
      :href="`#${targetId}`"
      :aria-label="$t('text-anchor-to-x', [props.headingTitle])"
      @click.prevent="onClick(targetId)"
    >
      <MaterialSymbol name="format_paragraph" />
    </a>
  </TooltipTrigger>
</template>
