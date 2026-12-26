/**
 * Page Title module.
 * Updates document.title based on the current page and active language.
 * Format: "Page Name - Site Name" (except homepage which shows only site name).
 *
 * Called from the router.afterEach guard installed in
 * app/layouts/default.vue (navigation) and useI18n.setLocale() (language
 * switch).
 */

import { extractPageName } from "../core/utils";
import { SITE_NAME } from "../../configs/site-meta";

/**
 * Build the document title for a page in the active language.
 * - Homepage (index): just the site name.
 * - Other pages: "Page Name - Site Name".
 * @param t - Translation function (from useI18n).
 * @param pageName - Internal page name, such as `index` or `about`.
 * @returns The translated document title.
 */
export function getPageTitle(
  t: (key: string) => string,
  pageName: string,
): string {
  const pageKey = "text-" + pageName;
  const siteKey = "text-steve-hsu-s-link-hub";

  const pageTitle = t(pageKey);
  const siteTitle = t(siteKey);

  if (pageName === "index") {
    return siteTitle || SITE_NAME;
  }
  if (pageTitle && siteTitle) return pageTitle + " - " + siteTitle;
  return siteTitle || SITE_NAME;
}

/**
 * Update the document title according to the current page and language.
 * @param t - Translation function (from useI18n).
 * @param pathname - Optional pathname override.  Defaults to window.location.pathname.
 */
export function updatePageTitle(
  t: (key: string) => string,
  pathname?: string,
): void {
  const pageName = extractPageName(pathname ?? window.location.pathname);
  document.title = getPageTitle(t, pageName);
}
