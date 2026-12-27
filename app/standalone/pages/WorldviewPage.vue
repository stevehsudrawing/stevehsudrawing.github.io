<script setup lang="ts">
definePageMeta({ layout: "standalone" });

import StandaloneDocument from "../components/StandaloneDocument.vue";
import { useStandaloneRedirectHead } from "../composables/useStandaloneHead";
import {
  WORLDVIEW_REDIRECT_SCRIPT,
  WORLDVIEW_REFRESH,
  WORLDVIEW_REFRESH_URL,
} from "../../../configs/standalone-redirects";

useStandaloneRedirectHead({
  title: "Worldview",
  description: "This article has moved to the Articles sub-site.",
});

useHead({
  meta: [{ "http-equiv": "refresh", content: WORLDVIEW_REFRESH }],
  script: [
    {
      innerHTML: WORLDVIEW_REDIRECT_SCRIPT,
      tagPriority: "critical",
    },
  ],
});
</script>

<template>
  <StandaloneDocument
    sticker="offering-tea"
    sticker-alt="A sticker of Kato offering a cup of tea."
    heading="Worldview"
    action-label="Go to Articles"
    :action-href="WORLDVIEW_REFRESH_URL"
  >
    <p>This article has moved to the Articles sub-site.</p>
    <p class="opacity-75">
      Redirecting&hellip; If nothing happens, open it manually.
    </p>
  </StandaloneDocument>
</template>
