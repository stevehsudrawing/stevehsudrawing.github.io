/**
 * Redirect facts shared by the standalone redirect pages and the output
 * audit. The destinations and executable source have one typed home here.
 */
import { ARTWORK_COPYRIGHT_NOTICE_URL } from "./site-meta.ts";
import {
  ARTICLES_CHARACTER_STORY,
  ARTICLES_SUB_SITE_ROOT,
} from "./sub-sites.ts";

/** Destination of the artwork copyright notice redirect. */
export const COPYRIGHT_NOTICE_URL = ARTWORK_COPYRIGHT_NOTICE_URL;

/** Exact fallback refresh content for the copyright notice document. */
export const COPYRIGHT_NOTICE_REFRESH = `0; url=${COPYRIGHT_NOTICE_URL}`;

/** Destination of the worldview redirect when no supported language matches. */
export const WORLDVIEW_REFRESH_URL = ARTICLES_SUB_SITE_ROOT;

/** Exact fallback refresh content for the worldview document. */
export const WORLDVIEW_REFRESH = `0; url=${WORLDVIEW_REFRESH_URL}`;

/**
 * Inline script that routes recognized worldview language values to their
 * translated article before the fallback refresh runs.
 */
export const WORLDVIEW_REDIRECT_SCRIPT = [
  "(function () {",
  '  var lang = new URLSearchParams(location.search).get("lang");',
  `  var targets = ${JSON.stringify(ARTICLES_CHARACTER_STORY)};`,
  "  if (lang !== null && Object.prototype.hasOwnProperty.call(targets, lang)) {",
  "    location.replace(targets[lang]);",
  "  }",
  "})();",
].join("\n");
