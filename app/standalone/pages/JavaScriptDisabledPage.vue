<script setup lang="ts">
definePageMeta({ layout: "standalone" });

import StandaloneDocument from "../components/StandaloneDocument.vue";
import { useStandaloneHead } from "../composables/useStandaloneHead";

useStandaloneHead({
  title: "JavaScript Disabled",
  description:
    "JavaScript is required to view this site. You should enable JavaScript to visit Steve Hsu (什五)'s Link-Hub.",
});
</script>

<template>
  <StandaloneDocument
    sticker="standby"
    sticker-alt="A chibi sticker of Kato dozing on its charging dock."
    heading="JavaScript Disabled"
    action-label="Try again"
    action-href="/index.html"
    spaced-action
  >
    <p>JavaScript is required to view this site.</p>
    <p>
      <span class="opacity-75"
        >Please enable JavaScript in your browser settings and reload the
        page.</span
      >
    </p>
    <template #footnote>
      <p class="small opacity-50">
        If your settings has been changed, click the button above.
      </p>
    </template>
  </StandaloneDocument>
</template>
