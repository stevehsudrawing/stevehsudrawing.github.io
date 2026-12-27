/**
 * Shared source paths and compiler for the standalone legacy stylesheet.
 *
 * The output stage, the development middleware and the inline Vite module all
 * compile the same Sass entry through this module. The sheet is deliberately
 * compiled with Sass directly rather than through Vite's style pipeline, so
 * its compatibility target does not follow the application's client build.
 */
import { resolve } from "node:path";
import * as sass from "sass";

/** Output style supported by the legacy stylesheet compiler. */
export type LegacyCssStyle = "compressed" | "expanded";

/**
 * Resolve the legacy stylesheet source path.
 *
 * @param root - Repository root.
 * @returns Absolute path to `app/standalone/styles/legacy.scss`.
 */
export function legacyCssEntryPath(root: string): string {
  return resolve(root, "app", "standalone", "styles", "legacy.scss");
}

/**
 * Resolve the shared palette source path that the legacy stylesheet imports.
 *
 * @param root - Repository root.
 * @returns Absolute path to `app/styles/_palette.scss`.
 */
export function legacyCssPalettePath(root: string): string {
  return resolve(root, "app", "styles", "_palette.scss");
}

/**
 * Compile the legacy stylesheet from source.
 *
 * @param root - Repository root.
 * @param style - Sass output style requested by the caller.
 * @returns The compiled CSS string.
 * @throws When Sass produces an empty sheet.
 */
export function compileLegacyCss(root: string, style: LegacyCssStyle): string {
  const css = sass.compile(legacyCssEntryPath(root), {
    style,
    loadPaths: [resolve(root, "node_modules")],
  }).css;
  if (!css.trim()) throw new Error("legacy-css: Sass produced an empty sheet");
  return css;
}
