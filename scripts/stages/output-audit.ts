/**
 * Read-only audit of the final generated public tree.
 *
 * The stage runs after every writer and inspects only emitted files. It fails
 * the build when required documents, real page markup, metadata targets,
 * origins, hashed worker assets, the worker's cache version or sitemap
 * coverage no longer agree with the site's output contract.
 */
import { lstat, readdir, readFile } from "node:fs/promises";
import { isAbsolute, relative, resolve, sep } from "node:path";
import { BASE_URL, PAGE_META } from "../../configs/site-meta.ts";
import {
  FULL_PAGE_ROUTES,
  PAGE_NAMES,
  STANDALONE_ROUTES,
  fullPagePath,
  routeFileName,
} from "../../configs/routes.ts";
import type { PageName, StandaloneRoute } from "../../configs/routes.ts";
import {
  COPYRIGHT_NOTICE_REFRESH,
  WORLDVIEW_REDIRECT_SCRIPT,
  WORLDVIEW_REFRESH,
} from "../../configs/standalone-redirects.ts";
import type { PageMetaEntry } from "../../configs/site-meta.ts";
import { assertCleanOriginOutput } from "./origin-documents.ts";

/** Prerendered application documents in the page inventory. */
const APPLICATION_DOCUMENTS: readonly string[] = FULL_PAGE_ROUTES.map(
  ({ path }) => routeFileName(path),
);

/** Exact markup fragment emitted by the prototype stub pages. */
const PROTOTYPE_STUB_SIGNATURE = '<div class="container py-5"><h1>';

/** Empty scope placeholder that a successful injection must replace. */
const UNRESOLVED_SW_SCOPE = "/* @__SW_SCOPE_PATTERNS__ */ []";

/** Empty cache-version placeholder that the version stage must replace. */
const UNRESOLVED_SW_CACHE_VERSION = '/* @__SW_CACHE_VERSION__ */ ""';

/** Resolved worker cache-version declaration, capturing its quoted value. */
const SW_CACHE_VERSION_DECLARATION =
  /const CACHE_VERSION = \/\* @__SW_CACHE_VERSION__ \*\/ "([^"]*)";/g;

/** Base64url SHA-256 digest shape of the injected cache version. */
const SW_CACHE_VERSION_SHAPE = /^[A-Za-z0-9_-]{43}$/;

