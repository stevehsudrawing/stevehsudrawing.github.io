<script setup lang="ts">
definePageMeta({ layout: "standalone" });

import StandaloneDocument from "../components/StandaloneDocument.vue";
import { useStandaloneHead } from "../composables/useStandaloneHead";

useStandaloneHead({
  title: "Offline",
  description:
    "You are currently offline. Please check your network connection to visit Steve Hsu (什五)'s Link-Hub.",
});
</script>

<template>
  <StandaloneDocument
    sticker="system-crash"
    sticker-alt="A chibi sticker of Steve Hsu (什五), fainted, under a crashed-system dialog."
    heading="Offline"
    action-label="Try again"
    action-href="/index.html"
    spaced-action
  >
    <p>You are currently offline.</p>
    <p>
      <span class="opacity-75"
        >Please check your network connection and reload the page.</span
      >
    </p>
    <template #footnote>
      <p class="small opacity-50">
        If your connection has been restored, click the button above.
      </p>
    </template>
  </StandaloneDocument>
</template>
