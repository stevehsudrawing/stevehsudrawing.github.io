/**
 * Dev-server middleware: compile the error pages' stylesheet from the site
 * palette.
 *
 * The static pages under `public/` cannot load the application's sheets, so
 * they link the fixed path `/legacy/base.css`. The Sass source
 * `app/styles/legacy.scss` reads the accent ramp from `_palette.scss`. During
 * development this middleware compiles that source in memory; `pnpm build`
 * emits the compressed file into the generated tree from its output stage.
 * The stylesheet stays plain CSS: no custom properties and no `var()`.
 */

import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import * as sass from "sass";
import type { VitePlugin } from "nuxt/schema";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, "..", "..");

/** The one source of the legacy sheet. */
const ENTRY = resolve(ROOT, "app", "styles", "legacy.scss");

/** The accent map the entry imports; a change to it changes the output. */
const PALETTE = resolve(ROOT, "app", "styles", "_palette.scss");

/** The path the static pages link. */
const OUTPUT_PATH = "/legacy/base.css";

/**
 * Compile the legacy sheet for development.
 *
 * @returns The stylesheet source.
 */
function compileLegacyCss(): string {
  return sass.compile(ENTRY, {
    style: "expanded",
    loadPaths: [resolve(ROOT, "node_modules")],
  }).css;
}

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
          res.end(req.method === "HEAD" ? undefined : compileLegacyCss());
        } catch (error) {
          next(error as Error);
        }
      });
    },
  };
}