/** Cache-first worker branch, capturing its quoted asset path prefix. */
const CACHE_FIRST_ASSET_BRANCH =
  /if\s*\(\s*url\.pathname\.startsWith\(\s*(["'])([^"']+)\1\s*\)\s*\)\s*\{\s*event\.respondWith\(\s*assetResponse\(\s*request\s*\)\s*\)\s*;\s*return\s*;\s*\}/g;

/** Root-style, single-directory path prefix such as `/_nuxt/`. */
const SINGLE_DIRECTORY_PREFIX = /^\/([A-Za-z0-9._-]+)\/$/;

/** Vite's emitted asset hash segment. */
const ASSET_HASH_SEGMENT = /^[A-Za-z0-9_-]{8}$/;

/** JavaScript MIME types accepted for the one page-owned inline script. */
const PLAIN_JAVASCRIPT_TYPES = new Set([
  "",
  "text/javascript",
  "application/javascript",
]);

/** Application-only CSS constructs the standalone legacy sheet must not emit. */
const FORBIDDEN_LEGACY_STYLE_CONSTRUCTS: readonly {
  description: string;
  pattern: RegExp;
}[] = [
  {
    description: "a CSS custom-property declaration",
    pattern: /--[A-Za-z0-9_-]+\s*:/,
  },
  { description: "an @font-face block", pattern: /@font-face\b/i },
  { description: "an @import rule", pattern: /@import\b/i },
  { description: "a url(...) reference", pattern: /url\s*\(/i },
];

/** Whitespace-independent signatures of the compiled legacy stylesheet. */
const LEGACY_STYLE_SIGNATURES: readonly string[] = [
  ".centered-container",
  ".error-panel",
  ".error-body",
  ".btn-primary",
  ".footer",
  ".notice-container",
  "prefers-color-scheme:dark",
  "prefers-contrast:more",
  "min-width:768px",
];

/** First compiled standalone stylesheet observed during one audit. */
interface StandaloneStyleBaseline {
  /** Normalized inline CSS shared by every standalone document. */
  text: string | null;
  /** Emitted file name that established the shared CSS, or null before one. */
  documentName: string | null;
}

/** Inputs shared with the other output stages. */
interface AuditStaticOutputOptions {
  /** Repository root, used for origin-guard messages. */
  root: string;
  /** Generated public directory to inspect without modifying it. */
  outputDir: string;
}

/** Attributes read from one built `<link>` element. */
interface OutputLink {
  /** Lowercase whitespace-separated `rel` tokens. */
  rel: readonly string[];
  /** Decoded `href`, or null when the attribute is absent. */
  href: string | null;
  /** Lowercase media type, or null when absent. */
  type: string | null;
}

/** One metadata relation every application document must advertise. */
interface MetadataRequirement {
  /** Short name used in failure messages. */
  name: string;
  /** Required token in the link's `rel` attribute. */
  rel: string;
  /** Required `type` attribute, when the relation needs one. */
  type?: string;
  /**
   * Resolve the required output path for a page.
   *
   * @param documentName - Emitted application document file name.
   * @returns The root-relative target path.
   */
  target(documentName: string): string;
}

/** Metadata relations advertised by every application document. */
const METADATA_REQUIREMENTS: readonly MetadataRequirement[] = [
  {
    name: "manifest",
    rel: "manifest",
    target: () => "/manifest.json",
  },
  {
    name: "sitemap",
    rel: "sitemap",
    target: () => "/sitemap.xml",
  },
  {
    name: "described-by",
    rel: "describedby",
    target: () => "/llms.txt",
  },
  {
    name: "markdown snapshot",
    rel: "alternate",
    type: "text/markdown",
    target: (documentName) => `/${documentName}.md`,
  },
];

/** Details reported after the worker's cache-first asset branch passes. */
interface WorkerAssetResult {
  /** Single-directory path prefix read from the emitted worker. */
  prefix: string;
  /** Number of hash-named JavaScript files in that directory. */
  javaScriptFiles: number;
  /** Number of hash-named CSS files in that directory. */
  styleFiles: number;
}

/**
 * Compute the sitemap locations from page metadata without using the sitemap
 * generator's own eligibility or serialization helpers.
 *
 * @param pages - Page metadata keyed by full-page name.
 * @param baseUrl - Canonical site origin without a trailing slash.
 * @returns Absolute locations for pages advertising `index` without `noindex`
 *   and carrying both `changefreq` and `priority`.
 */
export function expectedSitemapLocations(
  pages: Readonly<Record<PageName, PageMetaEntry>>,
  baseUrl: string,
): string[] {
  const origin = baseUrl.replace(/\/+$/, "");
  return PAGE_NAMES.filter((name) => {
    const page = pages[name];
    const directives = page.robots
      .toLowerCase()
      .split(/[,\s]+/)
      .filter(Boolean);
    return (
      directives.includes("index") &&
      !directives.includes("noindex") &&
      page.changefreq !== undefined &&
      page.priority !== undefined
    );
  }).map((name) => `${origin}${fullPagePath(name)}`);
}

/**
 * Format an output file for platform-neutral diagnostic messages.
 *
 * @param outputDir - Generated public directory.
 * @param file - Absolute emitted file path.
 * @returns A forward-slash path relative to the output root.
 */
function outputRelativePath(outputDir: string, file: string): string {
  return relative(outputDir, file).replaceAll("\\", "/");
}

/**
 * Read a required emitted text file after verifying it is a regular,
 * non-empty file beneath the output root.
 *
 * @param outputDir - Generated public directory.
 * @param relativePath - Forward-slash path relative to the output root.
 * @param role - Contract role used in failure messages.
 * @param report - Collector for independent violations.
 * @returns UTF-8 text, or null after reporting why it cannot be used.
 */
async function requireTextFile(
  outputDir: string,
  relativePath: string,
  role: string,
  report: (message: string) => void,
): Promise<string | null> {
  const file = resolve(outputDir, ...relativePath.split("/"));
  const inside = relative(outputDir, file);
  if (
    inside === "" ||
    inside === ".." ||
    inside.startsWith(`..${sep}`) ||
    isAbsolute(inside)
  ) {
    report(`${role} ${relativePath} must stay inside the output root`);
    return null;
  }

  let info;
  try {
    info = await lstat(file);
  } catch {
    report(`${role} ${relativePath} is missing or cannot be inspected`);
    return null;
  }
  if (!info.isFile()) {
    report(`${role} ${relativePath} is not a regular file`);
    return null;
  }
  if (info.size === 0) {
    report(`${role} ${relativePath} is empty`);
    return null;
  }
  try {
    return await readFile(file, "utf-8");
  } catch {
    report(`${role} ${relativePath} cannot be read as UTF-8`);
    return null;
  }
}

/**
 * Extract readable text from rendered markup for non-empty content checks.
 *
 * @param markup - HTML fragment.
 * @returns Collapsed visible text.
 */
function visibleText(markup: string): string {
  return markup
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, "")
    .replace(/<template\b[^>]*>[\s\S]*?<\/template>/gi, "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Assert that an application document looks like a real prerendered page.
 *
 * @param documentName - Emitted output-relative document name.
 * @param html - Complete emitted HTML document.
 * @param report - Collector for independent violations.
 */
function auditApplicationMarkup(
  documentName: string,
  html: string,
  report: (message: string) => void,
): void {
  const title = /<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  if (!title || visibleText(title[1]).length === 0) {
    report(
      `application document ${documentName} must contain a non-empty <title>`,
    );
  }

  const body = /<body\b[^>]*>([\s\S]*?)<\/body>/i.exec(html);
  if (!body) {
    report(`application document ${documentName} is missing its <body>`);
    return;
  }
  const bodyMarkup = body[1];
  const headings = [...bodyMarkup.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi)];
  if (!headings.some((heading) => visibleText(heading[1]).length > 0)) {
    report(
      `application document ${documentName} must contain a non-empty <h1>`,
    );
  }
  if (
    !/<main\b[^>]*\s+id\s*=\s*(?:"page-content"|'page-content'|page-content)(?=[\s>])[^>]*>/i.test(
      bodyMarkup,
    )
  ) {
    report(
      `application document ${documentName} must contain <main id="page-content">`,
    );
  }
  if (visibleText(bodyMarkup).length === 0) {
    report(
      `application document ${documentName} must contain non-whitespace body text`,
    );
  }
}

/**
 * Normalize the line endings of emitted HTML and CSS for comparison.
 *
 * @param text - Text to normalize.
 * @returns Text with CRLF and lone CR line endings converted to LF.
 */
function normalizeLineEndings(text: string): string {
  return text.replace(/\r\n?/g, "\n");
}

/**
 * Remove whitespace from compiled CSS before checking its legacy signatures.
 *
 * @param css - Compiled inline CSS text.
 * @returns CSS text with all whitespace removed.
 */
function flattenCss(css: string): string {
  return css.replace(/\s+/g, "");
}

/**
 * Detect a `<link>` element whose rel token list includes stylesheet.
 *
 * @param html - Complete emitted HTML document.
 * @returns True when any link element declares the stylesheet relation.
 */
function hasStylesheetLink(html: string): boolean {
  return [...html.matchAll(/<link\b([^>]*)>/gi)].some((tag) => {
    const rel =
      /(?:^|\s)rel\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/i.exec(tag[1]);
    if (!rel) return false;
    return decodeAttribute(rel[1] ?? rel[2] ?? rel[3] ?? "")
      .toLowerCase()
      .split(/\s+/)
      .includes("stylesheet");
  });
}

/** One script element found in a standalone document. */
interface OutputScript {
  /** Decoded attributes keyed by lowercase name. */
  attributes: ReadonlyMap<string, string>;
  /** Raw inline script text. */
  text: string;
  /** Serialized position in the comment-free document. */
  start: number;
}

/** One refresh meta found in a standalone document. */
interface OutputRefreshMeta {
  /** Decoded `content` attribute, or null when absent. */
  content: string | null;
  /** Serialized position in the comment-free document. */
  start: number;
}

/** Script and refresh observations shared by the standalone kind checks. */
interface StandaloneTagScan {
  /** Document with HTML comments removed for markup scanning. */
  markup: string;
  /** Complete paired script elements in serialized order. */
  scripts: OutputScript[];
  /** Refresh metas in serialized order. */
  refreshMetas: OutputRefreshMeta[];
  /** Number of opening script tags, paired or not. */
  openingScripts: number;
  /** Number of closing script tags, paired or not. */
  closingScripts: number;
}

/**
 * Remove HTML comments before scanning executable or metadata markup.
 *
 * @param html - Complete emitted document.
 * @returns The document without comment blocks.
 */
function stripHtmlComments(html: string): string {
  return html.replace(/<!--[\s\S]*?-->/g, "");
}

/**
 * Parse one tag's attribute list into decoded values keyed by lowercase name.
 *
 * @param raw - Attribute text without the element name or angle brackets.
 * @returns Decoded attributes in source order.
 */
function parseTagAttributes(raw: string): Map<string, string> {
  const attributes = new Map<string, string>();
  const attributePattern =
    /([A-Za-z_:][A-Za-z0-9_:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g;
  for (const attribute of raw.matchAll(attributePattern)) {
    const value = attribute[2] ?? attribute[3] ?? attribute[4] ?? "";
    attributes.set(attribute[1].toLowerCase(), decodeAttribute(value));
  }
  return attributes;
}

/**
 * Read the effective HTTP-equivalent value of a meta tag.
 *
 * @param attributes - Decoded tag attributes.
 * @returns Lowercase directive value, or null when absent.
 */
function metaHttpEquiv(attributes: ReadonlyMap<string, string>): string | null {
  const value = attributes.get("http-equiv") ?? attributes.get("httpequiv");
  return value === undefined ? null : value.trim().toLowerCase();
}

/**
 * Collect scripts, opening and closing tags, and refresh metas.
 *
 * @param html - Complete emitted document.
 * @returns The scan used by all standalone document kinds.
 */
function scanStandaloneTags(html: string): StandaloneTagScan {
  const markup = stripHtmlComments(html);
  const scripts = [
    ...markup.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi),
  ].map((match) => ({
    attributes: parseTagAttributes(match[1]),
    text: match[2],
    start: match.index ?? -1,
  }));
  const refreshMetas: OutputRefreshMeta[] = [];
  for (const match of markup.matchAll(/<meta\b([^>]*)>/gi)) {
    const attributes = parseTagAttributes(match[1]);
    if (metaHttpEquiv(attributes) !== "refresh") continue;
    refreshMetas.push({
      content: attributes.get("content") ?? null,
      start: match.index ?? -1,
    });
  }
  return {
    markup,
    scripts,
    refreshMetas,
    openingScripts: [...markup.matchAll(/<script\b[^>]*>/gi)].length,
    closingScripts: [...markup.matchAll(/<\/script\s*>/gi)].length,
  };
}

/**
 * Reject discovery metadata that belongs only to error documents.
 *
 * @param documentName - Emitted redirect document name.
 * @param scan - Script and markup observations for the document.
 * @param report - Collector for independent violations.
 */
function auditRedirectMetadata(
  documentName: string,
  scan: StandaloneTagScan,
  report: (message: string) => void,
): void {
  for (const match of scan.markup.matchAll(/<link\b([^>]*)>/gi)) {
    const attributes = parseTagAttributes(match[1]);
    const rel = (attributes.get("rel") ?? "")
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);
    if (rel.includes("canonical")) {
      report(
        `standalone redirect document ${documentName} must not advertise canonical metadata`,
      );
    }
  }
  for (const match of scan.markup.matchAll(/<meta\b([^>]*)>/gi)) {
    const attributes = parseTagAttributes(match[1]);
    for (const key of ["name", "property"]) {
      const value = (attributes.get(key) ?? "").trim().toLowerCase();
      if (value.startsWith("og:") || value.startsWith("twitter:")) {
        report(
          `standalone redirect document ${documentName} must not contain Open Graph or Twitter Card metadata`,
        );
      }
    }
  }
  for (const script of scan.scripts) {
    const type = (script.attributes.get("type") ?? "")
      .split(";")[0]
      .trim()
      .toLowerCase();
    if (type === "application/ld+json") {
      report(
        `standalone redirect document ${documentName} must not contain JSON-LD metadata`,
      );
    }
  }
}

/**
 * Assert that a standalone document has complete HTML framing, one Vite-compiled
 * legacy stylesheet matching the shared baseline and the executable and refresh
 * contract of its kind.
 *
 * Every document rejects application assets, payloads, wrappers and linked
 * styles. Error documents allow no scripts or refreshes; the copyright notice
 * permits only its external refresh; the worldview redirect permits exactly
 * one page-owned inline script, serialized before its fallback refresh.
 *
 * @param document - Standalone route entry for the emitted document.
 * @param html - Complete emitted HTML document.
 * @param styleBaseline - First inline stylesheet observed in this audit.
 * @param report - Collector for independent violations.
 */
function auditStandaloneMarkup(
  document: StandaloneRoute,
  html: string,
  styleBaseline: StandaloneStyleBaseline,
  report: (message: string) => void,
): void {
  const documentName = routeFileName(document.path);
  if (!/^\s*<!doctype html>/i.test(html)) {
    report(
      `standalone document ${documentName} must open with a <!doctype html> declaration`,
    );
  }
  if (!/<\/html>\s*$/i.test(html)) {
    report(`standalone document ${documentName} must end with </html>`);
  }
  if (!/<html\b[^>]*>[\s\S]*<\/html>/i.test(html)) {
    report(`standalone document ${documentName} must contain <html>...</html>`);
  }
  if (!/<head\b[^>]*>[\s\S]*?<\/head>/i.test(html)) {
    report(`standalone document ${documentName} must contain <head>...</head>`);
  }
  if (!/<body\b[^>]*>[\s\S]*?<\/body>/i.test(html)) {
    report(`standalone document ${documentName} must contain <body>...</body>`);
  }

  const scan = scanStandaloneTags(html);
  if (html.includes("/_nuxt/")) {
    report(
      `standalone document ${documentName} must not reference /_nuxt/ assets`,
    );
  }
  if (html.includes("__NUXT__")) {
    report(
      `standalone document ${documentName} must not contain a __NUXT__ payload`,
    );
  }
  if (hasStylesheetLink(scan.markup)) {
    report(
      `standalone document ${documentName} must not contain a stylesheet <link> element`,
    );
  }
  if (/<div\b[^>]*\bid="app"/i.test(scan.markup)) {
    report(
      `standalone document ${documentName} must not contain Nuxt's application root wrapper`,
    );
  }
  if (/<div\b[^>]*\bid="teleports"/i.test(scan.markup)) {
    report(
      `standalone document ${documentName} must not contain Nuxt's teleport wrapper`,
    );
  }

  const styles = [...html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style\s*>/gi)];
  if (styles.length !== 1) {
    report(
      `standalone document ${documentName} must contain exactly one <style> element, found ${styles.length}`,
    );
  } else {
    const inlineStyle = normalizeLineEndings(styles[0][1]);
    if (inlineStyle.includes("\uFEFF")) {
      report(
        `standalone document ${documentName} inline <style> content must not contain a byte-order mark`,
      );
    }
    if (inlineStyle.trim().length === 0) {
      report(
        `standalone document ${documentName} inline <style> content must not be empty`,
      );
    } else {
      if (styleBaseline.text === null) {
        styleBaseline.text = inlineStyle;
        styleBaseline.documentName = documentName;
      } else if (inlineStyle !== styleBaseline.text) {
        report(
          `standalone document ${documentName} inline <style> content must equal the shared legacy stylesheet emitted in ${styleBaseline.documentName}`,
        );
      }
      for (const construct of FORBIDDEN_LEGACY_STYLE_CONSTRUCTS) {
        if (construct.pattern.test(inlineStyle)) {
          report(
            `standalone document ${documentName} inline <style> content must not contain ${construct.description}`,
          );
        }
      }
      const flattenedStyle = flattenCss(inlineStyle);
      for (const signature of LEGACY_STYLE_SIGNATURES) {
        if (!flattenedStyle.includes(signature)) {
          report(
            `standalone document ${documentName} inline <style> content is missing legacy signature ${JSON.stringify(signature)}`,
          );
        }
      }
    }
  }

  if (scan.openingScripts !== scan.closingScripts) {
    report(
      `standalone document ${documentName} has malformed <script> tags: ${scan.openingScripts} opening and ${scan.closingScripts} closing`,
    );
  }

  if (document.role === "error") {
    if (scan.openingScripts > 0 || scan.closingScripts > 0) {
      report(
        `standalone error document ${documentName} must not contain a <script> element`,
      );
    }
    if (scan.refreshMetas.length > 0) {
      report(
        `standalone error document ${documentName} must not contain a redirect refresh meta`,
      );
    }
    return;
  }

  if (document.role !== "redirect") return;
  auditRedirectMetadata(documentName, scan, report);
  const expectedRefresh =
    documentName === "copyright-notice.html"
      ? COPYRIGHT_NOTICE_REFRESH
      : documentName === "worldview.html"
        ? WORLDVIEW_REFRESH
        : null;
  if (expectedRefresh === null) {
    report(
      `standalone redirect document ${documentName} has no audit contract for its file name`,
    );
    return;
  }
  if (scan.refreshMetas.length !== 1) {
    report(
      `standalone redirect document ${documentName} must contain exactly one redirect refresh meta, found ${scan.refreshMetas.length}`,
    );
  } else if (scan.refreshMetas[0].content !== expectedRefresh) {
    report(
      `standalone redirect document ${documentName} refresh meta content must equal ${JSON.stringify(expectedRefresh)}`,
    );
  }

  if (documentName === "copyright-notice.html") {
    if (scan.openingScripts > 0 || scan.closingScripts > 0) {
      report(
        `standalone redirect document ${documentName} must not contain a <script> element`,
      );
    }
    return;
  }

  if (scan.scripts.length !== 1) {
    report(
      `standalone redirect document ${documentName} must contain exactly one inline <script> element, found ${scan.scripts.length}`,
    );
    return;
  }
  const script = scan.scripts[0];
  if (script.attributes.has("src")) {
    report(
      `standalone redirect document ${documentName} inline <script> must not carry a src attribute`,
    );
  }
  const scriptType = (script.attributes.get("type") ?? "")
    .split(";")[0]
    .trim()
    .toLowerCase();
  if (!PLAIN_JAVASCRIPT_TYPES.has(scriptType)) {
    report(
      `standalone redirect document ${documentName} inline <script> must be plain JavaScript, not type ${JSON.stringify(script.attributes.get("type"))}`,
    );
  }
  const scriptText = normalizeLineEndings(script.text).trim();
  const expectedScript = normalizeLineEndings(WORLDVIEW_REDIRECT_SCRIPT).trim();
  if (scriptText !== expectedScript) {
    report(
      `standalone redirect document ${documentName} inline <script> text must equal WORLDVIEW_REDIRECT_SCRIPT`,
    );
  }
  if (
    scan.refreshMetas.length === 1 &&
    script.start > scan.refreshMetas[0].start
  ) {
    report(
      `standalone redirect document ${documentName} must serialize its inline <script> before the redirect refresh meta`,
    );
  }
}

/**
 * Recursively collect regular files with one extension beneath a directory.
 *
 * @param directory - Directory to walk.
 * @param extension - Lowercase file extension including its dot.
 * @returns Absolute file paths in deterministic order.
 */
async function collectFilesWithExtension(
  directory: string,
  extension: string,
): Promise<string[]> {
  const files: string[] = [];
  const entries = await readdir(directory, { withFileTypes: true });
  entries.sort((left, right) =>
    left.name < right.name ? -1 : left.name > right.name ? 1 : 0,
  );
  for (const entry of entries) {
    const path = resolve(directory, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await collectFilesWithExtension(path, extension)));
    } else if (entry.isFile() && entry.name.toLowerCase().endsWith(extension)) {
      files.push(path);
    }
  }
  return files;
}

/**
 * Decode the small entity set used in HTML attribute values.
 *
 * @param value - Raw quoted or unquoted attribute text.
 * @returns Attribute text with standard entities decoded.
 */
function decodeAttribute(value: string): string {
  return value
    .replaceAll("&quot;", '"')
    .replaceAll("&#39;", "'")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&amp;", "&");
}

/**
 * Read `<link>` attributes from an application document's head.
 *
 * @param html - Complete emitted HTML document.
 * @returns Parsed links in document order.
 */
function readHeadLinks(html: string): OutputLink[] {
  const head = /<head\b[^>]*>([\s\S]*?)<\/head>/i.exec(html);
  if (!head) return [];
  const links: OutputLink[] = [];
  const attributePattern =
    /([A-Za-z_:][A-Za-z0-9_:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g;
  for (const linkMatch of head[1].matchAll(/<link\b([^>]*)>/gi)) {
    const attributes = new Map<string, string>();
    for (const attribute of linkMatch[1].matchAll(attributePattern)) {
      const value = attribute[2] ?? attribute[3] ?? attribute[4] ?? "";
      attributes.set(attribute[1].toLowerCase(), decodeAttribute(value));
    }
    links.push({
      rel: (attributes.get("rel") ?? "")
        .toLowerCase()
        .split(/\s+/)
        .filter(Boolean),
      href: attributes.has("href") ? (attributes.get("href") ?? "") : null,
      type: attributes.has("type")
        ? (attributes.get("type") ?? "").toLowerCase()
        : null,
    });
  }
  return links;
}

/**
 * Check whether an advertised href is local, non-traversing and exact.
 *
 * @param href - Advertised `href` attribute value.
 * @param expectedPath - Required decoded absolute pathname.
 * @param siteBaseUrl - Canonical site origin accepted in absolute form.
 * @returns Null when valid, otherwise a diagnostic clause.
 */
function validateMetadataHref(
  href: string,
  expectedPath: string,
  siteBaseUrl: string,
): string | null {
  const candidate = href.trim();
  if (candidate.length === 0) return "has an empty href";
  if (candidate.includes("\\")) {
    return `href ${JSON.stringify(href)} contains a backslash`;
  }
  if (candidate.startsWith("//")) {
    return `href ${JSON.stringify(href)} is protocol-relative rather than site-local`;
  }

  const origin = new URL(siteBaseUrl).origin;
  const rawPath = candidate.split(/[?#]/, 1)[0];
  let decodedRawPath: string;
  try {
    decodedRawPath = decodeURIComponent(rawPath);
  } catch {
    return `href ${JSON.stringify(href)} cannot be URL-decoded`;
  }
  if (decodedRawPath.split(/[\\/]/).some((segment) => segment === "..")) {
    return `href ${JSON.stringify(href)} traverses outside the output root`;
  }

  let parsed: URL;
  try {
    parsed = candidate.startsWith("/")
      ? new URL(candidate, `${origin}/`)
      : new URL(candidate);
  } catch {
    return `href ${JSON.stringify(href)} is neither root-relative nor an absolute site URL`;
  }
  if (parsed.origin !== origin) {
    return `href ${JSON.stringify(href)} is external to ${origin}`;
  }
  if (parsed.search || parsed.hash) {
    return `href ${JSON.stringify(href)} must not carry a query or fragment`;
  }

  let pathname: string;
  try {
    pathname = decodeURIComponent(parsed.pathname);
  } catch {
    return `href ${JSON.stringify(href)} has an invalid encoded pathname`;
  }
  if (
    pathname.includes("\0") ||
    pathname.includes("\\") ||
    pathname.split("/").some((segment) => segment === "..")
  ) {
    return `href ${JSON.stringify(href)} has an unsafe pathname`;
  }
  if (pathname !== expectedPath) {
    return `href ${JSON.stringify(href)} targets ${pathname}, expected ${expectedPath}`;
  }
  return null;
}

/**
 * Verify that each application document advertises all four metadata
 * relations and that every advertised file exists, is regular and non-empty.
 *
 * @param outputDir - Generated public directory.
 * @param applicationHtml - Successfully read application documents by name.
 * @param targetCache - Cache of already checked output-relative targets.
 * @param report - Collector for independent violations.
 * @returns Number of metadata links that passed href validation.
 */
async function auditMetadataLinks(
  outputDir: string,
  applicationHtml: ReadonlyMap<string, string>,
  targetCache: Map<string, string | null>,
  report: (message: string) => void,
): Promise<number> {
  let verifiedLinks = 0;
  for (const documentName of APPLICATION_DOCUMENTS) {
    const html = applicationHtml.get(documentName);
    if (html === undefined) continue;
    if (!/<head\b[^>]*>[\s\S]*?<\/head>/i.test(html)) {
      report(`application document ${documentName} is missing its <head>`);
      continue;
    }
    const links = readHeadLinks(html);
    for (const requirement of METADATA_REQUIREMENTS) {
      const expectedPath = requirement.target(documentName);
      const matches = links.filter(
        (link) =>
          link.rel.includes(requirement.rel) &&
          (requirement.type === undefined || link.type === requirement.type),
      );
      if (matches.length === 0) {
        report(
          `application document ${documentName} advertises no ${requirement.name} link for ${expectedPath}`,
        );
        continue;
      }
      for (const link of matches) {
        if (link.href === null) {
          report(
            `application document ${documentName} has a ${requirement.name} link without href`,
          );
          continue;
        }
        const problem = validateMetadataHref(link.href, expectedPath, BASE_URL);
        if (problem !== null) {
          report(
            `application document ${documentName} has an invalid ${requirement.name} link: ${problem}`,
          );
          continue;
        }
        const target = expectedPath.slice(1);
        if (!targetCache.has(target)) {
          const text = await requireTextFile(
            outputDir,
            target,
            "metadata target",
            report,
          );
          targetCache.set(target, text);
        }
        verifiedLinks += 1;
      }
    }
  }
  return verifiedLinks;
}

/**
 * Check whether a file name ends with an extension and carries an eight-character
 * hash segment either as its whole stem or after its final dot.
 *
 * @param fileName - Emitted file name without directory components.
 * @param extension - Extension including its dot.
 * @returns True when the name matches the emitted asset shape.
 */
function hasHashedAssetStem(fileName: string, extension: string): boolean {
  if (!fileName.endsWith(extension)) return false;
  const stem = fileName.slice(0, -extension.length);
  const separator = stem.lastIndexOf(".");
  const hash = separator === -1 ? stem : stem.slice(separator + 1);
  return ASSET_HASH_SEGMENT.test(hash);
}

/**
 * Read the emitted worker's cache-first asset branch and confirm that its path
 * prefix names a real emitted directory containing hash-named JS and CSS.
 *
 * @param outputDir - Generated public directory.
 * @param worker - Emitted `sw.js` text.
 * @param report - Collector for independent violations.
 * @returns Verified prefix and hashed asset counts, or null on failure.
 */
async function auditWorkerAssets(
  outputDir: string,
  worker: string,
  report: (message: string) => void,
): Promise<WorkerAssetResult | null> {
  if (worker.includes(UNRESOLVED_SW_SCOPE)) {
    report(
      `emitted sw.js still contains the unresolved worker-scope placeholder ${UNRESOLVED_SW_SCOPE}`,
    );
  }

  const unresolvedCacheVersion = worker.includes(UNRESOLVED_SW_CACHE_VERSION);
  if (unresolvedCacheVersion) {
    report(
      `emitted sw.js still contains the unresolved cache-version placeholder ${UNRESOLVED_SW_CACHE_VERSION}`,
    );
  }
  const cacheVersions = [...worker.matchAll(SW_CACHE_VERSION_DECLARATION)];
  if (cacheVersions.length !== 1) {
    report(
      `emitted sw.js must contain exactly one resolved cache-version declaration, found ${cacheVersions.length}`,
    );
  } else if (
    !unresolvedCacheVersion &&
    !SW_CACHE_VERSION_SHAPE.test(cacheVersions[0][1])
  ) {
    report(
      `emitted sw.js cache version ${JSON.stringify(cacheVersions[0][1])} is not a 43-character base64url digest`,
    );
  }

  const branches = [...worker.matchAll(CACHE_FIRST_ASSET_BRANCH)];
  if (branches.length !== 1) {
    const prefixes = branches.map((branch) => branch[2]).join(", ");
    report(
      `emitted sw.js must contain exactly one cache-first asset branch, found ${branches.length}${prefixes ? ` (${prefixes})` : ""}`,
    );
    return null;
  }
  const prefix = branches[0][2];
  const prefixMatch = SINGLE_DIRECTORY_PREFIX.exec(prefix);
  const directoryName = prefixMatch?.[1];
  if (
    directoryName === undefined ||
    directoryName === "." ||
    directoryName === ".."
  ) {
    report(
      `emitted sw.js cache-first prefix ${JSON.stringify(prefix)} is not a root-style single-directory prefix ending in "/"`,
    );
    return null;
  }

  const directory = resolve(outputDir, directoryName);
  const inside = relative(outputDir, directory);
  if (
    inside === "" ||
    inside === ".." ||
    inside.startsWith(`..${sep}`) ||
    isAbsolute(inside)
  ) {
    report(
      `emitted sw.js cache-first prefix ${JSON.stringify(prefix)} resolves outside the output root`,
    );
    return null;
  }

  let info;
  try {
    info = await lstat(directory);
  } catch {
    report(
      `worker asset directory ${prefix} named by emitted sw.js is missing from the output`,
    );
    return null;
  }
  if (!info.isDirectory()) {
    report(
      `worker asset path ${prefix} named by emitted sw.js is not a directory`,
    );
    return null;
  }

  let entries;
  try {
    entries = await readdir(directory, { withFileTypes: true });
  } catch {
    report(`worker asset directory ${prefix} cannot be read`);
    return null;
  }
  const files = entries
    .filter((entry) => entry.isFile())
    .map((entry) => entry.name);
  const javaScriptFiles = files.filter((name) =>
    hasHashedAssetStem(name, ".js"),
  ).length;
  const styleFiles = files.filter((name) =>
    hasHashedAssetStem(name, ".css"),
  ).length;
  if (javaScriptFiles === 0) {
    report(
      `worker asset directory ${prefix} contains no hash-named emitted JavaScript files`,
    );
  }
  if (styleFiles === 0) {
    report(
      `worker asset directory ${prefix} contains no hash-named emitted CSS files`,
    );
  }
  if (javaScriptFiles === 0 || styleFiles === 0) return null;
  return { prefix, javaScriptFiles, styleFiles };
}

/**
 * Compare emitted sitemap locations with independently computed page coverage.
 *
 * @param xml - Emitted `sitemap.xml` text.
 * @param report - Collector for independent violations.
 * @param pages - Metadata keyed by full-page name used as the audit input.
 * @param baseUrl - Canonical site origin used as the audit input.
 * @returns Number of distinct emitted locations found.
 */
function auditSitemapCoverage(
  xml: string,
  report: (message: string) => void,
  pages: Readonly<Record<PageName, PageMetaEntry>>,
  baseUrl: string,
): number {
  const expected = expectedSitemapLocations(pages, baseUrl);
  const expectedSet = new Set(expected);
  const openingTags = [...xml.matchAll(/<loc\b/gi)].length;
  const locationMatches = [...xml.matchAll(/<loc\b[^>]*>([\s\S]*?)<\/loc>/gi)];
  if (openingTags !== locationMatches.length) {
    report("sitemap.xml contains an unterminated or malformed <loc> element");
  }

  const seen = new Set<string>();
  for (const match of locationMatches) {
    const location = match[1].trim();
    if (location.length === 0) {
      report("sitemap.xml contains an empty <loc>");
      continue;
    }
    let parsed: URL;
    try {
      parsed = new URL(location);
    } catch {
      report(
        `sitemap.xml contains malformed location ${JSON.stringify(location)}`,
      );
      continue;
    }
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      report(
        `sitemap.xml contains malformed location ${JSON.stringify(location)}`,
      );
      continue;
    }
    if (seen.has(location)) {
      report(`sitemap.xml contains duplicate location ${location}`);
      continue;
    }
    seen.add(location);
  }

  for (const location of expected) {
    if (!seen.has(location)) {
      report(`sitemap.xml is missing expected location ${location}`);
    }
  }
  for (const location of seen) {
    if (!expectedSet.has(location)) {
      report(`sitemap.xml contains unexpected location ${location}`);
    }
  }
  return seen.size;
}

/**
 * Audit the final generated public tree without changing any file.
 *
 * Independent contract failures are collected and thrown together. Success is
 * logged only after every document, metadata, origin, worker and sitemap check
 * has passed.
 *
 * @param options - Repository root and generated public directory.
 * @param options.root - Repository root used for the origin guard's context.
 * @param options.outputDir - Final generated public tree to inspect.
 * @returns Resolves after a clean audit and prints one summary line.
 * @throws When the output directory is unusable or any contract fails.
 */
export async function auditStaticOutput({
  root,
  outputDir,
}: AuditStaticOutputOptions): Promise<void> {
  const violations = new Set<string>();
  const report = (message: string): void => {
    violations.add(message);
  };

  let outputInfo;
  try {
    outputInfo = await lstat(outputDir);
  } catch {
    outputInfo = null;
  }
  if (!outputInfo?.isDirectory()) {
    throw new Error(
      "output-audit: generated output directory is missing or not a directory",
    );
  }

  const applicationHtml = new Map<string, string>();
  for (const documentName of APPLICATION_DOCUMENTS) {
    const html = await requireTextFile(
      outputDir,
      documentName,
      "application document",
      report,
    );
    if (html === null) continue;
    applicationHtml.set(documentName, html);
    auditApplicationMarkup(documentName, html, report);
  }

  let verifiedStandalone = 0;
  const standaloneStyleBaseline: StandaloneStyleBaseline = {
    text: null,
    documentName: null,
  };
  for (const document of STANDALONE_ROUTES) {
    const documentName = routeFileName(document.path);
    const html = await requireTextFile(
      outputDir,
      documentName,
      "standalone document",
      report,
    );
    if (html === null) continue;
    verifiedStandalone += 1;
    auditStandaloneMarkup(document, html, standaloneStyleBaseline, report);
  }

  let emittedHtmlFiles = 0;
  try {
    const htmlFiles = await collectFilesWithExtension(outputDir, ".html");
    for (const file of htmlFiles) {
      const relativePath = outputRelativePath(outputDir, file);
      let html: string;
      try {
        html = await readFile(file, "utf-8");
      } catch {
        report(`emitted HTML ${relativePath} cannot be read`);
        continue;
      }
      emittedHtmlFiles += 1;
      if (html.includes(PROTOTYPE_STUB_SIGNATURE)) {
        report(
          `emitted HTML ${relativePath} contains the prototype stub signature ${PROTOTYPE_STUB_SIGNATURE}`,
        );
      }
    }
  } catch {
    report("cannot enumerate emitted HTML files under the output root");
  }

  const metadataTargets = new Map<string, string | null>();
  const metadataLinksVerified = await auditMetadataLinks(
    outputDir,
    applicationHtml,
    metadataTargets,
    report,
  );

  try {
    await lstat(resolve(outputDir, "legacy", "base.css"));
    report(
      "retired legacy/base.css must not be emitted into the generated output",
    );
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
      report("cannot confirm that retired legacy/base.css is absent");
    }
  }
  await requireTextFile(outputDir, "robots.txt", "required file", report);

  const sitemapXml = await requireTextFile(
    outputDir,
    "sitemap.xml",
    "required file",
    report,
  );
  if (sitemapXml !== null) metadataTargets.set("sitemap.xml", sitemapXml);
  const sitemapLocations =
    sitemapXml === null
      ? 0
      : auditSitemapCoverage(sitemapXml, report, PAGE_META, BASE_URL);

  const worker = await requireTextFile(
    outputDir,
    "sw.js",
    "required file",
    report,
  );
  const workerResult =
    worker === null ? null : await auditWorkerAssets(outputDir, worker, report);

  let originGuardedFiles = 0;
  try {
    originGuardedFiles = await assertCleanOriginOutput({ root, outputDir });
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    report(`clean-output guard failed: ${detail}`);
  }

  if (violations.size > 0) {
    throw new Error(
      [...violations].map((message) => `output-audit: ${message}`).join("\n"),
    );
  }

  console.log(
    `output-audit: verified ${applicationHtml.size} application documents, ${verifiedStandalone} standalone documents, ${metadataLinksVerified} metadata links across ${metadataTargets.size} targets, robots.txt, sw.js (${workerResult?.prefix ?? "unknown prefix"}, ${workerResult?.javaScriptFiles ?? 0} hashed JS, ${workerResult?.styleFiles ?? 0} hashed CSS), sitemap.xml (${sitemapLocations} locations), ${emittedHtmlFiles} emitted HTML files, and ${originGuardedFiles} origin-guarded text files`,
  );
}
