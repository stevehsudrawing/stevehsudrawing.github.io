<script setup lang="ts">
definePageMeta({ layout: "standalone" });

import StandaloneDocument from "../components/StandaloneDocument.vue";
import { useStandaloneRedirectHead } from "../composables/useStandaloneHead";
import {
  COPYRIGHT_NOTICE_REFRESH,
  COPYRIGHT_NOTICE_URL,
} from "../../../configs/standalone-redirects";

useStandaloneRedirectHead({
  title: "Copyright Notice",
  description: "This page has moved to the GitHub repository.",
});

useHead({
  meta: [{ "http-equiv": "refresh", content: COPYRIGHT_NOTICE_REFRESH }],
});
</script>

<template>
  <StandaloneDocument
    sticker="offering-tea"
    sticker-alt="A sticker of Kato offering a cup of tea."
    heading="Copyright Notice"
    action-label="View on GitHub"
    :action-href="COPYRIGHT_NOTICE_URL"
    external-action
  >
    <p>This page has moved to the GitHub repository.</p>
    <p class="opacity-75">
      Redirecting&hellip; If nothing happens, open it manually.
    </p>
  </StandaloneDocument>
</template>
