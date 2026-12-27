/**
 * Static stage: write sitemap.xml from the shared page metadata.
 *
 * Runs after Nuxt generation and before the final origin guard. Only pages
 * that are indexable and carry both optional sitemap fields are listed.
 */

import { stat, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { LANGUAGE_LIST } from "../../configs/language-list.ts";
import type { LanguageEntry } from "../../configs/language-list.ts";
import { PAGE_NAMES, fullPagePath } from "../../configs/routes.ts";
import type { PageName } from "../../configs/routes.ts";
import { BASE_URL, PAGE_META } from "../../configs/site-meta.ts";
import type { PageMetaEntry } from "../../configs/site-meta.ts";

/** Locations supplied by the ordered static build runner. */
interface SitemapStageLocations {
  root: string;
  outputDir: string;
}

/**
 * Decide whether a page belongs in the sitemap.
 *
 * @param meta - Page metadata entry.
 * @returns True when the page is indexable and defines both sitemap fields.
 */
export function isIndexable(meta: PageMetaEntry): boolean {
  return (
    meta.robots.includes("index") &&
    !meta.robots.includes("noindex") &&
    meta.changefreq !== undefined &&
    meta.priority !== undefined
  );
}

/**
 * Build one URL block with its language alternates.
 *
 * @param meta - Indexable page metadata.
 * @param pagePath - Canonical root-relative path of the page.
 * @param languages - Ordered supported languages.
 * @param lastmod - Build date in YYYY-MM-DD form.
 * @returns An unindented multi-line `<url>` block.
 * @throws Error when the entry lacks `changefreq` or `priority`.
 */
function generateUrlEntry(
  meta: PageMetaEntry,
  pagePath: string,
  languages: readonly LanguageEntry[],
  lastmod: string,
): string {
  if (meta.changefreq === undefined || meta.priority === undefined) {
    throw new Error(`sitemap: ${pagePath} is missing changefreq or priority`);
  }

  const loc = `${BASE_URL}${pagePath}`;
  const lines: string[] = ["<url>", `<loc>${loc}</loc>`];
  for (const language of languages) {
    lines.push(
      `<xhtml:link rel="alternate" hreflang="${language.code}" href="${loc}?lang=${language.code}"/>`,
    );
  }
  lines.push(
    `<xhtml:link rel="alternate" hreflang="x-default" href="${loc}"/>`,
  );
  lines.push(`<lastmod>${lastmod}</lastmod>`);
  lines.push(`<changefreq>${meta.changefreq}</changefreq>`);
  lines.push(`<priority>${meta.priority.toFixed(1)}</priority>`);
  lines.push("</url>");
  return lines.join("\n");
}

/**
 * Generate the complete sitemap document.
 *
 * @param lastmod - Build date in YYYY-MM-DD form.
 * @param pages - Page metadata keyed by full-page name; defaults to production
 *   metadata.
 * @returns The UTF-8 XML text, ending with a newline.
 */
export function generateSitemap(
  lastmod: string,
  pages: Readonly<Record<PageName, PageMetaEntry>> = PAGE_META,
): string {
  const lines: string[] = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">',
  ];
  for (const name of PAGE_NAMES) {
    const page = pages[name];
    if (!isIndexable(page)) continue;
    lines.push(
      generateUrlEntry(page, fullPagePath(name), LANGUAGE_LIST, lastmod),
    );
  }
  lines.push("</urlset>");
  return `${lines.join("\n")}\n`;
}

/**
 * Assert that the generated public directory is available for writing.
 *
 * @param outputDir - Generated public directory.
 * @returns Resolves when the path is an existing directory.
 * @throws Error when the directory is missing or is not a directory.
 */
async function assertOutputDirectory(outputDir: string): Promise<void> {
  let info: Awaited<ReturnType<typeof stat>>;
  try {
    info = await stat(outputDir);
  } catch {
    throw new Error(
      `sitemap: public output directory is missing or unreadable: ${outputDir}`,
    );
  }
  if (!info.isDirectory()) {
    throw new Error(
      `sitemap: public output path is not a directory: ${outputDir}`,
    );
  }
}

/**
 * Write sitemap.xml into the generated public directory.
 *
 * @param locations - Build runner locations; only `outputDir` is used.
 * @param now - Clock supplying the UTC build date; defaults to the current time.
 * @returns Resolves after the file is written and logged.
 * @throws Error when the output directory is unavailable or writing fails.
 */
export async function emitSitemap(
  { outputDir }: SitemapStageLocations,
  now: Date = new Date(),
): Promise<void> {
  await assertOutputDirectory(outputDir);
  const lastmod = now.toISOString().slice(0, 10);
  const outputPath = resolve(outputDir, "sitemap.xml");
  await writeFile(outputPath, generateSitemap(lastmod), { encoding: "utf-8" });
  console.log(
    `sitemap: wrote .output/public/sitemap.xml (lastmod: ${lastmod})`,
  );
}
