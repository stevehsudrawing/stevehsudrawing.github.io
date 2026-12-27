/**
 * Compile the standalone documents' legacy stylesheet into the generated tree.
 *
 * The stylesheet is written only to `.output/public/legacy/base.css`, where
 * the two hand-written redirect documents still link it. The tracked `public/`
 * tree stays unchanged. A missing source or Sass error rejects the stage and
 * leaves the build command with a nonzero exit.
 */
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { compileLegacyCss } from "../lib/legacy-css.ts";

/**
 * Compile and emit the compressed legacy stylesheet.
 *
 * @param {object} options - Build locations.
 * @param {string} options.root - Repository root.
 * @param {string} options.outputDir - Generated public directory.
 * @returns {Promise<void>} Resolves after the generated file is written.
 */
export async function emitLegacyCss({ root, outputDir }) {
  const output = resolve(outputDir, "legacy", "base.css");
  const css = compileLegacyCss(root, "compressed");
  await mkdir(resolve(outputDir, "legacy"), { recursive: true });
  await writeFile(output, css, "utf-8");
  console.log(
    `legacy-css: wrote ${Buffer.byteLength(css, "utf-8")} bytes to .output/public/legacy/base.css`,
  );
}
