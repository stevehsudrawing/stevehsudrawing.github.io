<!--
  app/standalone/components/StandaloneDocument.vue — the shared visible
  document frame for every standalone page. It uses only native elements and
  the legacy classes, with no script, style block or full-application
  component.
-->
<script setup lang="ts">
import { SITE_NAME } from "../../../configs/site-meta";

/** Formats offered by the sticker's native picture sources. */
type StickerFormat = "avif" | "webp" | "png";

/** Theme variants of the sticker. */
type StickerTheme = "light" | "dark";

/** Props for one standalone document's visible structure and copy. */
interface Props {
  /** Sticker slug under the theme/format asset directories. */
  sticker: string;
  /** Accessible description of the sticker image. */
  stickerAlt: string;
  /** Visible page heading. */
  heading: string;
  /** Label of the primary action link. */
  actionLabel: string;
  /** Target of the primary action link. */
  actionHref: string;
  /** Whether the primary action carries the legacy `mb-2` spacing. */
  spacedAction?: boolean;
  /** Whether the primary action is an external link. */
  externalAction?: boolean;
}

const props = withDefaults(defineProps<Props>(), {
  spacedAction: false,
  externalAction: false,
});

/**
 * Build one root-relative sticker asset path.
 *
 * @param format - Image format directory.
 * @param theme - Light or dark asset directory.
 * @returns The public asset path for the configured sticker slug.
 */
function stickerPath(format: StickerFormat, theme: StickerTheme): string {
  return `/images/${format}/stickers/${theme}/${props.sticker}.${format}`;
}
</script>

<template>
  <main id="page-content" class="container">
    <div class="centered-container">
      <div class="error-panel">
        <picture>
          <source
            type="image/avif"
            media="(prefers-color-scheme: dark)"
            :srcset="stickerPath('avif', 'dark')"
          />
          <source type="image/avif" :srcset="stickerPath('avif', 'light')" />
          <source
            type="image/webp"
            media="(prefers-color-scheme: dark)"
            :srcset="stickerPath('webp', 'dark')"
          />
          <source type="image/webp" :srcset="stickerPath('webp', 'light')" />
          <source
            type="image/png"
            media="(prefers-color-scheme: dark)"
            :srcset="stickerPath('png', 'dark')"
          />
          <img
            :alt="stickerAlt"
            :src="stickerPath('png', 'light')"
            width="150"
            height="150"
            class="no-copy"
          />
        </picture>
        <div class="error-body">
          <h1 class="h3">{{ heading }}</h1>
          <div class="notice-container">
            <slot />
          </div>
          <slot name="detail" />
          <a
            class="btn btn-primary"
            :class="[
              externalAction ? 'external-link' : 'internal-link',
              { 'mb-2': spacedAction },
            ]"
            :href="actionHref"
            >{{ actionLabel }}</a
          >
          <slot name="footnote" />
        </div>
      </div>
    </div>
  </main>

  <footer class="container">
    <div class="d-flex flex-wrap gap-1 footer align-items-center">
      <div class="flex-grow-1">
        Copyright &copy; 2024 - 2026 Steve Hsu. All rights reserved.
      </div>
      <div>
        <b>{{ SITE_NAME }}</b>
      </div>
    </div>
  </footer>
</template>
