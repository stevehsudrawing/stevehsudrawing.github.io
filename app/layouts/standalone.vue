<!--
  app/layouts/standalone.vue — the standalone documents' document shell.
  Supplies the document language, the one compiled legacy style and the page
  slot. It deliberately shares no script, stylesheet or component with the full
  application.
-->
<script setup lang="ts">
import legacyCss from "virtual:shlh-legacy-css";

useHead({
  htmlAttrs: { lang: "en" },
  style: [{ key: "shlh-legacy", innerHTML: legacyCss }],
});
</script>

<template>
  <slot />
</template>
