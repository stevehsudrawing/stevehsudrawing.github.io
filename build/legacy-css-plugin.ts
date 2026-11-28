/**
 * Vite plugin: compile the error pages' stylesheet from the site palette.
 *
 * The static pages under `public/` (403, 404, the offline and
 * JavaScript-disabled notices, the copyright notice, the worldview draft)
 * cannot load the Vue app's sheets, so they carry their own broad-compatibility
 * stylesheet.  It is written as `src/styles/legacy.scss`, which reads the
 * accent ramp from `_palette.scss`, and is compiled here to the fixed path
 * `/legacy/base.css` so the pages keep one `href`.
 *
 * The output must stay plain CSS: no custom properties and no `var()`, because
 * these are the pages a browser sees when it fails the feature gate.  The
 * source is Sass only so that a colour is typed once.
 *
 * The build emits the asset in `generateBundle`; the dev server answers the
 * same path by compiling on request, so an error page tested locally is the
 * page that ships.
 */

import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import * as sass from "sass";
import type { Plugin } from "vite";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, "..");

/** The one source of the legacy sheet. */
const ENTRY = resolve(ROOT, "src", "styles", "legacy.scss");

/** The accent map the entry imports; a change to it changes the output. */
const PALETTE = resolve(ROOT, "src", "styles", "_palette.scss");

/** The path the seven static pages link. */
const OUTPUT_PATH = "/legacy/base.css";

/** The bundle file name the build writes it to. */
const BUNDLE_FILE_NAME = "legacy/base.css";

/**
 * Compile the legacy sheet.
 *
 * @returns The stylesheet source, unminified (`minify-plugin` compresses every
 * `dist` file whose path contains `legacy`).
 */
function compileLegacyCss(): string {
  return sass.compile(ENTRY, {
    style: "expanded",
    loadPaths: [resolve(ROOT, "node_modules")],
  }).css;
}

/**
 * Vite plugin that compiles `src/styles/legacy.scss` to `/legacy/base.css`.
 *
 * @returns A Vite plugin object (`generateBundle` + `configureServer` hooks).
 */
export function legacyCssPlugin(): Plugin {
  return {
    name: "legacy-css-plugin",

    generateBundle(): void {
      this.emitFile({
        type: "asset",
        fileName: BUNDLE_FILE_NAME,
        source: compileLegacyCss(),
      });
    },

    configureServer(server): void {
      server.watcher.add([ENTRY, PALETTE]);
      server.watcher.on("change", (file): void => {
        if (file === ENTRY || file === PALETTE) {
          server.ws.send({ type: "full-reload" });
        }
      });

      server.middlewares.use((req, res, next): void => {
        const url = (req.url ?? "").split("?")[0];
        if (req.method !== "GET" || url !== OUTPUT_PATH) {
          next();
          return;
        }
        try {
          res.setHeader("Content-Type", "text/css; charset=utf-8");
          res.setHeader("Cache-Control", "no-cache");
          res.end(compileLegacyCss());
        } catch (error) {
          next(error as Error);
        }
      });
    },
  };
}
