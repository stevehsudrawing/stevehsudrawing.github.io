/**
 * Dev-server middleware: compile the standalone legacy stylesheet from the site
 * palette.
 *
 * The two hand-written redirect documents under `public/` link the fixed path
 * `/legacy/base.css`. This middleware compiles the Sass source in memory and
 * answers that path; the build's output stage emits the compressed file from
 * the same source and shared helper. The stylesheet stays plain CSS: no custom
 * properties and no `var()`.
 */

import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { VitePlugin } from "nuxt/schema";
import {
  compileLegacyCss,
  legacyCssEntryPath,
  legacyCssPalettePath,
} from "../lib/legacy-css.ts";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, "..", "..");

/** The one source of the legacy sheet. */
const ENTRY = legacyCssEntryPath(ROOT);

/** The accent map the entry imports; a change to it changes the output. */
const PALETTE = legacyCssPalettePath(ROOT);

/** The path the two redirect documents link. */
const OUTPUT_PATH = "/legacy/base.css";

/**
 * Vite plugin that answers `/legacy/base.css` from the source during `nuxt dev`.
 *
 * @returns A Vite plugin object with only a development middleware.
 */
export function legacyCssPlugin(): VitePlugin {
  return {
    name: "legacy-css-plugin",
    apply: "serve",

    configureServer(server): void {
      server.watcher.add([ENTRY, PALETTE]);
      server.watcher.on("change", (file): void => {
        if (file === ENTRY || file === PALETTE) {
          server.ws.send({ type: "full-reload" });
        }
      });

      server.middlewares.use((req, res, next): void => {
        const url = (req.url ?? "").split("?")[0];
        if (
          (req.method !== "GET" && req.method !== "HEAD") ||
          url !== OUTPUT_PATH
        ) {
          next();
          return;
        }
        try {
          res.statusCode = 200;
          res.setHeader("Content-Type", "text/css; charset=utf-8");
          res.setHeader("Cache-Control", "no-cache");
          res.end(
            req.method === "HEAD"
              ? undefined
              : compileLegacyCss(ROOT, "expanded"),
          );
        } catch (error) {
          next(error as Error);
        }
      });
    },
  };
}
