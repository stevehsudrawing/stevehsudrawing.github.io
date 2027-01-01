/**
 * Static build runner: Nuxt generation followed by ordered output stages.
 *
 * The installed Nuxt CLI runs under the current Node executable with
 * inherited output. Every later static stage is awaited in sequence over
 * `.output/public`; any nonzero exit, missing artifact or bad shape fails
 * this process.
 */
import { spawnSync } from "node:child_process";
import { existsSync, statSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { emitLlmsTxt } from "./stages/llms-txt.ts";
import { emitOriginDocuments } from "./stages/origin-documents.ts";
import { auditStaticOutput } from "./stages/output-audit.ts";
import { emitSitemap } from "./stages/sitemap.ts";
import { injectSwScope } from "./stages/sw-scope.mjs";
import { injectSwCacheVersion } from "./stages/sw-version.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const OUTPUT_DIR = resolve(ROOT, ".output", "public");
const NUXT_CLI = resolve(ROOT, "node_modules", "nuxt", "bin", "nuxt.mjs");

/**
 * The ordered post-generation stages. Later commits append their stage here
 * rather than wrapping this runner in another command. Future writers belong
 * before emitOriginDocuments, whose guard checks every text file they add;
 * the final read-only audit inspects the tree after that guard has finished.
 */
export const OUTPUT_STAGES = [
  injectSwScope,
  emitSitemap,
  emitLlmsTxt,
  injectSwCacheVersion,
  emitOriginDocuments,
  auditStaticOutput,
];

/**
 * Run Nuxt's static generator and assert that it emitted a directory.
 *
 * @returns {void}
 */
function generate() {
  if (!existsSync(NUXT_CLI)) {
    throw new Error(`build: local Nuxt CLI not found at ${NUXT_CLI}`);
  }
  const result = spawnSync(process.execPath, [NUXT_CLI, "generate"], {
    cwd: ROOT,
    stdio: "inherit",
    env: process.env,
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(
      `build: nuxt generate failed (exit ${result.status ?? result.signal})`,
    );
  }
  if (!existsSync(OUTPUT_DIR) || !statSync(OUTPUT_DIR).isDirectory()) {
    throw new Error("build: .output/public is missing after nuxt generate");
  }
}

/**
 * Generate the static tree and run every output stage in order.
 *
 * @returns {Promise<void>} Resolves when the generated tree is complete.
 */
export async function build() {
  generate();
  for (const stage of OUTPUT_STAGES) {
    await stage({ root: ROOT, outputDir: OUTPUT_DIR });
  }
}

try {
  await build();
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
