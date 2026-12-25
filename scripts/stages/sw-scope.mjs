/**
 * Inject the declared image-block scope into the generated service worker.
 *
 * The pattern source is `public/images/README.md`; the worker template in
 * `public/sw.js` keeps its placeholder. Only the emitted
 * `.output/public/sw.js` is rewritten, after generation has succeeded.
 */
import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

/** Placeholder that the source worker must carry until this stage. */
const PLACEHOLDER = "/* @__SW_SCOPE_PATTERNS__ */ []";

/** The table must still declare the site's full image-block scope. */
const MIN_PATTERNS = 10;

/**
 * Read the backticked first-column tokens of the README tables.
 *
 * @param {string} root - Repository root.
 * @returns {Promise<string[]>} Declared scope patterns.
 */
async function readPatterns(root) {
  const source = resolve(root, "public", "images", "README.md");
  const markdown = await readFile(source, "utf-8");
  const patterns = [];
  for (const line of markdown.split(/\r?\n/)) {
    const match = line.match(/^\|\s*`([^`]+)`/);
    if (match) patterns.push(match[1]);
  }
  if (patterns.length < MIN_PATTERNS) {
    throw new Error(
      `sw-scope: parsed only ${patterns.length} patterns from public/images/README.md`,
    );
  }
  return patterns;
}

/**
 * Inject the scope patterns into the emitted worker.
 *
 * @param {object} options - Build locations.
 * @param {string} options.root - Repository root.
 * @param {string} options.outputDir - Generated public directory.
 * @returns {Promise<void>} Resolves after the emitted worker is rewritten.
 */
export async function injectSwScope({ root, outputDir }) {
  const workerPath = resolve(outputDir, "sw.js");
  let source;
  try {
    source = await readFile(workerPath, "utf-8");
  } catch (error) {
    throw new Error(`sw-scope: cannot read emitted worker ${workerPath}`, {
      cause: error,
    });
  }
  if (!source.includes(PLACEHOLDER)) {
    throw new Error(
      "sw-scope: placeholder /* @__SW_SCOPE_PATTERNS__ */ [] not found in emitted sw.js",
    );
  }
  const patterns = await readPatterns(root);
  const replacement = `/* @__SW_SCOPE_PATTERNS__ */ ${JSON.stringify(patterns)}`;
  const updated = source.replace(PLACEHOLDER, replacement);
  if (updated === source || updated.includes(PLACEHOLDER)) {
    throw new Error("sw-scope: emitted sw.js still contains the placeholder");
  }
  await writeFile(workerPath, updated, "utf-8");
  console.log(
    `sw-scope: injected ${patterns.length} patterns into .output/public/sw.js`,
  );
}
