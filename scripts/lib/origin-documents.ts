/**
 * Shared origin contract and source-reading rules for origin-carrying public
 * documents.
 *
 * The development plugin and the static output stage both resolve the same
 * target list, placeholder and retired-origin needle from this module. Output
 * writing and generated-tree checks remain with the static stage.
 */
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { BASE_URL } from "../../configs/site-meta.ts";

/** Placeholder replaced with the canonical site origin in static documents. */
export const ORIGIN_PLACEHOLDER = "%SITE_ORIGIN%";

/** The retired origin; no generated text file may name it. */
export const RETIRED_ORIGIN = "https://stevehsudrawing.github.io";

/** Public documents whose origin placeholder is resolved after generation. */
export const ORIGIN_TARGETS = [
  "403.html",
  "404.html",
  "error-javascript-disabled.html",
  "error-offline.html",
  "error-unsupported-browser.html",
  "robots.txt",
] as const;

/** One of the declared origin-carrying public documents. */
export type OriginTarget = (typeof ORIGIN_TARGETS)[number];

/**
 * Read one placeholder-carrying public document from the source tree.
 *
 * @param root - Repository root.
 * @param target - Declared public document name.
 * @returns The raw UTF-8 source text.
 * @throws When the source cannot be read.
 */
export async function readPublicSource(
  root: string,
  target: OriginTarget,
): Promise<string> {
  const source = resolve(root, "public", target);
  try {
    return await readFile(source, "utf-8");
  } catch (error) {
    throw new Error(`origin-documents: cannot read public/${target}`, {
      cause: error,
    });
  }
}

/**
 * Replace every origin placeholder in one source document.
 *
 * @param source - Raw public document text.
 * @param description - File name used in errors.
 * @returns The text with every placeholder resolved to `BASE_URL`.
 * @throws When the required placeholder is absent.
 */
export function resolveOrigin(source: string, description: string): string {
  if (!source.includes(ORIGIN_PLACEHOLDER)) {
    throw new Error(
      `origin-documents: placeholder ${ORIGIN_PLACEHOLDER} not found in ${description}`,
    );
  }
  return source.replaceAll(ORIGIN_PLACEHOLDER, BASE_URL);
}
