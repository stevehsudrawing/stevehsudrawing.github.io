/**
 * Inject the build-computed cache version into the generated service worker.
 *
 * The version is the base64url SHA-256 digest of the worker's cached surface:
 * the emitted worker template with its scope patterns injected (the
 * cache-version placeholder still in place) plus every output file the worker
 * can keep in a `shlh-*` cache — the `PRECACHE` entries named by the emitted
 * worker, every emitted HTML document and every emitted file under `_nuxt/`
 * except the per-build `_nuxt/builds/` subtree. HTML documents are hashed
 * after the per-build values Nuxt re-emits on every build (`buildId` and
 * `prerenderedAt`) are replaced with fixed tokens, so rebuilding an unchanged
 * tree keeps the digest. Only the emitted `.output/public/sw.js` is rewritten,
 * after generation and scope injection.
 */
import { createHash } from "node:crypto";
import { readFile, readdir, writeFile } from "node:fs/promises";
import { isAbsolute, relative, resolve, sep } from "node:path";

/** Placeholder that the source worker must carry until this stage. */
const PLACEHOLDER = '/* @__SW_CACHE_VERSION__ */ ""';

/** Digest shape the injected value must have (43 base64url characters). */
const DIGEST_PATTERN = /^[A-Za-z0-9_-]{43}$/;

/** Output directory the worker's cache-first branch stores assets from. */
const ASSET_DIRECTORY = "_nuxt";

/** Per-build metadata subtree under the asset directory, never cached. */
const ASSET_BUILD_METADATA = "builds";

/** Nuxt's runtime-config `buildId` declaration in a generated HTML document. */
const BUILD_ID_DECLARATION =
  /buildId:"[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}"/g;

/** The inline Nuxt payload script of a generated HTML document. */
const NUXT_DATA_SCRIPT =
  /(<script[^>]*\bid="__NUXT_DATA__"[^>]*>)([\s\S]*?)(<\/script>)/g;

/**
 * Read the `PRECACHE` inventory from the emitted worker text.
 *
 * The array is a literal list of double-quoted site paths owned by
 * `public/sw.js` (its trailing comma included); the build code keeps no second
 * copy of it.
 *
 * @param {string} worker - Emitted `sw.js` text with the placeholder intact.
 * @returns {string[]} Site paths named by the worker's pre-cache list.
 * @throws {Error} When the list is absent, malformed or empty.
 */
function parsePrecache(worker) {
  const match = worker.match(/const PRECACHE = (\[[\s\S]*?\]);/);
  if (!match) {
    throw new Error("sw-version: PRECACHE list not found in emitted sw.js");
  }
  let entries;
  try {
    entries = JSON.parse(match[1].replace(/,\s*\]$/, "]"));
  } catch (error) {
    throw new Error("sw-version: PRECACHE list is not a JSON string array", {
      cause: error,
    });
  }
  if (
    !Array.isArray(entries) ||
    entries.length === 0 ||
    entries.some((entry) => typeof entry !== "string")
  ) {
    throw new Error(
      "sw-version: PRECACHE list must be a non-empty string array",
    );
  }
  return entries;
}

/**
 * Convert a path relative to the output root into a POSIX relative path.
 *
 * @param {string} outputDir - Generated public directory.
 * @param {string} absolute - Absolute path inside the output directory.
 * @returns {string} Forward-slash relative path used as the surface key.
 */
function toRelativePath(outputDir, absolute) {
  return relative(outputDir, absolute).split(sep).join("/");
}

/**
 * Read one pre-cached site path as an output file.
 *
 * @param {string} outputDir - Generated public directory.
 * @param {string} entry - Site path from the worker's `PRECACHE` list.
 * @returns {Promise<{ path: string, content: Buffer }>} Surface key and bytes.
 * @throws {Error} When the path escapes the output root or the file is missing.
 */
async function readPrecacheEntry(outputDir, entry) {
  const segments = entry.split("/");
  if (
    !entry.startsWith("/") ||
    entry.endsWith("/") ||
    entry.includes("\\") ||
    entry.includes("?") ||
    entry.includes("#") ||
    segments.some((segment) => segment === "." || segment === "..")
  ) {
    throw new Error(
      `sw-version: PRECACHE entry ${JSON.stringify(entry)} is not a plain site path`,
    );
  }
  const absolute = resolve(outputDir, entry.slice(1));
  const inside = relative(outputDir, absolute);
  if (
    inside === "" ||
    inside === ".." ||
    inside.startsWith(`..${sep}`) ||
    isAbsolute(inside)
  ) {
    throw new Error(
      `sw-version: PRECACHE entry ${JSON.stringify(entry)} escapes the output root`,
    );
  }
  let content;
  try {
    content = await readFile(absolute);
  } catch (error) {
    throw new Error(
      `sw-version: PRECACHE entry ${JSON.stringify(entry)} is missing from the output`,
      { cause: error },
    );
  }
  return { path: toRelativePath(outputDir, absolute), content };
}

/**
 * Collect every emitted HTML document and every emitted asset file under the
 * worker's asset directory, skipping the per-build metadata subtree.
 *
 * @param {string} directory - Directory to walk.
 * @param {string} relDir - POSIX path of the directory from the output root.
 * @param {string[]} files - Accumulator for POSIX relative file paths.
 * @returns {Promise<void>} Resolves after the subtree has been walked.
 */
