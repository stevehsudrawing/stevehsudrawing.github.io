/**
 * Vite development middleware for the origin-carrying public documents.
 *
 * The six error documents and `robots.txt` live under `public/` with the
 * canonical origin placeholder. During development this plugin answers their
 * exact paths from those live sources through the shared placeholder rules;
 * the static output stage writes the generated copies.
 */
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { VitePlugin } from "nuxt/schema";
import {
  ORIGIN_TARGETS,
  readPublicSource,
  resolveOrigin,
} from "../scripts/lib/origin-documents.ts";
import type { OriginTarget } from "../scripts/lib/origin-documents.ts";

/** Repository root containing the live `public/` sources. */
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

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
