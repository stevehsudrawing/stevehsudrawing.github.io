/**
 * Build-time virtual module that carries the compiled legacy stylesheet into
 * the standalone layout.
 *
 * The module's default export is the compressed CSS string produced by the
 * shared Sass compiler, without the leading byte-order mark. A linked
 * stylesheet's BOM is decoded as an encoding signature, while the same
 * character inside a `<style>` element becomes part of the first selector and
 * makes the browser drop that rule. The stylesheet is not imported through
 * Vite's style pipeline, so its compatibility target stays independent from the
 * full application's client build.
 */
import type { VitePlugin } from "nuxt/schema";
import {
  compileLegacyCss,
  legacyCssEntryPath,
  legacyCssPalettePath,
} from "../lib/legacy-css.ts";

/** Public virtual module specifier imported by the standalone layout. */
const VIRTUAL_ID = "virtual:shlh-legacy-css";

/** Internal resolved id; the leading null byte keeps other plugins away. */
const RESOLVED_VIRTUAL_ID = `\0${VIRTUAL_ID}`;

/**
 * Create the Vite plugin that resolves the inline legacy stylesheet module.
 *
 * @param root - Repository root containing the Sass source and dependencies.
 * @returns A Vite plugin active during build and development.
 */
export function legacyCssInlinePlugin(root: string): VitePlugin {
  const entry = legacyCssEntryPath(root);
  const palette = legacyCssPalettePath(root);

  return {
    name: "legacy-css-inline-plugin",

    resolveId(id) {
      if (id !== VIRTUAL_ID) return;
      return RESOLVED_VIRTUAL_ID;
    },

    load(id) {
      if (id !== RESOLVED_VIRTUAL_ID) return;
      const css = compileLegacyCss(root, "compressed").replace(/^\uFEFF/, "");
      return `export default ${JSON.stringify(css)};`;
    },

    configureServer(server): void {
      server.watcher.add([entry, palette]);
      server.watcher.on("change", (file): void => {
        if (file !== entry && file !== palette) return;
        for (const environment of Object.values(server.environments)) {
          if (!environment) continue;
          const module =
            environment.moduleGraph.getModuleById(RESOLVED_VIRTUAL_ID);
          if (module) environment.moduleGraph.invalidateModule(module);
        }
        server.ws.send({ type: "full-reload" });
      });
    },
  };
}
