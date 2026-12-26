/**
 * I18n composable — reactive translation state for Vue 3.
 *
 * Translations are bundled at build time (configs/i18n/translations.ts);
 * language switching is fully synchronous — no runtime fetch.
 */

import { inject, type Ref } from "vue";
import { TRANSLATIONS } from "../../../configs/i18n/translations";
import { DEFAULT_LANG } from "../../../configs/language-list";
import { normalizeLang, translateMessage } from "../../core/i18n";
import { updatePageTitle } from "../../platform/page-title";
import {
  getStoredLang,
  getStoredLangMigrated,
  setStoredLang,
  setStoredLangMigrated,
} from "../../platform/storage";
import { I18N_LOCALE_KEY, I18N_MESSAGES_KEY } from "../../core/i18n-plugin";
import type { Lang } from "../../types/app";

/**
 * Reactive i18n composable.
 *
 * @returns locale ref, messages ref, t(), setLocale(), and initLang().
 */
export function useI18n(): {
  locale: Ref<Lang>;
  messages: Ref<Record<string, unknown>>;
  /** Translate a text key (falls back to the bundled English text). */
  t: (key: string, param?: string[]) => string;
  /**
   * Switch the active language (synchronous, no fetch).
   *
   * @param rawLang - Language tag or code; normalized before use.
   * @param persist - Store the language when true.  Pass it only when
   *   the reader's own choice reached this call; a `?lang=` link and
   *   the initial load apply the language without writing storage.
   */
  setLocale: (rawLang: string, persist?: boolean) => void;
  /**
   * Determine the preferred language (URL param -> storage -> default)
   * and apply it.  Call once from onMounted in app/layouts/default.vue.
   */
  initLang: () => void;
} {
  const locale = inject<Ref<Lang>>(I18N_LOCALE_KEY)!;
  const messages = inject<Ref<Record<string, unknown>>>(I18N_MESSAGES_KEY)!;

  // ---- Translation ----

  /**
   * Synchronous translation function for templates and script.
   * Delegates to the shared pure translator in core/i18n.ts.
   *
   * @param key - i18n message key.
   * @param params - Optional array of strings to replace `%1`, `%2`,
   *   etc. placeholders (1-based).  Unmatched placeholders are
   *   left as-is; extra params are ignored.
   */
  function t(key: string, params?: string[]): string {
    return translateMessage(
      messages.value,
      TRANSLATIONS[DEFAULT_LANG],
      key,
      params,
    );
  }

  // ---- Language switching ----

  /**
   * Switch the active language: update reactive state, DOM, page title,
   * and — when `persist` is true — the stored preference.
   *
   * @param rawLang - Language tag or code; normalized before use.
   * @param persist - Store the language when true.  Only a path the
   *   reader's own choice reached may pass it.
   */
  function setLocale(rawLang: string, persist = false): void {
    const lang: Lang = normalizeLang(rawLang);
    const data = TRANSLATIONS[lang];

    // Update reactive state
    locale.value = lang;
    messages.value = data;

    // Apply language side-effects to the document
    document.documentElement.lang = lang;

    const url = new URL(window.location.href);
    url.searchParams.set("lang", lang);
    history.replaceState(null, "", url);

    // Update page title
    updatePageTitle(t);

    // Persist only a deliberate choice
    if (persist) setStoredLang(lang);
  }

  /** Remove the default an older release wrote on every load, once. */
  function migrateStoredLang(): void {
    if (getStoredLangMigrated()) return;
    if (getStoredLang() === DEFAULT_LANG) setStoredLang(null);
    setStoredLangMigrated(true);
  }

  /**
   * Apply the preferred language (URL param -> storage -> default)
   * without writing it back, after a one-time cleanup of the default an
   * older release wrote on every load.  Call once from onMounted in
   * app/layouts/default.vue.
   */
  function initLang(): void {
    migrateStoredLang();
    const urlParams = new URLSearchParams(window.location.search);
    const urlLang = urlParams.get("lang");
    setLocale(urlLang || getStoredLang());
  }

  return {
    locale,
    messages,
    t,
    setLocale,
    initLang,
  };
}
