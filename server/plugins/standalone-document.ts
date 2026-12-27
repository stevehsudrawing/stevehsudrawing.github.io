/**
 * Trimming of Nuxt's application chrome from scriptless standalone documents.
 *
 * Nuxt adds the client bundle's prefetch hints to every route rendered with
 * `noScripts`; Vite also adds a stylesheet link for every module in its
 * development graph. Both point into `/_nuxt/`, which a standalone document
 * never uses. The development server additionally appends a JSON console-log
 * script, which a standalone document must not ship. Those development tags
 * belong to the full application only, so they are removed here.
 *
 * The legacy stylesheet makes `body` the flex column and expects the document
 * `main` and `footer` as its direct children, as in the hand-written pages.
 * Nuxt's root wrapper is a block element, which would stop both flex items
 * from filling the viewport, so the wrapper and the empty teleport container
 * are removed from standalone output as well.
 */
import { useServerHooks } from "nuxt/server";

import { STANDALONE_DOCUMENTS } from "../../configs/standalone-documents";

const STANDALONE_ROUTE_SET = new Set<string>(
  STANDALONE_DOCUMENTS.map(({ route }) => route),
);

/** Vite development styles and Nuxt navigation hints point outside the document. */
const NUXT_MODULE_LINK_TAG = /<link\b(?=[^>]*\bhref="\/_nuxt\/)[^>]*>/g;

/** Nuxt's development-only JSON console log. */
const NUXT_DEV_LOGS_SCRIPT =
  /<script\b(?=[^>]*\bdata-nuxt-logs=")[^>]*>[\s\S]*?<\/script>/g;

/** Nuxt's root wrapper around the server-rendered page. */
const APPLICATION_ROOT = /^<div id="app">([\s\S]*)<\/div>$/;

/** Empty teleport target appended after the root wrapper. */
const EMPTY_TELEPORT_ROOT = /^<div id="teleports">\s*<\/div>$/;

/**
 * Removes development-only client links and scripts from standalone markup.
 *
 * @param markup An HTML fragment or complete document.
 * @returns The markup without links into `/_nuxt/` or Nuxt's log script.
 */
function stripClientChrome(markup: string): string {
  return markup
    .replace(NUXT_MODULE_LINK_TAG, "")
    .replace(NUXT_DEV_LOGS_SCRIPT, "");
}

/**
 * Checks whether a request renders one of the standalone documents.
 *
 * @param pathname The incoming request path without its query string.
 * @returns Whether the path belongs to the standalone document set.
 */
function isStandalonePath(pathname: string): boolean {
  return STANDALONE_ROUTE_SET.has(pathname.replace(/\/$/, "") || "/");
}

// Nuxt's server hooks live in the generated Nitro runtime, so this filter
// runs both during prerendering and in the development server.
export default defineNitroPlugin(() => {
  useServerHooks().hook("render:html", (html, { event }) => {
    if (!isStandalonePath(event.path.split("?")[0])) return;

    html.head = html.head.map(stripClientChrome).filter(Boolean);

    html.body = html.body.flatMap((chunk) => {
      const root = chunk.match(APPLICATION_ROOT);
      if (root) return [root[1]];
      if (EMPTY_TELEPORT_ROOT.test(chunk)) return [];
      return [chunk];
    });
  });

  // The development log is added to `bodyAppend` after the render:html
  // handlers, so the final document is the first place it can be removed.
  useServerHooks().hook("render:document", (document, { event }) => {
    if (!isStandalonePath(event.path.split("?")[0])) return;
    document.html = stripClientChrome(document.html);
  });
});
