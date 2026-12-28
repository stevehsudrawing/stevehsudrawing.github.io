<!--
  app/layouts/standalone.vue — the standalone documents' document shell.
  Supplies the document language, the one Vite-compiled legacy style and the page
  slot. It deliberately shares no script, stylesheet or component with the full
  application.
-->
<script setup lang="ts">
import legacyCss from "../standalone/styles/legacy.scss?inline";

useHead({
  htmlAttrs: { lang: "en" },
  style: [{ key: "shlh-legacy", innerHTML: legacyCss }],
});
</script>

<template>
  <slot />
</template>
