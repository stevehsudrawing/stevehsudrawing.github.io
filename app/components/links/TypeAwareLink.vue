<!--
  TypeAwareLink.vue — Smart link with type-aware behavior.
  Renders an <a> tag with the .link class and delegates click
  handling based on type:

    external  -> openExternalLinkConfirmModal() (useExternalLinkConfirmModal)
    static    -> native full-page navigation, no interception (a same-origin
                 page outside the SPA, e.g. a sub-site)
    internal  -> router.push(href)   (Vue Router SPA navigation)
    email     -> native <a href="mailto:..."> behavior
    anchor    -> smooth-scroll to #hash target

  The arrow_outward indicator marks every link that leaves the main
  site / SPA — both `external` and `static`.

  Carries the .link class for the sweeping hover underline (base.scss:
  grows from the left, retreats toward the right on leave) unless
  `noUnderline` is set — button-styled links (`btn`) opt out.
-->
<script setup lang="ts">
import { computed } from "vue";
import { useRouter } from "vue-router";
import { useExternalLinkConfirmModal } from "../../composables/modals/useExternalLinkConfirmModal";
import { scrollToHashTarget } from "../../platform/accessibility";
import type { TypeAwareLinkProps } from "../../types/app";
import MaterialSymbol from "../icons/MaterialSymbol.vue";

// =========================================================================
// Props
// =========================================================================

const props = defineProps<TypeAwareLinkProps>();

// =========================================================================
// State
// =========================================================================

const router = useRouter();
const { openExternalLinkConfirmModal } = useExternalLinkConfirmModal();

// =========================================================================
// State
// =========================================================================

/** Show ↗ arrow icon for links that leave the main site / SPA. */
const showOutboundIcon = computed(
  () =>
    (props.type === "external" || props.type === "static") &&
    !props.hideIndicator,
);

/** Show ✉ envelope icon for email links (unless hidden). */
const showEmailIcon = computed(
  () => props.type === "email" && !props.hideIndicator,
);

/** Show ¶ paragraph icon for anchor links (unless hidden). */
const showAnchorIcon = computed(
  () => props.type === "anchor" && !props.hideIndicator,
);

// =========================================================================
// Actions
// =========================================================================

function onClick(e: MouseEvent): void {
  // Pass through modifier keys and non-left-click
  if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
  if (e.button !== 0) return;

  if (props.type === "internal") {
    e.preventDefault();
    // A failed import is the router's to recover; this only stops the
    // unhandled-rejection path from the returned promise.
    router.push(props.href).catch(() => {});
  } else if (props.type === "anchor") {
    e.preventDefault();
    scrollToHashTarget(props.href);
  } else if (props.type === "external") {
    e.preventDefault();
    // QR is shown only when an icon is provided AND noQRCode is
    // not explicitly true (default: hide QR).
    const hasIcon = !!props.icon;
    const hideQR = props.noQRCode !== false || !hasIcon;
    openExternalLinkConfirmModal({
      url: props.href,
      icon: props.icon ?? null,
      hideQR,
    });
  }
  // static: native full-page navigation (no interception)
  // email: native browser behavior
}
</script>

<template>
  <a
    :href="href"
    :class="{
      link: !noUnderline,
      'external-link': type === 'external',
      'static-link': type === 'static',
      'internal-link': type === 'internal',
    }"
    :target="type === 'external' ? '_blank' : undefined"
    :rel="type === 'external' ? 'noopener noreferrer' : undefined"
    :data-no-qr-code="noQRCode ? '' : undefined"
    @click="onClick"
  >
    <slot />
    <MaterialSymbol
      v-if="showOutboundIcon"
      name="arrow_outward"
      class="link-indicator"
    />
    <MaterialSymbol
      v-if="showAnchorIcon"
      name="format_paragraph"
      class="link-indicator"
    />
    <MaterialSymbol v-if="showEmailIcon" name="mail" class="link-indicator" />
  </a>
</template>

<style scoped>
/* A mark beside running text, so it is a ratio of the link's own size, rounded
   to the same even step as the icons; `margin-inline-start` opens the gap the
   old transform only moved the ink within. It stays in em so the gap
   follows the link's own size, unlike a `--shlh-space-*` step. */
.link-indicator {
  font-size: 0.625em;
  vertical-align: text-top;
  margin-inline-start: 0.125em;
}

@supports (font-size: round(up, 1em, 2px)) {
  .link-indicator {
    font-size: round(up, 0.625em, 2px);
  }
}
</style>
