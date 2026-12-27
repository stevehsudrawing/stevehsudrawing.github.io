/**
 * Static stage: write llms.txt and clean markdown snapshots of full pages.
 *
 * Runs after Nuxt generation and before the final origin guard. The root guide
 * comes from shared page metadata and site constants; each snapshot reads the
 * same English labels and content JSON the application renders.
 */

import { readFileSync } from "node:fs";
import { stat, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { extractPlainText } from "../../app/core/utils.ts";
import type {
  DisplayPictureGroupData,
  LinkButtonGroupData,
  LinkCardGroupData,
  RegistryPictureEntry,
} from "../../app/types/app.ts";
import {
  ARTICLES_SUB_SITE_LLMS_TXT,
  ARTICLES_SUB_SITE_ROOT,
  ARTICLES_SUB_SITE_SITEMAP,
} from "../../configs/sub-sites.ts";
import {
  PAGE_NAMES,
  fullPagePath,
  routeFileName,
} from "../../configs/routes.ts";
import type { PageName } from "../../configs/routes.ts";
import { BASE_URL, PAGE_META, SITE_NAME } from "../../configs/site-meta.ts";
import type { PageMetaEntry } from "../../configs/site-meta.ts";

/** Locations supplied by the ordered static build runner. */
interface LlmsTxtStageLocations {
  root: string;
  outputDir: string;
}

// =========================================================================
// Configuration readers and English labels
// =========================================================================

let enCache: Record<string, string> | null = null;

/**
 * Load the English translations once for titles and icon alt fallbacks.
 *
 * @returns The English message map.
 */
function getEn(): Record<string, string> {
  if (!enCache) {
    const raw = readFileSync(
      resolve(process.cwd(), "configs/i18n/en.json"),
      "utf-8",
    );
    enCache = JSON.parse(raw) as Record<string, string>;
  }
  return enCache;
}

/**
 * Resolve `text-<id>` from the English translations, falling back to the raw id.
 *
 * @param id - The config id (e.g. "pixiv").
 * @returns The English label for the id.
 */
function textFor(id: string): string {
  return getEn()["text-" + id] ?? id;
}

/**
 * Resolve a link-card label from `text-<id>-title`, then `text-<id>`, falling
 * back to the raw id. A card whose id is also a picture id shares that
 * picture's title key, matching `LinkCard.vue`.
 *
 * @param id - The config id (e.g. "sticker-collection-series-1-vol-1").
 * @returns The English label for the id.
 */
function textForTitle(id: string): string {
  const en = getEn();
  return en["text-" + id + "-title"] ?? en["text-" + id] ?? id;
}

/**
 * Load and parse a page-scoped JSON config, returning `null` when absent.
 *
 * @param pageName - Page name (e.g. "about").
 * @param dir - Config subdirectory under configs (e.g. "link-cards").
 * @returns The parsed array, or `null` when the file does not exist.
 */
function loadJson<T>(pageName: string, dir: string): T[] | null {
  const path = resolve(process.cwd(), "configs", dir, `${pageName}.json`);
  try {
    const raw = readFileSync(path, "utf-8");
    return JSON.parse(raw) as T[];
  } catch {
    return null;
  }
}

/**
 * Load one shared (page-independent) config file under `configs`.
 *
 * @param file - File name (e.g. "picture-groups.json").
 * @returns The parsed array, or `null` when the file does not exist.
 */
function loadSingleton<T>(file: string): T[] | null {
  const path = resolve(process.cwd(), "configs", file);
  try {
    return JSON.parse(readFileSync(path, "utf-8")) as T[];
  } catch {
    return null;
  }
}

/**
 * Absolute URL of a page for resolving same-page query links in Markdown.
 *
 * @param pageName - Page name (e.g. "gallery"); the index page is "index".
 * @returns The absolute page URL (no trailing slash).
 */
function pageUrl(pageName: PageName): string {
  return `${BASE_URL}${fullPagePath(pageName)}`;
}

/**
 * Load the link-card groups for a page.
 *
 * @param pageName - Page name (e.g. "about").
 * @returns The groups, or `null` when the page has no link-card file.
 */
function loadLinkCardGroups(pageName: string): LinkCardGroupData[] | null {
  return loadJson<LinkCardGroupData>(pageName, "link-cards");
}

/**
 * Load the link-button groups for a page.
 *
 * @param pageName - Page name (e.g. "index").
 * @returns The groups, or `null` when the page has no link-button file.
 */
function loadLinkButtonGroups(pageName: string): LinkButtonGroupData[] | null {
  return loadJson<LinkButtonGroupData>(pageName, "link-button-groups");
}

/**
 * Load the whole picture group pool.
 *
 * @returns The groups, or `null` when the pool file is absent.
 */
function loadPictureGroups(): DisplayPictureGroupData[] | null {
  return loadSingleton<DisplayPictureGroupData>("picture-groups.json");
}

/**
 * Load the picture registry.
 *
 * @returns The registry entries, or `null` when the registry file is absent.
 */
function loadPictureRegistry(): RegistryPictureEntry[] | null {
  return loadSingleton<RegistryPictureEntry>("picture-registry.json");
}

/**
 * Markdown file name for a page: append `.md` to its HTML file name.
 *
 * @param pageName - Page name (e.g. "about").
 * @returns The markdown snapshot file name.
 */
function markdownFileName(pageName: PageName): string {
  return `${routeFileName(fullPagePath(pageName))}.md`;
}

/** Hand-written intro prose for the generated llms.txt (H1 and summary). */
const LLMS_TXT_INTRO = `# ${SITE_NAME}

> Personal multi-language link-hub consolidating profiles across creative,
> social, and development platforms. Built with TypeScript + Nuxt, deployed on
> GitHub Pages. Supports English, Simplified Chinese (zh-Hans), and Traditional
> Chinese (zh-Hant).

Each page of this site has a clean markdown version at the same URL with \`.md\`
appended (e.g. \`/about.html.md\`), announced via
\`rel="alternate" type="text/markdown"\`.`;

/**
 * Sub-site section: nested discovery, not enumeration.
 *
 * The articles live in another repository and own their inventory and sitemap,
 * so this guide only points at them.
 */
const LLMS_TXT_SUB_SITES = `## Sub-sites

- [Steve Hsu (什五)'s Articles](${BASE_URL}${ARTICLES_SUB_SITE_ROOT}): Personal blog sub-site, published from a separate repository under the same origin. Articles are available in English, Simplified Chinese and Traditional Chinese. Its agent-readable inventory is [/articles/llms.txt](${BASE_URL}${ARTICLES_SUB_SITE_LLMS_TXT}) and its URL list is [/articles/sitemap.xml](${BASE_URL}${ARTICLES_SUB_SITE_SITEMAP}).`;

/** Static Project and Optional sections for the generated llms.txt. */
const LLMS_TXT_STATIC_SECTIONS = `## Project

- [Source Code](https://github.com/stevehsudrawing/stevehsudrawing.github.io): GitHub repository.
- [Image Copyright](${BASE_URL}/images/README.md): Artwork copyright notice and usage restrictions. See also [/images/llms.txt](${BASE_URL}/images/llms.txt) for the agent-readable summary.
- [Sitemap](${BASE_URL}/sitemap.xml): Full site structure for crawlers.

## Optional

- Original artworks under \`/images/\` are copyright-protected and blocked from
  AI/ML crawlers via \`/robots.txt\`; see \`/images/llms.txt\`. The same applies to
  the sub-site's \`/articles/images/\`, \`/articles/_astro/\` and
  \`/articles/favicons/\`.
- [llms.txt specification](https://llmstxt.org/index.md): The format this file follows.`;

/**
 * Display name for a page in the llms.txt Core Pages list.
 *
 * @param pageName - Page name (e.g. "about").
 * @param meta - Page metadata entry.
 * @returns The human-readable page name; the index page uses the site name.
 */
function pageDisplayName(pageName: PageName, meta: PageMetaEntry): string {
  return pageName === "index" ? SITE_NAME : (meta.jsonLDPageName ?? pageName);
}

/**
 * Generate the Core Pages file list from full-tier entries in the supplied
 * page map, preserving its insertion order.
 *
 * @param pages - Page metadata entries to filter.
 * @returns The Core Pages markdown section.
 */
function corePagesSection(
  pages: Readonly<Record<PageName, PageMetaEntry>>,
): string {
  const lines = ["## Core Pages", ""];
  for (const pageName of PAGE_NAMES) {
    const meta = pages[pageName];
    if (meta.tier !== "full") continue;
    lines.push(
      `- [${pageDisplayName(pageName, meta)}](${BASE_URL}/${markdownFileName(pageName)}): ${meta.description}`,
    );
  }
  return lines.join("\n");
}

/**
 * Generate the complete root llms.txt content.
 *
 * @param pages - Page metadata entries; defaults to production metadata.
 * @returns The complete UTF-8 markdown text.
 */
export function generateLlmsTxt(
  pages: Readonly<Record<PageName, PageMetaEntry>> = PAGE_META,
): string {
  return [
    LLMS_TXT_INTRO,
    "",
    corePagesSection(pages),
    "",
    LLMS_TXT_SUB_SITES,
    "",
    LLMS_TXT_STATIC_SECTIONS,
    "",
  ].join("\n");
}

/**
 * Render link-card groups as markdown lists, absolutizing same-page query
 * links against the supplied page URL.
 *
 * @param groups - Link-card groups for one page.
 * @param pageName - Page name used to resolve same-page links.
 * @returns The rendered groups, or an empty string when none have a heading.
 */
function renderCardGroups(
  groups: LinkCardGroupData[],
  pageName: PageName,
): string {
  const base = pageUrl(pageName);
  const parts: string[] = [];
  for (const group of groups) {
    const groupTitle = textFor(group.id);
    if (!groupTitle) continue;
    parts.push(`## ${groupTitle}`, "");
    if (group.contents && group.contents.length > 0) {
      for (const card of group.contents) {
        const cardTitle = textForTitle(card.id);
        const cardHref =
          card.available === false ? undefined : card.titleLink.href;
        const cardDesc = extractPlainText(card.description);
        const href = cardHref?.startsWith("?") ? base + cardHref : cardHref;
        const link = href ? `[${cardTitle}](${href})` : cardTitle;
        const descPart = cardDesc ? `: ${cardDesc}` : "";
        parts.push(`- ${link}${descPart}`);
      }
      parts.push("");
    }
  }
  return parts.join("\n").trimEnd();
}

/**
 * Render link-button groups as markdown lists.
 *
 * @param groups - Link-button groups for one page.
 * @returns The rendered groups, or an empty string when none have a heading.
 */
function renderButtonGroups(groups: LinkButtonGroupData[]): string {
  const parts: string[] = [];
  for (const group of groups) {
    const groupTitle = group.groupId
      ? group.groupId
          .replace(/-/g, " ")
          .replace(/\b\w/g, (c) => c.toUpperCase())
      : "";
    if (!groupTitle) continue;
    parts.push(`## ${groupTitle}`, "");
    if (group.buttons && group.buttons.length > 0) {
      for (const btn of group.buttons) {
        const label = btn.icon?.imgProps?.alt || textFor(btn.id) || "";
        const href = btn.link?.href || "";
        if (!label) continue;
        parts.push(href ? `- [${label}](${href})` : `- ${label}`);
      }
      parts.push("");
    }
  }
  return parts.join("\n").trimEnd();
}

/**
 * Render picture groups as markdown lists, resolving each picture id through
 * the registry and using its related link as the target when present.
 *
 * @param groups - The pool, already filtered to this page.
 * @param pictures - The picture registry.
 * @returns The rendered groups, or an empty string when none have a heading.
 */
function renderPictureGroups(
  groups: DisplayPictureGroupData[],
  pictures: RegistryPictureEntry[],
): string {
  const byId = new Map(pictures.map((picture) => [picture.id, picture]));
  const parts: string[] = [];
  for (const group of groups) {
    const groupTitle = textFor(group.id);
    if (!groupTitle) continue;
    parts.push(`## ${groupTitle}`, "");
    const description = extractPlainText(group.description);
    if (description) parts.push(description, "");
    if (group.contents && group.contents.length > 0) {
      for (const pictureId of group.contents) {
        const picture = byId.get(pictureId);
        if (!picture) continue;
        // A registry title wins for language-neutral pictures such as "SELF".
        const title =
          picture.pictureProps?.title || textFor(pictureId + "-title");
        const href = picture.pictureProps?.relatedLink?.href;
        parts.push(href ? `- [${title}](${href})` : `- ${title}`);
      }
      parts.push("");
    }
  }
  return parts.join("\n").trimEnd();
}

/**
 * Build the markdown snapshot body for a page from its link-card,
 * link-button and picture configs.
 *
 * @param pageName - Page name (e.g. "about").
 * @returns The markdown body, or an empty string when the page has no content.
 */
function pageBody(pageName: PageName): string {
  const parts: string[] = [];

  const cards = loadLinkCardGroups(pageName);
  if (cards) {
    const md = renderCardGroups(cards, pageName);
    if (md) parts.push(md);
  }

  const buttons = loadLinkButtonGroups(pageName);
  if (buttons) {
    const md = renderButtonGroups(buttons);
    if (md) parts.push(md);
  }

  const pool = loadPictureGroups();
  const registry = loadPictureRegistry();
  const pictures = pool?.filter((group) =>
    (group.pages ?? []).includes(pageName),
  );
  if (pictures && pictures.length > 0 && registry) {
    const md = renderPictureGroups(pictures, registry);
    if (md) parts.push(md);
  }

  return parts.filter(Boolean).join("\n\n");
}

/**
 * Generate the standard page header: heading followed by a blockquote
 * description.
 *
 * @param meta - Page metadata entry.
 * @returns The header markdown block.
 */
function pageHeader(meta: PageMetaEntry): string {
  return `# ${meta.title}\n\n> ${meta.description}\n`;
}

/**
 * Generate the complete markdown snapshot for a page.
 *
 * @param pageName - Page name (e.g. "about").
 * @param meta - Page metadata entry.
 * @returns The complete markdown file content.
 */
function generatePageMarkdown(pageName: PageName, meta: PageMetaEntry): string {
  return `${pageHeader(meta)}\n${pageBody(pageName)}\n`;
}

/**
 * Assert that the generated public directory is available for writing.
 *
 * @param outputDir - Generated public directory.
 * @returns Resolves when the path is an existing directory.
 * @throws Error when the directory is missing, unreadable or not a directory.
 */
async function assertOutputDirectory(outputDir: string): Promise<void> {
  let info: Awaited<ReturnType<typeof stat>>;
  try {
    info = await stat(outputDir);
  } catch {
    throw new Error(
      `llms: public output directory is missing or unreadable: ${outputDir}`,
    );
  }
  if (!info.isDirectory()) {
    throw new Error(
      `llms: public output path is not a directory: ${outputDir}`,
    );
  }
}

/**
 * Write llms.txt and one markdown snapshot per full-tier page into the
 * generated public directory.
 *
 * @param locations - Build runner locations; only `outputDir` is used.
 * @returns Resolves after every file is written and one summary is logged.
 * @throws Error when the output directory is unavailable or writing fails.
 */
export async function emitLlmsTxt({
  outputDir,
}: LlmsTxtStageLocations): Promise<void> {
  await assertOutputDirectory(outputDir);
  await writeFile(resolve(outputDir, "llms.txt"), generateLlmsTxt(), {
    encoding: "utf-8",
  });

  let snapshots = 0;
  for (const pageName of PAGE_NAMES) {
    const meta = PAGE_META[pageName];
    if (meta.tier !== "full") continue;
    await writeFile(
      resolve(outputDir, markdownFileName(pageName)),
      generatePageMarkdown(pageName, meta),
      { encoding: "utf-8" },
    );
    snapshots += 1;
  }
  console.log(
    `llms: wrote .output/public/llms.txt and ${snapshots} markdown snapshots`,
  );
}
