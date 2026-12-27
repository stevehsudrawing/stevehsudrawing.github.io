<!--
  app/error.vue — the 404 document Nuxt renders at build time.

  Static hosting serves the prerendered 404.html for an unknown address, so
  this entry uses the standalone document layout rather than the full app.
-->
<script setup lang="ts">
import type { NuxtError } from "#app";

import NotFoundDocument from "./standalone/components/NotFoundDocument.vue";

defineProps<{ error: NuxtError }>();
</script>

<template>
  <NuxtLayout name="standalone">
    <NotFoundDocument />
  </NuxtLayout>
</template>
