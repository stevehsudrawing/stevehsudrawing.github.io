/**
 * Restore the hand-written static documents and guard their canonical origin.
 *
 * The emitted HTML error pages and `robots.txt` come from `public/`, where
 * they carry the placeholder `%SITE_ORIGIN%`. This stage resolves that
 * placeholder from the runtime `BASE_URL`, writes the six documents into the
 * generated public tree, and then checks the final text output for either an
 * unresolved placeholder or the retired origin. A development-only Vite
 * middleware reads the same live sources through the same replacement.
 */
import { readFile, readdir, stat, writeFile } from "node:fs/promises";
import { dirname, extname, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { VitePlugin } from "nuxt/schema";
import { BASE_URL } from "../../app/configs/site-meta.ts";

/** Repository root used by the development middleware. */
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");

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

/** Text extensions scanned by the final output guard. */
export const ORIGIN_GUARD_EXTENSIONS = [
  ".html",
  ".txt",
  ".xml",
  ".js",
  ".json",
  ".md",
] as const;

/** One of the declared origin-carrying public documents. */
type OriginTarget = (typeof ORIGIN_TARGETS)[number];

/** Build locations shared by the stage and the output guard. */
interface OriginStageLocations {
  /** Repository root containing the `public/` source tree. */
  root: string;
  /** Generated public directory to write or scan. */
  outputDir: string;
}

/**
 * Format a generated file path relative to the repository root.
 *
 * @param root - Repository root.
 * @param file - Absolute generated file path.
 * @returns A forward-slash path for messages.
 */
function displayPath(root: string, file: string): string {
  return relative(root, file).replaceAll("\\", "/");
}

/**
 * Require the generated output directory before reading or writing it.
 *
 * @param outputDir - Generated public directory.
 * @returns Resolves when the path is an existing directory.
 * @throws When the directory is missing or is not a directory.
 */
async function requireOutputDirectory(outputDir: string): Promise<void> {
  let isDirectory = false;
  try {
    isDirectory = (await stat(outputDir)).isDirectory();
  } catch (error) {
    throw new Error(
      `origin-documents: generated output directory is missing at ${outputDir}`,
      { cause: error },
    );
  }
  if (!isDirectory) {
    throw new Error(
      `origin-documents: generated output path is not a directory at ${outputDir}`,
    );
  }
}

/**
 * Read one placeholder-carrying public document from the source tree.
 *
 * @param root - Repository root.
 * @param target - Declared public document name.
 * @returns The raw UTF-8 source text.
 * @throws When the source cannot be read.
 */
async function readPublicSource(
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
function resolveOrigin(source: string, description: string): string {
  if (!source.includes(ORIGIN_PLACEHOLDER)) {
    throw new Error(
      `origin-documents: placeholder ${ORIGIN_PLACEHOLDER} not found in ${description}`,
    );
  }
  return source.replaceAll(ORIGIN_PLACEHOLDER, BASE_URL);
}

/**
 * Select the development response content type for a declared document.
 *
 * @param target - Declared public document name.
 * @returns The HTML or plain-text UTF-8 content type.
 */
function contentTypeFor(target: OriginTarget): string {
  return target.endsWith(".html")
    ? "text/html; charset=utf-8"
    : "text/plain; charset=utf-8";
}

/**
 * Recursively collect generated text files covered by the origin guard.
 *
 * @param directory - Directory to walk.
 * @param extensions - Lowercase extensions eligible for scanning.
 * @param files - Accumulator for matching absolute paths.
 * @returns Resolves after the directory has been walked.
 */
async function collectGuardFiles(
  directory: string,
  extensions: ReadonlySet<string>,
  files: string[],
): Promise<void> {
  const entries = await readdir(directory, { withFileTypes: true });
  for (const entry of entries) {
    const path = resolve(directory, entry.name);
    if (entry.isDirectory()) {
      await collectGuardFiles(path, extensions, files);
    } else if (
      entry.isFile() &&
      extensions.has(extname(entry.name).toLowerCase())
    ) {
      files.push(path);
    }
  }
}

/**
 * Reject an unresolved origin placeholder or the retired origin in the final
 * generated text output.
 *
 * The retired-origin needle is scheme-qualified so repository URLs such as
 * `github.com/stevehsudrawing/stevehsudrawing.github.io` remain valid.
 *
 * @param options - Repository root and generated public directory.
 * @param options.root - Repository root used for relative error paths.
 * @param options.outputDir - Final generated public directory to scan.
 * @returns The number of text files scanned.
 * @throws When the output directory is missing, a file cannot be read, or a
 *   file contains either forbidden needle.
 */
export async function assertCleanOriginOutput({
  root,
  outputDir,
}: OriginStageLocations): Promise<number> {
  await requireOutputDirectory(outputDir);
  const extensions = new Set<string>(ORIGIN_GUARD_EXTENSIONS);
  const files: string[] = [];
  await collectGuardFiles(outputDir, extensions, files);
  const needles = [ORIGIN_PLACEHOLDER, RETIRED_ORIGIN] as const;

  for (const file of files) {
    let content: string;
    try {
      content = await readFile(file, "utf-8");
    } catch (error) {
      throw new Error(
        `origin-documents: cannot read ${displayPath(root, file)} for the origin guard`,
        { cause: error },
      );
    }
    for (const needle of needles) {
      if (content.includes(needle)) {
        throw new Error(
          `origin-documents: found ${needle} in ${displayPath(root, file)}`,
        );
      }
    }
  }
  return files.length;
}

/**
 * Restore the six origin-carrying documents in the generated public tree and
 * run the final guard over that tree.
 *
 * @param options - Repository root and generated public directory.
 * @param options.root - Repository root containing `public/`.
 * @param options.outputDir - Generated public directory to write and scan.
 * @returns Resolves after the documents are written and the output is clean.
 * @throws When the output directory is missing, a source cannot be read,
 *   its placeholder is absent, the output cannot be written, or the guard
 *   finds a forbidden origin.
 */
export async function emitOriginDocuments({
  root,
  outputDir,
}: OriginStageLocations): Promise<void> {
  await requireOutputDirectory(outputDir);
  let resolvedPlaceholders = 0;

  for (const target of ORIGIN_TARGETS) {
    const source = await readPublicSource(root, target);
    const count = source.split(ORIGIN_PLACEHOLDER).length - 1;
    const resolved = resolveOrigin(source, `public/${target}`);
    const destination = resolve(outputDir, target);
    try {
      await writeFile(destination, resolved, "utf-8");
    } catch (error) {
      throw new Error(`origin-documents: cannot write emitted ${target}`, {
        cause: error,
      });
    }
    resolvedPlaceholders += count;
  }

  const scannedFiles = await assertCleanOriginOutput({ root, outputDir });
  console.log(
    `origin-documents: resolved ${resolvedPlaceholders} placeholders across ${ORIGIN_TARGETS.length} documents; guarded ${scannedFiles} text files in .output/public`,
  );
}

/**
 * Vite plugin that answers the six origin-carrying document paths from the
 * live `public/` sources during development.
 *
 * @returns A Vite plugin with only a development-server middleware.
 */
export function originDocumentsDevPlugin(): VitePlugin {
  return {
    name: "origin-documents-dev-plugin",
    configureServer(server): void {
      server.middlewares.use((req, res, next): void => {
        const pathname = (req.url ?? "").split("?")[0];
        const target = ORIGIN_TARGETS.find((file) => pathname === `/${file}`);
        const method = req.method ?? "";
        if (!target || (method !== "GET" && method !== "HEAD")) {
          next();
          return;
        }

        void (async (): Promise<void> => {
          try {
            const source = await readPublicSource(ROOT, target);
            const body = resolveOrigin(source, `public/${target}`);
            res.statusCode = 200;
            res.setHeader("Content-Type", contentTypeFor(target));
            res.setHeader("Cache-Control", "no-cache");
            res.setHeader("Content-Length", String(Buffer.byteLength(body)));
            res.end(method === "HEAD" ? undefined : body);
          } catch (error) {
            next(error as Error);
          }
        })();
      });
    },
  };
}
