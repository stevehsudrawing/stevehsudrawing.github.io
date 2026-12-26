/**
 * Restore the hand-written static documents and guard their canonical origin.
 *
 * The emitted HTML error pages and `robots.txt` come from `public/`, where
 * they carry the placeholder `%SITE_ORIGIN%`. This stage resolves that
 * placeholder from the shared origin rules, writes the six documents into the
 * generated public tree, and checks the final text output for either an
 * unresolved placeholder or the retired origin. The development plugin reads
 * the same live sources through the same rules.
 */
import { readFile, readdir, stat, writeFile } from "node:fs/promises";
import { extname, relative, resolve } from "node:path";
import {
  ORIGIN_PLACEHOLDER,
  ORIGIN_TARGETS,
  RETIRED_ORIGIN,
  readPublicSource,
  resolveOrigin,
} from "../lib/origin-documents.ts";

/** Text extensions scanned by the final output guard. */
export const ORIGIN_GUARD_EXTENSIONS = [
  ".html",
  ".txt",
  ".xml",
  ".js",
  ".json",
  ".md",
] as const;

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
