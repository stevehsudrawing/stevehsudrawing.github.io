<script setup lang="ts">
definePageMeta({ layout: "standalone" });

import ErrorDocument from "../components/ErrorDocument.vue";
import { useStandaloneHead } from "../composables/useStandaloneHead";

useStandaloneHead({
  title: "HTTP 403",
  description:
    "Direct access to this artwork is not permitted. It is available for on-site preview on Steve Hsu (什五)'s Link-Hub.",
});
</script>

<template>
  <ErrorDocument
    sticker="wrong"
    sticker-alt="A chibi sticker of Steve Hsu (什五), eyes closed, holding a sign with a red X."
    heading="HTTP 403"
    action-label="Go to Homepage"
    action-href="/index.html"
  >
    <p>This artwork is for on-site preview only.</p>
    <p class="opacity-75">
      See the
      <a
        class="external-link"
        href="https://github.com/stevehsudrawing/stevehsudrawing.github.io/blob/main/public/images/README.md"
        >copyright notice</a
      >
      for details.
    </p>
  </ErrorDocument>
</template>