async function collectSurfaceFiles(directory, relDir, files) {
  const entries = await readdir(directory, { withFileTypes: true });
  for (const entry of entries) {
    const rel = relDir === "" ? entry.name : `${relDir}/${entry.name}`;
    if (entry.isDirectory()) {
      if (rel === `${ASSET_DIRECTORY}/${ASSET_BUILD_METADATA}`) continue;
      await collectSurfaceFiles(resolve(directory, entry.name), rel, files);
    } else if (
      entry.isFile() &&
      (entry.name.endsWith(".html") || rel.startsWith(`${ASSET_DIRECTORY}/`))
    ) {
      files.push(rel);
    }
  }
}

/**
 * Replace the values Nuxt regenerates on every build inside an HTML document.
 *
 * `buildId` is a fresh UUID per build and `prerenderedAt` is the prerender
 * timestamp; neither depends on the cached content, so both are replaced with
 * fixed tokens before hashing. The inline payload is parsed rather than
 * rewritten by pattern so only its `prerenderedAt` value changes.
 *
 * @param {Buffer} content - Emitted HTML document bytes.
 * @returns {Buffer} UTF-8 bytes with the per-build values normalized.
 */
function normalizeHtmlDocument(content) {
  let text = content.toString("utf-8");
  text = text.replace(BUILD_ID_DECLARATION, 'buildId:"<build-id>"');
  text = text.replace(NUXT_DATA_SCRIPT, (match, open, json, close) => {
    let payload;
    try {
      payload = JSON.parse(json);
    } catch {
      return match;
    }
    const index = Array.isArray(payload)
      ? payload[0]?.prerenderedAt
      : undefined;
    if (typeof index !== "number" || typeof payload[index] !== "number") {
      return match;
    }
    payload[index] = 0;
    return `${open}${JSON.stringify(payload)}${close}`;
  });
  return Buffer.from(text, "utf-8");
}

/**
 * Hash the cached surface with its length-prefixed path framing.
 *
 * Each entry contributes its UTF-8 path, a NUL byte, the decimal byte length of
 * its content, a NUL byte and the content bytes, in code-unit path order. HTML
 * documents enter the digest in their normalized form.
 *
 * @param {Map<string, Buffer>} surface - Surface entries keyed by POSIX path.
 * @returns {string} Base64url-encoded SHA-256 digest of the surface.
 */
function digestSurface(surface) {
  const hash = createHash("sha256");
  const separator = Buffer.from([0]);
  for (const path of [...surface.keys()].sort()) {
    const raw = surface.get(path);
    const content = path.endsWith(".html") ? normalizeHtmlDocument(raw) : raw;
    hash.update(Buffer.from(path, "utf-8"));
    hash.update(separator);
    hash.update(Buffer.from(String(content.length), "utf-8"));
    hash.update(separator);
    hash.update(content);
  }
  return hash.digest("base64url");
}

/**
 * Inject the cache version into the emitted worker.
 *
 * @param {object} options - Build locations.
 * @param {string} options.outputDir - Generated public directory.
 * @returns {Promise<void>} Resolves after the emitted worker is rewritten.
 * @throws {Error} When the worker lacks the placeholder or the surface is bad.
 */
export async function injectSwCacheVersion({ outputDir }) {
  const workerPath = resolve(outputDir, "sw.js");
  let worker;
  try {
    worker = await readFile(workerPath, "utf-8");
  } catch (error) {
    throw new Error(`sw-version: cannot read emitted worker ${workerPath}`, {
      cause: error,
    });
  }
  if (!worker.includes(PLACEHOLDER)) {
    throw new Error(
      'sw-version: placeholder /* @__SW_CACHE_VERSION__ */ "" not found in emitted sw.js',
    );
  }

  const surface = new Map();
  surface.set("sw.js", Buffer.from(worker, "utf-8"));
  for (const entry of parsePrecache(worker)) {
    const file = await readPrecacheEntry(outputDir, entry);
    surface.set(file.path, file.content);
  }
  const files = [];
  await collectSurfaceFiles(outputDir, "", files);
  for (const rel of files) {
    if (surface.has(rel)) continue;
    surface.set(rel, await readFile(resolve(outputDir, rel)));
  }

  const digest = digestSurface(surface);
  if (!DIGEST_PATTERN.test(digest)) {
    throw new Error(
      `sw-version: computed cache version ${JSON.stringify(digest)} is not a base64url SHA-256 digest`,
    );
  }
  const replacement = `/* @__SW_CACHE_VERSION__ */ ${JSON.stringify(digest)}`;
  const updated = worker.replace(PLACEHOLDER, replacement);
  if (
    updated === worker ||
    updated.includes(PLACEHOLDER) ||
    !updated.includes(`const CACHE_VERSION = ${replacement};`)
  ) {
    throw new Error("sw-version: emitted sw.js could not be resolved");
  }
  await writeFile(workerPath, updated, "utf-8");
  console.log(`sw-version: injected CACHE_VERSION ${digest}`);
}
