<script setup lang="ts">
import StandaloneDocument from "./StandaloneDocument.vue";
import { useStandaloneHead } from "../composables/useStandaloneHead";

useStandaloneHead({
  title: "HTTP 404",
  description:
    "The page you are looking for does not exist. Return to Steve Hsu (什五)'s Link-Hub homepage.",
});
</script>

<template>
  <StandaloneDocument
    sticker="observing"
    sticker-alt="A sticker of Kato peeking through a magnifying glass."
    heading="HTTP 404"
    action-label="Go to Homepage"
    action-href="/index.html"
  >
    <p>Page not found.</p>
    <p class="opacity-75">
      Please check whether the URL has been entered correctly.
    </p>
  </StandaloneDocument>
</template>
