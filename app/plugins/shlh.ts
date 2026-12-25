/**
 * Boots the Link-Hub runtime in one ordered Nuxt plugin.
 *
 * Every request gets its own i18n plugin and BootstrapVueNext tooltip
 * directive. Browser globals, the system-theme listener and the early
 * palette write belong to the client only.
 */
import { vBTooltip } from "bootstrap-vue-next";
import * as htmlToImage from "html-to-image";
import { i18nPlugin } from "../core/i18n-plugin";
import "../platform/accessibility";
import "../platform/bootstrap-css-detection";
import {
  applyThemePreference,
  initSystemThemeListener,
} from "../platform/theme";
import { getStoredTheme } from "../platform/storage";

export default defineNuxtPlugin((nuxtApp) => {
  nuxtApp.vueApp.use(i18nPlugin);
  nuxtApp.vueApp.directive("b-tooltip", vBTooltip);

  if (import.meta.server) return;

  window.htmlToImage = htmlToImage as unknown as Record<string, unknown>;
  initSystemThemeListener();
  applyThemePreference(getStoredTheme(), false);
});
